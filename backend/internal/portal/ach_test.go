package portal

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/stripe/stripe-go/v82"
	"github.com/stripe/stripe-go/v82/webhook"
)

// Only run against a disposable, fully migrated database. Uses real booking triggers.
func TestACHLifecycle(t *testing.T) {
	dsn := os.Getenv("GLEN_ACH_TEST_DSN")
	if dsn == "" {
		t.Skip("requires disposable migrated database")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	t.Setenv("GLEN_CONNECT_TEST_KEY", "sk_test_mock")
	t.Setenv("GLEN_CONNECT_TEST_WEBHOOK_SECRET", "whsec_fixture")
	t.Setenv("PUBLIC_URL", "https://example.org")
	t.Setenv("GLEN_PRIVATE", "0")
	t.Setenv("GLEN_DEMO", "0")
	t.Setenv("STRIPE_SECRET_KEY", "")
	owner, guest, unit, lease, id := uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, e := db.Exec(q, args...); e != nil {
			t.Fatal(e)
		}
	}
	exec(`insert into users(user_id,email,password_hash,first_name,last_name) values($1,$1::uuid::text||'@example.invalid','!test','Test','Owner'),($2,$2::uuid::text||'@example.invalid','!test','Test','Tenant')`, owner, guest)
	exec(`insert into properties(property_id,host_id,property_type,title,address_line1,city,state,zip_code,rent_amount,bedrooms,bathrooms) values($1,$2,'APARTMENT','Test','Maple','Austin','TX','78701',1500,1,1)`, unit, owner)
	exec(`insert into unit_groups values($1,$2,'Maple','1')`, unit, owner)
	exec(`insert into leases(lease_id,host_id,guest_id,property_id,start_date,end_date,rent_amount,security_deposit) values($1,$2,$3,$4,current_date,current_date+365,1500,0)`, lease, owner, guest, unit)
	exec(`insert into payments(payment_id,lease_id,host_id,guest_id,amount,payment_date,payment_type,assistance,authority,prepaid,resident_paid,payment_method) values($1,$2,$3,$4,1500,current_date,'Rent',800,'Agency',50,100,'Cash')`, id, lease, owner, guest)
	n := 0
	fake := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/accounts/acct_maple":
			fmt.Fprint(w, `{"id":"acct_maple","payouts_enabled":true,"capabilities":{"transfers":"active"},"external_accounts":{"data":[{"object":"bank_account","currency":"usd","default_for_currency":true,"last4":"1234","status":"validated"}]}}`)
		case "/v1/checkout/sessions":
			if r.FormValue("payment_intent_data[transfer_data][destination]") != "acct_maple" || r.FormValue("payment_method_types[0]") != "us_bank_account" || r.FormValue("line_items[0][price_data][unit_amount]") != "55000" || r.Header.Get("Idempotency-Key") == "" {
				t.Error("bad routing, amount or method")
			}
			n++
			fmt.Fprintf(w, `{"id":"cs_%d","url":"https://example.org/pay"}`, n)
		case "/v1/checkout/sessions/cs_1":
			fmt.Fprint(w, `{"id":"cs_1","status":"open","url":"https://example.org/pay"}`)
		default:
			t.Error(r.URL.Path)
			w.WriteHeader(400)
		}
	}))
	defer fake.Close()
	defer stripe.SetBackend(stripe.APIBackend, stripe.GetBackend(stripe.APIBackend))
	stripe.SetBackend(stripe.APIBackend, stripe.GetBackendWithConfig(stripe.APIBackend, &stripe.BackendConfig{URL: stripe.String(fake.URL)}))
	checkout := func(who string, ok bool) {
		t.Helper()
		var revision int
		if e := db.QueryRow(`select revision from payments where payment_id=$1`, id).Scan(&revision); e != nil {
			t.Fatal(e)
		}
		tx, e := db.Begin()
		if e != nil {
			t.Fatal(e)
		}
		defer tx.Rollback()
		url, e := (action{ID: id, Revision: &revision}).achCheckout(context.Background(), tx, who)
		if ok != (e == nil && url != "") {
			t.Fatalf("checkout %v %v", url, e)
		}
		if e == nil {
			if e = tx.Commit(); e != nil {
				t.Fatal(e)
			}
		}
	}
	send := func(kind, status string, attempt, amount, want int) {
		t.Helper()
		obj := fmt.Sprintf(`{"id":"cs_%d","client_reference_id":"%s","currency":"usd","amount_total":%d,"payment_status":"%s","payment_intent":"pi_%d","metadata":{"glen_flow":"rent_ach"}}`, attempt, id, amount, status, attempt)
		if kind == "charge.dispute.created" {
			obj = fmt.Sprintf(`{"payment_intent":"pi_%d","amount":%d,"currency":"usd"}`, attempt, amount)
		}
		raw := fmt.Sprintf(`{"type":"%s","data":{"object":%s}}`, kind, obj)
		req := httptest.NewRequest("POST", "/api/ach-hook", strings.NewReader(raw))
		if want != 400 {
			req.Header.Set("Stripe-Signature", webhook.GenerateTestSignedPayload(&webhook.UnsignedPayload{Payload: []byte(raw), Secret: "whsec_fixture"}).Header)
		}
		w := httptest.NewRecorder()
		server{db: db}.achHook(w, req)
		if w.Code != want {
			t.Fatalf("%s: %v", kind, w.Code)
		}
	}
	verify := func(state string, due, total int) {
		t.Helper()
		var got string
		var balance, sum int
		if e := db.QueryRow(`select a.state,p.resident_due::int,(select sum(amount)::int from cash_book where payment_id=p.payment_id) from payment_balances p join rent_ach a on a.session_id=p.transaction_id where p.payment_id=$1`, id).Scan(&got, &balance, &sum); e != nil || got != state || balance != due || sum != total {
			t.Fatal(e, got, balance, sum)
		}
	}
	checkout(guest, false)
	exec(`insert into rent_destinations(complex_id,host_id,stripe_test_account) select id,host_id,'acct_maple' from complexes where host_id=$1`, owner)
	checkout(owner, false)
	checkout(guest, true)
	checkout(guest, true)
	verify("open", 550, 100)
	send("checkout.session.expired", "unpaid", 1, 55000, 200)
	checkout(guest, true)
	send("checkout.session.completed", "unpaid", 2, 55000, 200)
	verify("processing", 550, 100)
	checkout(guest, false)
	send("checkout.session.async_payment_failed", "unpaid", 2, 55000, 200)
	verify("failed", 550, 100)
	checkout(guest, true)
	send("checkout.session.async_payment_succeeded", "paid", 3, 55000, 400)
	send("checkout.session.async_payment_succeeded", "paid", 3, 54999, 500)
	verify("open", 550, 100)
	for i := 0; i < 2; i++ {
		send("checkout.session.async_payment_succeeded", "paid", 3, 55000, 200)
	}
	verify("paid", 0, 650)
	for i := 0; i < 2; i++ {
		send("charge.dispute.created", "", 3, 55000, 200)
	}
	send("checkout.session.completed", "paid", 3, 55000, 200)
	verify("returned", 550, 100)
}
