package portal

import (
	"bytes"
	"database/sql"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/google/uuid"
	_ "github.com/lib/pq"
	"github.com/stripe/stripe-go/v82"
	"github.com/stripe/stripe-go/v82/webhook"
)

func TestSignatureRequired(t *testing.T) {
	w := httptest.NewRecorder()
	server{}.webhook(w, httptest.NewRequest("POST", "/", bytes.NewBufferString("{}")))
	if w.Code != 400 {
		t.Fatal("unsigned webhook accepted")
	}
}

func TestCheckout(t *testing.T) {
	dsn := os.Getenv("GLEN_TEST_DSN")
	if dsn == "" {
		t.Skip("set GLEN_TEST_DSN to a PostgreSQL test database")
	}
	db, e := sql.Open("postgres", dsn)
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	// Temporary tables keep the integration test independent of live account data.
	_, e = db.Exec(`create temporary table payments (payment_id uuid,guest_id uuid,host_id uuid,amount numeric,payment_type text,payment_status text,transaction_id text,paid_on date,payment_method text,assistance numeric default 0,resident_paid numeric default 0,prepaid numeric default 0);
 create temporary table notices (recipient uuid,page text,body text)`)
	if e != nil {
		t.Fatal(e)
	}
	id, guest := uuid.NewString(), uuid.NewString()
	if _, e = db.Exec("insert into payments values($1,$2,gen_random_uuid(),2250.50,'Rent','PENDING',null,null,null,800,150,50)", id, guest); e != nil {
		t.Fatal(e)
	}
	t.Setenv("STRIPE_WEBHOOK_SECRET", "whsec_fixture")
	t.Setenv("STRIPE_SECRET_KEY", "sk_test_fixture")
	t.Setenv("PUBLIC_URL", "https://example.org")
	t.Setenv("GLEN_DEMO", "0")
	if !stripeEnabled() {
		t.Fatal("stripe disabled")
	}
	fake := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.FormValue("line_items[0][price_data][unit_amount]") != "125050" || r.FormValue("client_reference_id") != id || r.Header.Get("Idempotency-Key") == "" {
			t.Error("unexpected checkout request")
		}
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{"id":"cs_fixture","url":"https://example.org/checkout"}`)
	}))
	defer fake.Close()
	original := stripe.GetBackend(stripe.APIBackend)
	defer stripe.SetBackend(stripe.APIBackend, original)
	stripe.SetBackend(stripe.APIBackend, stripe.GetBackendWithConfig(stripe.APIBackend, &stripe.BackendConfig{URL: stripe.String(fake.URL)}))
	tx, e := db.Begin()
	if e != nil {
		t.Fatal(e)
	}
	defer tx.Rollback()
	url, e := checkout(tx, guest, id)
	if e != nil || url != "https://example.org/checkout" {
		t.Fatalf("checkout %s %v", url, e)
	}
	if e = tx.Commit(); e != nil {
		t.Fatal(e)
	}
	s := server{db: db}
	for i, cents := range []int{125049, 125050, 125050} {
		b := []byte(fmt.Sprintf(`{"type":"checkout.session.completed","data":{"object":{"id":"cs_fixture","payment_status":"paid","currency":"usd","amount_total":%d,"client_reference_id":"%s"}}}`, cents, id))
		payload := webhook.GenerateTestSignedPayload(&webhook.UnsignedPayload{Payload: b, Secret: "whsec_fixture"})
		req := httptest.NewRequest("POST", "/", bytes.NewReader(b))
		req.Header.Set("Stripe-Signature", payload.Header)
		w := httptest.NewRecorder()
		s.webhook(w, req)
		var n int
		if e = db.QueryRow("select count(*) from notices").Scan(&n); e != nil || w.Code != 200 || n != min(i, 1) {
			t.Fatalf("event %d status %d notices %d err %v", i, w.Code, n, e)
		}
	}
}
