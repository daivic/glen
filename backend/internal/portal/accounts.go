package portal

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"golang.org/x/crypto/bcrypt"
	"net/http"
)

// Recovery codes are issued on demand and shown once. Only the digest is stored.
func (s server) recovery(w http.ResponseWriter, r *http.Request, u string) {
	var a action
	if r.Method != "POST" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&a) != nil {
		http.Error(w, "Invalid request", 400)
		return
	}
	if u != "" {
		var hash string
		if s.db.QueryRow("select password_hash from users where user_id=$1", u).Scan(&hash) != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(a.Current)) != nil {
			http.Error(w, "Check your current password", 403)
			return
		}
		code := rand.Text()
		h := sha256.Sum256([]byte(code))
		result, e := s.db.Exec("update users set recovery_hash=$1 where user_id=$2 and password_hash=$3", h[:], u, hash)
		if e == nil {
			if n, _ := result.RowsAffected(); n == 1 {
				reply(w, map[string]string{"code": code})
				return
			}
		}
	} else if Private() && len(a.Password) < 12 {
		http.Error(w, "Use a 12–72 byte password.", 422)
		return
	} else if len(a.Password) >= 8 && len(a.Password) <= 72 {
		h := sha256.Sum256([]byte(a.Current))
		pass, e := bcrypt.GenerateFromPassword([]byte(a.Password), bcrypt.DefaultCost)
		if e == nil {
			result, e := s.db.Exec("update users set recovery_hash=null,password_hash=$1,credentials_changed=clock_timestamp() where recovery_hash=$2", string(pass), h[:])
			if e == nil {
				if n, _ := result.RowsAffected(); n == 1 {
					reply(w, true)
					return
				}
			}
		}
	}
	http.Error(w, "Check your recovery code and use an 8–72 byte password.", 422)
}
