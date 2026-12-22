package portal

import (
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"strconv"

	"github.com/stripe/stripe-go/v82"
	"github.com/stripe/stripe-go/v82/account"
	"github.com/stripe/stripe-go/v82/checkout/session"
	"github.com/stripe/stripe-go/v82/webhook"
)

func achEnabled() bool {
	key, _ := bankSandbox()
	return !Private() && !stripeEnabled() && key != "" && os.Getenv("GLEN_CONNECT_TEST_WEBHOOK_SECRET") != ""
}

// The client chooses an installment, never an amount or recipient.
func (a action) achCheckout(ctx context.Context, tx *sql.Tx, user string) (string, error) {
	key, base := bankSandbox()
	if !achEnabled() || a.Revision == nil {
		return "", validation("Refresh Payments before paying.")
	}
	var cents int64
	var id, destination, status, prior string
	err := tx.QueryRowContext(ctx, `select p.payment_id,((p.amount-p.assistance-p.resident_paid-p.prepaid)*100)::bigint,d.stripe_test_account,p.payment_status,coalesce(p.transaction_id,'')
 from payments p join leases l using(lease_id,host_id,guest_id)
 join unit_groups g using(property_id,host_id) join complexes c using(host_id,building)
 join rent_destinations d on d.complex_id=c.id and d.host_id=c.host_id
 where p.payment_id=$1 and p.guest_id=$2 and p.payment_type='Rent' and p.revision=$3
 and p.payment_status in ('PENDING','CHECKOUT') and p.amount>p.assistance+p.resident_paid+p.prepaid
 for update of p,g,d`, a.ID, user, *a.Revision).Scan(&id, &cents, &destination, &status, &prior)
	if err == sql.ErrNoRows {
		return "", validation("Rent changed or bank payments are unavailable. Refresh Payments or contact the owner.")
	}
	if err != nil {
		return "", err
	}
	blocked := validation("This property's bank account is not ready for ACH. Contact the owner.")
	accounts := account.Client{B: stripe.GetBackend(stripe.APIBackend), Key: key}
	ap := &stripe.AccountParams{}
	ap.Context = ctx
	ap.AddExpand("external_accounts")
	acct, err := accounts.GetByID(destination, ap)
	if err != nil || acct.ID != destination || bankStatus(acct).State != "linked" {
		return "", blocked
	}
	client := session.Client{B: stripe.GetBackend(stripe.APIBackend), Key: key}
	if status == "CHECKOUT" {
		var open bool
		err = tx.QueryRowContext(ctx, `select state='open' from rent_ach where session_id=$1 and payment_id=$2 and destination=$3 and cents=$4`, prior, id, destination, cents).Scan(&open)
		if err == nil && open {
			p := &stripe.CheckoutSessionParams{}
			p.Context = ctx
			old, e := client.Get(prior, p)
			if e == nil && old.Status == "open" && old.URL != "" {
				return old.URL, nil
			}
		}
		return "", validation("Waiting for Stripe confirmation. Do not pay again.")
	}
	p := &stripe.CheckoutSessionParams{Mode: stripe.String("payment"), SuccessURL: stripe.String(base + "/?payment=return"), CancelURL: stripe.String(base + "/?payment=cancel"), ClientReferenceID: &id,
		PaymentMethodTypes: stripe.StringSlice([]string{"us_bank_account"}),
		PaymentIntentData:  &stripe.CheckoutSessionPaymentIntentDataParams{TransferData: &stripe.CheckoutSessionPaymentIntentDataTransferDataParams{Destination: &destination}},
		LineItems:          []*stripe.CheckoutSessionLineItemParams{{Quantity: stripe.Int64(1), PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{Currency: stripe.String("usd"), UnitAmount: &cents, ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{Name: stripe.String("Rent")}}}}}
	p.Context = ctx
	p.AddMetadata("glen_flow", "rent_ach")
	p.SetIdempotencyKey("rent-ach-" + id + "-" + strconv.Itoa(*a.Revision))
	cs, err := client.New(p)
	if err != nil || cs.ID == "" || cs.URL == "" || cs.Livemode {
		return "", validation("Could not start ACH checkout. Try again.")
	}
	if err = change(tx, `insert into rent_ach(session_id,payment_id,destination,cents,state) values($1,$2,$3,$4,'open')`, cs.ID, id, destination, cents); err != nil {
		return "", err
	}
	return cs.URL, change(tx, `update payments set transaction_id=$1,payment_status='CHECKOUT' where payment_id=$2`, cs.ID, id)
}

func (s server) achHook(w http.ResponseWriter, r *http.Request) {
	b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	var event stripe.Event
	if !achEnabled() || r.Method != "POST" || err != nil || webhook.ValidatePayload(b, r.Header.Get("Stripe-Signature"), os.Getenv("GLEN_CONNECT_TEST_WEBHOOK_SECRET")) != nil || json.Unmarshal(b, &event) != nil || event.Data == nil || event.Livemode || event.Account != "" {
		w.WriteHeader(400)
		return
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		w.WriteHeader(500)
		return
	}
	defer tx.Rollback()
	if applyACH(tx, event) != nil || tx.Commit() != nil {
		w.WriteHeader(500)
	}
}

// Lock the attempt so duplicate or out-of-order notifications cannot post twice.
func applyACH(tx *sql.Tx, event stripe.Event) error {
	if event.Type == "charge.dispute.created" {
		return returnACH(tx, event.Data.Raw)
	}
	var cs stripe.CheckoutSession
	if err := json.Unmarshal(event.Data.Raw, &cs); err != nil {
		return err
	}
	if cs.Metadata["glen_flow"] != "rent_ach" {
		return nil
	}
	var state, id string
	var cents int64
	if err := tx.QueryRow(`select state,payment_id,cents from rent_ach where session_id=$1 for update`, cs.ID).Scan(&state, &id, &cents); err != nil {
		return err
	}
	if state != "open" && state != "processing" {
		return nil
	}
	if cs.ClientReferenceID != id || cs.Currency != "usd" || cs.AmountTotal != cents || cs.Livemode {
		return validation("Checkout mismatch")
	}
	next := "processing"
	switch event.Type {
	case "checkout.session.expired":
		if state != "open" {
			return nil
		}
		next = "expired"
	case "checkout.session.async_payment_failed":
		next = "failed"
	case "checkout.session.async_payment_succeeded", "checkout.session.completed":
		if cs.PaymentStatus == "paid" {
			next = "paid"
		} else if event.Type != "checkout.session.completed" || cs.PaymentStatus != "unpaid" {
			return validation("Expected payment confirmation")
		}
	default:
		return nil
	}
	if next == state {
		return nil
	}
	var intent, receipt any
	if cs.PaymentIntent != nil {
		intent = cs.PaymentIntent.ID
	}
	if next == "paid" {
		if intent == nil || intent == "" {
			return validation("Missing payment intent")
		}
		if err := change(tx, `update payments set payment_status='PAID',paid_on=current_date,payment_method='Stripe' where payment_id=$1 and transaction_id=$2 and payment_status='CHECKOUT' and (amount-assistance-resident_paid-prepaid)*100=$3`, id, cs.ID, cents); err != nil {
			return err
		}
		var entry string
		if err := tx.QueryRow(`select id from cash_book where payment_id=$1 and memo='Stripe' and amount*100=$2 and not exists(select from rent_ach where receipt=cash_book.id)`, id, cents).Scan(&entry); err != nil {
			return err
		}
		receipt = entry
	} else if next != "processing" {
		if err := change(tx, `update payments set payment_status='PENDING' where payment_id=$1 and transaction_id=$2 and payment_status='CHECKOUT'`, id, cs.ID); err != nil {
			return err
		}
	}
	if err := change(tx, `update rent_ach set state=$1,intent=coalesce(intent,$2),receipt=$3,updated_at=now() where session_id=$4 and (intent is null or intent=$2)`, next, intent, receipt, cs.ID); err != nil {
		return err
	}
	return achNotice(tx, id, next)
}
func achNotice(tx *sql.Tx, id, state string) error {
	return change(tx, `insert into notices(recipient,page,body) select unnest(array[host_id,guest_id]),'Payments',$2 from payments where payment_id=$1`, id, "Test ACH rent payment: "+state)
}
func returnACH(tx *sql.Tx, raw []byte) error {
	var d stripe.Dispute
	if err := json.Unmarshal(raw, &d); err != nil {
		return err
	}
	if d.PaymentIntent == nil {
		return nil
	}
	var id, sessionID, state, receipt string
	var cents int64
	err := tx.QueryRow(`select payment_id,session_id,state,coalesce(receipt::text,''),cents from rent_ach where intent=$1 for update`, d.PaymentIntent.ID).Scan(&id, &sessionID, &state, &receipt, &cents)
	if err == sql.ErrNoRows && d.PaymentMethodDetails != nil && d.PaymentMethodDetails.Type != "us_bank_account" {
		return nil
	}
	if err != nil {
		return err
	}
	if state == "returned" || state == "failed" {
		return nil
	}
	if state != "paid" || d.Currency != "usd" || d.Amount != cents {
		return validation("Unmatched ACH return")
	}
	if err = change(tx, `update payments set resident_paid=resident_paid-$3::numeric/100,paid_on=null,payment_status='PENDING',payment_method=null where payment_id=$1 and transaction_id=$2 and payment_status='PAID'`, id, sessionID, cents); err != nil {
		return err
	}
	if err = change(tx, `insert into cash_book(host_id,property_id,payment_id,posted,kind,amount,memo,reversal_of) select host_id,property_id,payment_id,current_date,kind,-amount,'ACH return',id from cash_book where id=$1 and payment_id=$2`, receipt, id); err != nil {
		return err
	}
	if err = change(tx, `update rent_ach set state='returned',updated_at=now() where session_id=$1`, sessionID); err != nil {
		return err
	}
	return achNotice(tx, id, "returned")
}
