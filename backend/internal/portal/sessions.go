package portal

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/daivic/glen/backend/internal/database"
	"github.com/daivic/glen/backend/internal/services"
	pb "github.com/daivic/glen/backend/proto/auth"
)

func (s server) login(w http.ResponseWriter, r *http.Request, path string) {
	var form struct{ Email, Password, FirstName, LastName string }
	if r.Method != "POST" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&form) != nil {
		http.Error(w, "Invalid form", 400)
		return
	}
	svc := services.NewAuthService(&database.DB{DB: s.db})
	email := strings.TrimSpace(form.Email)
	var id string
	if path == "register" {
		out, err := svc.Register(r.Context(), &pb.RegisterRequest{Email: email, Password: form.Password, FirstName: strings.TrimSpace(form.FirstName), LastName: strings.TrimSpace(form.LastName)})
		if err != nil {
			http.Error(w, "Unable to create account", 409)
			return
		}
		if !out.Success {
			http.Error(w, out.Message, 422)
			return
		}
		id = out.UserId
	} else {
		out, err := svc.Login(r.Context(), &pb.LoginRequest{Email: email, Password: form.Password})
		if err != nil || !out.Success {
			http.Error(w, "Check your email and password.", 403)
			return
		}
		id = out.UserId
	}
	s.session(w, r, id)
}
func sessionCookie(r *http.Request) *http.Cookie {
	return &http.Cookie{Name: "glen_session", Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https" || strings.HasPrefix(os.Getenv("PUBLIC_URL"), "https://") || strings.HasSuffix(r.Host, ".preview.chatgpt.site"), MaxAge: -1}
}
func cookieHash(r *http.Request) []byte {
	c, err := r.Cookie("glen_session")
	if err != nil {
		return nil
	}
	h := sha256.Sum256([]byte(c.Value))
	return h[:]
}
func (s server) session(w http.ResponseWriter, r *http.Request, user string) {
	if _, e := s.db.Exec("delete from browser_sessions where digest=$1 or expires<=now()", cookieHash(r)); e != nil {
		http.Error(w, "Session unavailable", 503)
		return
	}
	cookie := sessionCookie(r)
	if user != "" {
		cookie.Value = rand.Text() + rand.Text()
		h := sha256.Sum256([]byte(cookie.Value))
		if _, e := s.db.Exec("insert into browser_sessions(digest,user_id) values($1,$2)", h[:], user); e != nil {
			http.Error(w, "Unable to start session", 503)
			return
		}
		cookie.MaxAge = 7 * 86400
	}
	http.SetCookie(w, cookie)
	reply(w, map[string]bool{"authenticated": user != ""})
}
func (s server) identity(r *http.Request) string {
	if Private() {
		var id string
		s.db.QueryRowContext(r.Context(), `select user_id from browser_sessions join users using(user_id) join private_access using(user_id)
 where verified and enabled and digest=$1 and browser_sessions.expires>now() and (credentials_changed is null or issued>credentials_changed)`, cookieHash(r)).Scan(&id)
		return id
	}
	if auth := r.Header.Get("Authorization"); strings.HasPrefix(auth, "Bearer ") {
		if c, err := s.tokens.ValidateToken(strings.TrimPrefix(auth, "Bearer ")); err == nil {
			return c.UserID
		}
		return ""
	}
	var id string
	s.db.QueryRowContext(r.Context(), `select user_id from browser_sessions join users using(user_id)
 where digest=$1 and expires>now() and (credentials_changed is null or issued>credentials_changed)`, cookieHash(r)).Scan(&id)
	return id
}

// Streams only carry invalidations. Clients must reload records with their own session.
type feeds struct {
	sync.Mutex
	channels map[chan bool]string
}

func (f *feeds) signal(user string) {
	f.Lock()
	defer f.Unlock()
	for ch, id := range f.channels {
		if id == user {
			select {
			case ch <- true:
			default:
			}
		}
	}
}
func (s server) stream(w http.ResponseWriter, r *http.Request, u string) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		return
	}
	ch := make(chan bool, 1)
	f := s.live
	f.Lock()
	f.channels[ch] = u
	f.Unlock()
	defer func() { f.Lock(); delete(f.channels, ch); f.Unlock() }()
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("X-Accel-Buffering", "no")
	w.Write([]byte(": connected\n\n"))
	flusher.Flush()
	tick := time.NewTicker(20 * time.Second)
	defer tick.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case <-tick.C:
			if s.identity(r) != u {
				return
			}
			w.Write([]byte(": keepalive\n\n"))
		case <-ch:
			w.Write([]byte("data: refresh\n\n"))
		}
		flusher.Flush()
	}
}
