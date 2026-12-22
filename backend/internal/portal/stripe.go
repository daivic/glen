package portal

import (
	"database/sql"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"strings"

	"github.com/stripe/stripe-go/v82"
	"github.com/stripe/stripe-go/v82/checkout/session"
	"github.com/stripe/stripe-go/v82/webhook"
)

func stripeEnabled() bool {
	return os.Getenv("GLEN_DEMO") != "1" && strings.HasPrefix(os.Getenv("PUBLIC_URL"), "https://") && os.Getenv("STRIPE_SECRET_KEY") != "" && os.Getenv("STRIPE_WEBHOOK_SECRET") != ""
}

func checkout(tx *sql.Tx, user, id string) (string, error) {
	var cents int64
	var kind, sessionID string
	err := tx.QueryRow("select ((amount-assistance-resident_paid-prepaid)*100)::bigint,payment_type,coalesce(transaction_id,'') from payments where payment_id=$1 and guest_id=$2 and amount>assistance+resident_paid+prepaid and payment_status in ('PENDING','CHECKOUT') for update", id, user).Scan(&cents, &kind, &sessionID)
	if err != nil {
		return "", err
	}
	client := session.Client{B: stripe.GetBackend(stripe.APIBackend), Key: os.Getenv("STRIPE_SECRET_KEY")}
	if sessionID != "" {
		previous, e := client.Get(sessionID, nil)
		if e != nil {
			return "", e
		}
		if previous.Status == "open" {
			return previous.URL, nil
		}
		if previous.Status != "expired" {
			return "", validation("Awaiting payment confirmation.")
		}
	}
	base := os.Getenv("PUBLIC_URL")
	params := &stripe.CheckoutSessionParams{
		Mode: stripe.String("payment"), SuccessURL: stripe.String(base + "/?payment=return"), CancelURL: stripe.String(base + "/?payment=cancel"),
		PaymentMethodTypes: stripe.StringSlice([]string{"card"}), ClientReferenceID: stripe.String(id),
		LineItems: []*stripe.CheckoutSessionLineItemParams{{Quantity: stripe.Int64(1), PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{
			Currency: stripe.String("usd"), UnitAmount: stripe.Int64(cents), ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{Name: stripe.String(kind)},
		}}},
	}
	params.SetIdempotencyKey("glen-" + id + "-" + sessionID)
	result, err := client.New(params)
	if err != nil {
		return "", err
	}
	return result.URL, change(tx, "update payments set transaction_id=$1,payment_status='CHECKOUT' where payment_id=$2", result.ID, id)
}
func (s server) webhook(w http.ResponseWriter, r *http.Request) {
	b, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	var event stripe.Event
	if e != nil || webhook.ValidatePayload(b, r.Header.Get("Stripe-Signature"), os.Getenv("STRIPE_WEBHOOK_SECRET")) != nil || json.Unmarshal(b, &event) != nil || event.Data == nil {
		w.WriteHeader(400)
		return
	}
	var result stripe.CheckoutSession
	if json.Unmarshal(event.Data.Raw, &result) != nil {
		w.WriteHeader(400)
		return
	}
	if result.Metadata["glen_flow"] == "rent_ach" {
		return
	}
	if event.Type == "checkout.session.expired" {
		_, e = s.db.Exec("update payments set payment_status='PENDING' where transaction_id=$1 and payment_status='CHECKOUT'", result.ID)
	} else if event.Type == "checkout.session.completed" && result.PaymentStatus == "paid" && result.Currency == "usd" {
		_, e = s.db.Exec(`with paid as (update payments set payment_status='PAID',paid_on=current_date,payment_method='Stripe'
 where payment_id=$1 and transaction_id=$2 and (amount-assistance-resident_paid-prepaid)*100=$3 and payment_status='CHECKOUT' returning host_id)
 insert into notices(recipient,page,body) select host_id,'Payments','Stripe payment received' from paid`, result.ClientReferenceID, result.ID, result.AmountTotal)
	}
	if e != nil {
		w.WriteHeader(500)
	}
}
