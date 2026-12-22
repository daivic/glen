package portal

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"image/png"
	"io"
	"net/http"
	"net/mail"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/pquerna/otp"
	"github.com/pquerna/otp/totp"
	"golang.org/x/crypto/bcrypt"
)

func Private() bool { return os.Getenv("GLEN_PRIVATE") == "1" }

func accessKey() ([]byte, error) {
	key, err := base64.StdEncoding.DecodeString(os.Getenv("GLEN_MFA_KEY"))
	if err != nil || len(key) != 32 {
		return nil, errors.New("set GLEN_MFA_KEY to 32 random bytes encoded as base64")
	}
	return key, nil
}

func CheckAccess(db *sql.DB) error {
	mode := env("GLEN_PRIVATE", "0")
	if mode != "0" && mode != "1" {
		return errors.New("GLEN_PRIVATE must be 0 or 1")
	}
	var pinned []byte
	err := db.QueryRow("select key_digest from private_installation").Scan(&pinned)
	if err != nil && err != sql.ErrNoRows {
		return err
	}
	if !Private() {
		if len(pinned) > 0 || os.Getenv("GLEN_MFA_KEY") != "" {
			return errors.New("private database requires GLEN_PRIVATE=1")
		}
		return nil
	}
	if os.Getenv("GLEN_DEMO") == "1" {
		return errors.New("cannot use demo mode with private access")
	}
	u, e := url.Parse(os.Getenv("PUBLIC_URL"))
	if e != nil || u.Hostname() == "" || (u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
		return errors.New("private access requires HTTPS PUBLIC_URL or local testing on localhost")
	}
	key, e := accessKey()
	if e != nil {
		return e
	}
	digest := sha256.Sum256(key)
	if err == sql.ErrNoRows {
		if _, e = db.Exec("insert into private_installation(key_digest) values($1) on conflict do nothing", digest[:]); e != nil {
			return e
		}
		if e = db.QueryRow("select key_digest from private_installation").Scan(&pinned); e != nil {
			return e
		}
	}
	if !bytes.Equal(pinned, digest[:]) {
		return errors.New("GLEN_MFA_KEY does not match this installation")
	}
	return nil
}

func accessCipher() (cipher.AEAD, error) {
	k, e := accessKey()
	if e != nil {
		return nil, e
	}
	b, e := aes.NewCipher(k)
	if e != nil {
		return nil, e
	}
	return cipher.NewGCMWithRandomNonce(b)
}

// ManageAccess is available to operators on the server only.
func ManageAccess(db *sql.DB, args []string, output io.Writer) error {
	if !Private() || len(args) != 2 {
		return errors.New("in private mode use invite, reenroll or suspend followed by an email address")
	}
	action, email := args[0], strings.TrimSpace(args[1])
	addr, e := mail.ParseAddress(email)
	if e != nil || addr.Address != email || strings.HasSuffix(strings.ToLower(email), ".invalid") {
		return errors.New("use a valid account email")
	}
	tx, e := db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	var id, code string
	if action == "invite" {
		e = tx.QueryRow("insert into users(email,password_hash) values($1,'!invited') returning user_id", email).Scan(&id)
	} else if action == "reenroll" || action == "suspend" {
		e = tx.QueryRow("select user_id from users where email=$1 and password_hash not in ('!demo','!offline') for update", email).Scan(&id)
	} else {
		return errors.New("unknown account command")
	}
	if e != nil {
		return errors.New("check account email and whether it already exists")
	}
	if action == "suspend" {
		if _, e = tx.Exec("update financial_reviews set revoked=now() where $1 in(host_id,reviewer) and revoked is null", id); e != nil {
			return e
		}
		if _, e = tx.Exec("delete from inventory_keys where host_id=$1", id); e != nil {
			return e
		}
		e = change(tx, "update private_access set enabled=false, invitation=null where user_id=$1", id)
	} else {
		key, err := totp.Generate(totp.GenerateOpts{Issuer: "Glen", AccountName: email})
		if err != nil {
			return err
		}
		aead, err := accessCipher()
		if err != nil {
			return err
		}
		encrypted := aead.Seal(nil, nil, []byte(key.URL()), []byte(id))
		code = rand.Text()
		hash := sha256.Sum256([]byte(code))
		_, e = tx.Exec(`insert into private_access(user_id,secret,invitation,expires) values($1,$2,$3,now()+interval '24 hours')
 on conflict(user_id) do update set enabled=false,invitation=excluded.invitation,expires=excluded.expires,secret=excluded.secret,last_step=-1,attempts=0`, id, encrypted, hash[:])
	}
	if e != nil {
		return e
	}
	if _, e = tx.Exec("delete from browser_sessions where user_id=$1", id); e != nil {
		return e
	}
	if _, e = tx.Exec("insert into access_log(account,event) values($1,$2)", id, action); e != nil {
		return e
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	if code != "" {
		_, e = fmt.Fprintln(output, code)
		return e
	}
	return nil
}

type accessForm struct{ Email, Password, FirstName, LastName, Code, Setup string }

func (s server) privateLogin(w http.ResponseWriter, r *http.Request, path string) {
	var f accessForm
	if r.Method != "POST" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&f) != nil {
		http.Error(w, "Invalid request", 400)
		return
	}
	f.Email = strings.TrimSpace(f.Email)
	digest := sha256.Sum256([]byte(strings.TrimSpace(f.Setup)))
	fail := func() {
		http.Error(w, "Check your details or wait for a new authenticator code. After repeated attempts, wait 10 minutes.", 403)
	}
	tx, e := s.db.BeginTx(r.Context(), nil)
	if e != nil {
		http.Error(w, "Sign-in unavailable", 503)
		return
	}
	defer tx.Rollback()
	var id, hash string
	var enc []byte
	var last int64
	setup := path != "login"
	e = tx.QueryRow(`select u.user_id,u.password_hash,a.secret,a.last_step from users u join private_access a using(user_id)
 where u.email=$1 and (($2 and not a.enabled and a.invitation=$3 and a.expires>now()) or (not $2 and a.enabled))
 and (a.attempts<8 or a.window_start<=now()-interval '10 minutes') for update of u,a`, f.Email, setup, digest[:]).Scan(&id, &hash, &enc, &last)
	if e != nil {
		fail()
		return
	}
	aead, e := accessCipher()
	if e != nil {
		fail()
		return
	}
	raw, e := aead.Open(nil, nil, enc, []byte(id))
	if e != nil {
		fail()
		return
	}
	key, e := otp.NewKeyFromURL(string(raw))
	if e != nil {
		fail()
		return
	}
	fresh := hash == "!invited"
	if path == "setup" {
		img, err := key.Image(230, 230)
		var buf bytes.Buffer
		if err != nil || png.Encode(&buf, img) != nil {
			fail()
			return
		}
		reply(w, map[string]any{"qr": base64.StdEncoding.EncodeToString(buf.Bytes()), "secret": key.Secret(), "fresh": fresh})
		return
	}
	step := time.Now().Unix() / 30
	valid := false
	for _, n := range []int64{step, step - 1, step + 1} {
		expected, err := totp.GenerateCode(key.Secret(), time.Unix(n*30, 0))
		if err == nil && n > last && expected == f.Code {
			valid = true
			step = n
			break
		}
	}
	if !valid || (!fresh && bcrypt.CompareHashAndPassword([]byte(hash), []byte(f.Password)) != nil) {
		if _, e = tx.Exec(`update private_access set attempts=case when window_start<=now()-interval '10 minutes' then 1 else attempts+1 end,
 window_start=case when window_start<=now()-interval '10 minutes' then now() else window_start end where user_id=$1`, id); e == nil {
			if _, err := tx.Exec("insert into access_log(account,event) values($1,'verification failed')", id); err == nil {
				tx.Commit()
			}
		}
		fail()
		return
	}
	if fresh {
		if !setup || len(f.Password) < 12 || len(f.Password) > 72 || strings.TrimSpace(f.FirstName) == "" || strings.TrimSpace(f.LastName) == "" {
			http.Error(w, "Enter your name and a 12–72 byte password.", 422)
			return
		}
		pass, err := bcrypt.GenerateFromPassword([]byte(f.Password), bcrypt.DefaultCost)
		if err != nil {
			fail()
			return
		}
		if _, e = tx.Exec("update users set first_name=$2,last_name=$3,password_hash=$4 where user_id=$1", id, strings.TrimSpace(f.FirstName), strings.TrimSpace(f.LastName), string(pass)); e != nil {
			fail()
			return
		}
	}
	if _, e = tx.Exec("update private_access set last_step=$2,enabled=true,invitation=null,expires=null,attempts=0 where user_id=$1", id, step); e != nil {
		fail()
		return
	}
	token := rand.Text() + rand.Text()
	h := sha256.Sum256([]byte(token))
	if _, e = tx.Exec("delete from browser_sessions where digest=$1 or expires<=now()", cookieHash(r)); e != nil {
		fail()
		return
	}
	if _, e = tx.Exec("insert into browser_sessions(digest,user_id,verified,expires) values($1,$2,true,now()+interval '12 hours')", h[:], id); e != nil {
		fail()
		return
	}
	if _, e = tx.Exec("insert into access_log(account,event) values($1,$2)", id, path); e != nil || tx.Commit() != nil {
		fail()
		return
	}
	cookie := sessionCookie(r)
	cookie.Value = token
	cookie.MaxAge = 43200
	http.SetCookie(w, cookie)
	reply(w, map[string]bool{"authenticated": true})
}
