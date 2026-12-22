package portal

import (
	"database/sql"
	"fmt"
	"github.com/google/uuid"
	"github.com/stripe/stripe-go/v82"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestBankSandbox(t *testing.T) {
	t.Setenv("PUBLIC_URL", "https://example.org")
	t.Setenv("GLEN_DEMO", "0")
	t.Setenv("GLEN_CONNECT_TEST_KEY", "live-not-allowed")
	if k, _ := bankSandbox(); k != "" {
		t.Fatal("accepted non-test key")
	}
	t.Setenv("GLEN_CONNECT_TEST_KEY", "sk_test_mock")
	t.Setenv("GLEN_DEMO", "1")
	if k, _ := bankSandbox(); k != "" {
		t.Fatal("enabled in demo")
	}
}
func TestRentBank(t *testing.T) {
	dsn := os.Getenv("GLEN_TEST_DSN")
	if dsn == "" {
		t.Skip("requires test database")
	}
	db, e := sql.Open("postgres", dsn)
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	_, e = db.Exec(`create temp table complexes(id uuid primary key,host_id uuid,building text);create temp table unit_groups(host_id uuid,building text)`)
	if e != nil {
		t.Fatal(e)
	}
	migration, e := os.ReadFile("../../migrations/018_rent_destinations.sql")
	if e != nil {
		t.Fatal(e)
	}
	if _, e = db.Exec(strings.Replace(string(migration), "CREATE TABLE", "CREATE TEMP TABLE", 1)); e != nil {
		t.Fatal(e)
	}
	owner, id := uuid.NewString(), uuid.NewString()
	if _, e = db.Exec(`with c as (insert into complexes values($1,$2,'Maple') returning *) insert into unit_groups select host_id,building from c`, id, owner); e != nil {
		t.Fatal(e)
	}
	t.Setenv("PUBLIC_URL", "https://example.org")
	t.Setenv("GLEN_DEMO", "0")
	t.Setenv("GLEN_CONNECT_TEST_KEY", "sk_test_mock")
	count := 0
	fake := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/accounts":
			count++
			if r.Header.Get("Idempotency-Key") == "" {
				t.Error("missing key")
			}
			fmt.Fprint(w, `{"id":"acct_mock"}`)
		case "/v1/account_links":
			if r.FormValue("account") != "acct_mock" || r.FormValue("return_url") != "https://example.org/#complex="+id {
				t.Error("wrong destination")
			}
			fmt.Fprint(w, `{"url":"https://example.org/onboard"}`)
		case "/v1/accounts/acct_mock":
			fmt.Fprint(w, `{"id":"acct_mock","payouts_enabled":true,"capabilities":{"transfers":"active"},"external_accounts":{"data":[{"object":"bank_account","currency":"usd","default_for_currency":true,"last4":"1234","status":"validated"}]}}`)
		default:
			t.Error(r.URL.Path)
			w.WriteHeader(400)
		}
	}))
	defer fake.Close()
	defer stripe.SetBackend(stripe.APIBackend, stripe.GetBackend(stripe.APIBackend))
	stripe.SetBackend(stripe.APIBackend, stripe.GetBackendWithConfig(stripe.APIBackend, &stripe.BackendConfig{URL: stripe.String(fake.URL)}))
	check := func(user, method string, status int, expected string) {
		t.Helper()
		w := httptest.NewRecorder()
		server{db: db}.rentBank(w, httptest.NewRequest(method, "/?complex="+id, nil), user)
		if w.Code != status || !strings.Contains(w.Body.String(), expected) || strings.Contains(w.Body.String(), "acct_mock") {
			t.Fatal(w.Code, w.Body.String())
		}
	}
	check(uuid.NewString(), "POST", 404, "")
	check(owner, "GET", 200, `"new"`)
	check(owner, "POST", 200, "/onboard")
	check(owner, "POST", 200, "/onboard")
	check(owner, "GET", 200, `"linked","last4":"1234"`)
	check(uuid.NewString(), "GET", 404, "")
	if count != 1 {
		t.Fatal(count)
	}
}
