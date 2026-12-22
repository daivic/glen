package portal

import (
	"database/sql"
	"net/http"
	"net/url"
	"os"
	"strings"

	"github.com/google/uuid"
	"github.com/stripe/stripe-go/v82"
	"github.com/stripe/stripe-go/v82/account"
	"github.com/stripe/stripe-go/v82/accountlink"
)

// Keep the Connect experiment separate from checkout and live credentials.
func bankSandbox() (string, string) {
	k := os.Getenv("GLEN_CONNECT_TEST_KEY")
	u, e := url.Parse(os.Getenv("PUBLIC_URL"))
	if e != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Path != "" && u.Path != "/") || os.Getenv("GLEN_DEMO") == "1" || !strings.HasPrefix(k, "sk_test_") {
		return "", ""
	}
	return k, "https://" + u.Host
}

type bankView struct {
	State string `json:"state"`
	Last4 string `json:"last4,omitempty"`
	URL   string `json:"url,omitempty"`
}

func bankStatus(a *stripe.Account) bankView {
	if a.ExternalAccounts != nil {
		for _, ext := range a.ExternalAccounts.Data {
			b := ext.BankAccount
			if b == nil || b.Currency != "usd" || !b.DefaultForCurrency {
				continue
			}
			state := "pending"
			if b.Status == "errored" || b.Status == "verification_failed" {
				state = "attention"
			} else if a.PayoutsEnabled && a.Capabilities != nil && a.Capabilities.Transfers == "active" {
				state = "linked"
			}
			return bankView{State: state, Last4: b.Last4}
		}
	}
	return bankView{State: "incomplete"}
}

func (s server) rentBank(w http.ResponseWriter, r *http.Request, owner string) {
	if r.Method != "GET" && r.Method != "POST" {
		http.Error(w, "Method not allowed", 405)
		return
	}
	id, err := uuid.Parse(r.URL.Query().Get("complex"))
	if err != nil {
		http.Error(w, "Invalid complex", 400)
		return
	}
	key, base := bankSandbox()
	if key == "" {
		reply(w, bankView{State: "disabled"})
		return
	}
	var acct string
	err = s.db.QueryRowContext(r.Context(), `select coalesce(d.stripe_test_account,'') from complexes c
 left join rent_destinations d on d.complex_id=c.id and d.host_id=c.host_id
 where c.id=$1 and c.host_id=$2 and exists(select from unit_groups g where g.host_id=c.host_id and g.building=c.building)`, id, owner).Scan(&acct)
	if err == sql.ErrNoRows {
		http.NotFound(w, r)
		return
	}
	fail := func() { http.Error(w, "Bank setup unavailable. Try again.", 502) }
	if err != nil {
		fail()
		return
	}
	client := account.Client{B: stripe.GetBackend(stripe.APIBackend), Key: key}
	if r.Method == "GET" {
		if acct == "" {
			reply(w, bankView{State: "new"})
			return
		}
		p := &stripe.AccountParams{}
		p.Context = r.Context()
		p.AddExpand("external_accounts")
		a, e := client.GetByID(acct, p)
		if e != nil {
			fail()
			return
		}
		reply(w, bankStatus(a))
		return
	}
	if acct == "" {
		p := &stripe.AccountParams{Type: stripe.String("express"), Country: stripe.String("US"), Capabilities: &stripe.AccountCapabilitiesParams{Transfers: &stripe.AccountCapabilitiesTransfersParams{Requested: stripe.Bool(true)}}}
		p.Context = r.Context()
		p.SetIdempotencyKey("glen-bank-" + id.String() + "-" + owner)
		a, e := client.New(p)
		if e != nil {
			fail()
			return
		}
		// A concurrent retry must use the saved account, never replace it.
		err = s.db.QueryRowContext(r.Context(), `insert into rent_destinations(complex_id,host_id,stripe_test_account) values($1,$2,$3)
 on conflict(complex_id) do update set stripe_test_account=rent_destinations.stripe_test_account where rent_destinations.host_id=excluded.host_id returning stripe_test_account`, id, owner, a.ID).Scan(&acct)
		if err != nil {
			fail()
			return
		}
	}
	back := base + "/#complex=" + id.String()
	links := accountlink.Client{B: stripe.GetBackend(stripe.APIBackend), Key: key}
	p := &stripe.AccountLinkParams{Account: &acct, Type: stripe.String("account_onboarding"), ReturnURL: &back, RefreshURL: &back}
	p.Context = r.Context()
	link, e := links.New(p)
	if e != nil {
		fail()
		return
	}
	reply(w, bankView{State: "onboarding", URL: link.URL})
}
