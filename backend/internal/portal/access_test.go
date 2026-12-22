package portal

import (
	"bytes"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/pquerna/otp/totp"
)

func TestPrivateAccess(t *testing.T) {
	dsn := os.Getenv("GLEN_TEST_DSN")
	if dsn == "" {
		t.Skip("set GLEN_TEST_DSN to a migrated test database")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	for _, table := range []string{"private_installation", "private_access", "users", "inventory_keys", "financial_reviews", "browser_sessions", "access_log"} {
		if _, err = db.Exec("create temporary table " + table + " (like public." + table + " including defaults including indexes)"); err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("GLEN_DEMO", "0")
	t.Setenv("GLEN_PRIVATE", "1")
	t.Setenv("PUBLIC_URL", "https://example.org")
	key := make([]byte, 32)
	rand.Read(key)
	t.Setenv("GLEN_MFA_KEY", base64.StdEncoding.EncodeToString(key))
	if err = CheckAccess(db); err != nil {
		t.Fatal(err)
	}
	var code bytes.Buffer
	email := "private@example.org"
	manage := func(cmd string) {
		t.Helper()
		code.Reset()
		if e := ManageAccess(db, []string{cmd, email}, &code); e != nil {
			t.Fatal(e)
		}
	}
	manage("invite")
	handler := Handler(db, http.HandlerFunc(func(http.ResponseWriter, *http.Request) { t.Fatal("legacy service enabled") }))
	form := accessForm{Email: email, FirstName: "Test", LastName: "Person", Password: rand.Text()}
	post := func(path string, want int) *httptest.ResponseRecorder {
		t.Helper()
		b, _ := json.Marshal(form)
		r := httptest.NewRequest("POST", "/api/"+path, bytes.NewReader(b))
		r.Header.Set("X-Glen", "1")
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s got %d want %d", path, w.Code, want)
		}
		return w
	}
	post("register", 403)
	form.Setup = strings.TrimSpace(code.String())
	var data struct {
		Secret string
		Fresh  bool
	}
	if json.Unmarshal(post("setup", 200).Body.Bytes(), &data) != nil || !data.Fresh {
		t.Fatal("setup")
	}
	form.Code, err = totp.GenerateCode(data.Secret, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	cookie := post("register", 200).Result().Cookies()[0]
	if !cookie.Secure || !cookie.HttpOnly || cookie.MaxAge != 43200 {
		t.Fatal("session policy")
	}
	post("setup", 403)
	post("login", 403)
	request := func(path string, want int) {
		t.Helper()
		r := httptest.NewRequest("GET", path, nil)
		r.AddCookie(cookie)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s got %d", path, w.Code)
		}
	}
	request("/v1/properties", 404)
	request("/api/config", 200)
	s := server{db: db}
	r := httptest.NewRequest("GET", "/api/state", nil)
	r.AddCookie(cookie)
	if s.identity(r) == "" {
		t.Fatal("verified session missing")
	}
	manage("suspend")
	request("/api/state", 401)
	manage("reenroll")
	form.Setup = strings.TrimSpace(code.String())
	if json.Unmarshal(post("setup", 200).Body.Bytes(), &data) != nil || data.Fresh {
		t.Fatal("reenrollment must require existing password")
	}
	form.Code, _ = totp.GenerateCode(data.Secret, time.Now())
	original := form.Password
	form.Password = "incorrect"
	post("register", 403)
	form.Password = original
	post("register", 200)
	form.Code = ""
	for i := 0; i < 8; i++ {
		post("login", 403)
	}
	form.Code, _ = totp.GenerateCode(data.Secret, time.Now().Add(30*time.Second))
	post("login", 403)
	t.Setenv("GLEN_MFA_KEY", "")
	t.Setenv("GLEN_PRIVATE", "0")
	if CheckAccess(db) == nil {
		t.Fatal("private database allowed mode downgrade")
	}
}
