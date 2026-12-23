package portal

import (
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/daivic/glen/backend/internal/auth"
	"github.com/google/uuid"
	"github.com/lib/pq"
)

type server struct {
	db     *sql.DB
	tokens *auth.TokenManager
	live   *feeds
}

func Handler(db *sql.DB, gateway http.Handler) http.Handler {
	s := server{db, auth.NewTokenManager(db), &feeds{channels: make(map[chan bool]string)}}
	mux := http.NewServeMux()
	if !Private() {
		mux.Handle("/v1/", gateway)
	} else {
		mux.HandleFunc("/v1/", http.NotFound)
	}
	mux.HandleFunc("/api/", s.api)
	mux.Handle("/", http.FileServer(http.Dir(env("WEB_DIR", "../frontend/dist"))))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'")
		if strings.HasPrefix(r.URL.Path, "/v1/") {
			r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		}
		if Private() {
			w.Header().Set("X-Frame-Options", "DENY")
		}
		mux.ServeHTTP(w, r)
	})
}
func env(key, fallback string) string {
	if s := os.Getenv(key); s != "" {
		return s
	}
	return fallback
}
func reply(w http.ResponseWriter, data any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(data)
}
func (s server) api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	path := strings.TrimPrefix(r.URL.Path, "/api/")
	demo := os.Getenv("GLEN_DEMO") == "1"
	if r.Method != "GET" && path != "stripe-hook" && path != "ach-hook" && r.Header.Get("X-Glen") != "1" && !strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ") {
		http.Error(w, "Invalid request", 403)
		return
	}
	if path == "login" || path == "register" {
		if Private() {
			s.privateLogin(w, r, path)
		} else {
			s.login(w, r, path)
		}
		return
	}
	if Private() && path == "setup" {
		s.privateLogin(w, r, path)
		return
	}
	if path == "logout" && r.Method == "POST" {
		s.session(w, r, "")
		return
	}
	if path == "config" {
		reply(w, map[string]bool{"authenticated": s.identity(r) != "", "demo": demo, "private": Private(), "stripe": stripeEnabled(), "ach": achEnabled(), "neighbors": true})
		return
	}
	if demo && (path == "demo" || path == "renter") && r.Method == "POST" {
		var id uuid.UUID
		email := path + "@demo.glen.invalid"
		if s.db.QueryRow("select user_id from users where email=$1 and password_hash='!demo'", email).Scan(&id) != nil {
			http.Error(w, "Demo data unavailable", 404)
			return
		}
		s.session(w, r, id.String())
		return
	}
	if strings.HasPrefix(path, "image/") {
		if Private() && s.identity(r) == "" {
			http.NotFound(w, r)
			return
		}
		var b []byte
		if s.db.QueryRow("SELECT photo FROM property_images WHERE image_id=$1 AND photo IS NOT NULL", strings.TrimPrefix(path, "image/")).Scan(&b) != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", http.DetectContentType(b))
		w.Write(b)
		return
	}
	if path == "ach-hook" {
		s.achHook(w, r)
		return
	}
	if path == "stripe-hook" && stripeEnabled() {
		s.webhook(w, r)
		return
	}
	if path == "reset" {
		s.recovery(w, r, "")
		return
	}
	if path == "inventory" {
		s.inventory(w, r)
		return
	}
	u := s.identity(r)
	if u == "" {
		http.Error(w, "Please sign in again", 401)
		return
	}
	if path == "neighbors" {
		s.neighbors(w, r, u)
		return
	}
	if path == "rent-bank" {
		s.rentBank(w, r, u)
		return
	}
	if path == "performance" {
		s.performance(w, r, u)
		return
	}
	if path == "onboarding" {
		s.onboarding(w, r)
		return
	}
	if path == "review" {
		s.review(w, r, u)
		return
	}
	if path == "distribution" {
		s.distribution(w, r, u)
		return
	}
	if path == "check-scan" {
		scanCheck(w, r)
		return
	}
	if path == "sales" {
		s.sales(w, r)
		return
	}
	if path == "events" {
		s.stream(w, r, u)
		return
	}
	if path == "files" {
		s.files(w, r, u)
		return
	}
	if path == "recovery" {
		s.recovery(w, r, u)
		return
	}
	if path == "invitation" {
		var property, title, owner string
		if s.db.QueryRow("select property_id,name,owner from rentals join invitations using(property_id) where token=$1 and expires>now() and host_id<>$2", r.URL.Query().Get("token"), u).Scan(&property, &title, &owner) != nil {
			http.Error(w, "Invitation unavailable. Sign in with a different account or request a new link.", 404)
			return
		}
		reply(w, map[string]string{"property": property, "name": title, "owner": owner})
		return
	}
	if path == "invite" && r.Method == "POST" {
		var token string
		if s.db.QueryRow(`insert into invitations(property_id) select property_id from properties where property_id=$1 and host_id=$2
 on conflict(property_id) do update set token=default,expires=default returning token`, r.URL.Query().Get("property"), u).Scan(&token) != nil {
			http.Error(w, "Unable to create invitation", 403)
			return
		}
		reply(w, map[string]string{"token": token})
		return
	}
	if path == "state" {
		data := map[string]json.RawMessage{}
		for key, q := range queries {
			if key == "reviews" && !Private() {
				continue
			}
			var raw []byte
			err := s.db.QueryRowContext(r.Context(), "SELECT coalesce(json_agg(t),'[]') FROM ("+q+") t", u).Scan(&raw)
			if err != nil {
				log.Println(key, err)
				http.Error(w, "Could not load records", 500)
				return
			}
			data[key] = raw
		}
		reply(w, data)
		return
	}
	if path == "pdf" {
		var b []byte
		if s.db.QueryRow("select document from leases where lease_id=$1 and $2 in (guest_id,host_id) and document is not null", r.URL.Query().Get("id"), u).Scan(&b) != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/pdf")
		w.Header().Set("Content-Disposition", "attachment; filename=lease.pdf")
		w.Write(b)
		return
	}
	var a action
	if r.Method != "POST" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<20)).Decode(&a) != nil {
		http.Error(w, "Invalid request or file too large", 400)
		return
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		http.Error(w, "Database unavailable", 503)
		return
	}
	defer tx.Rollback()
	var url, complexID string
	if path == "complex" {
		complexID, err = a.createComplex(tx, u)
	} else if path == "ach-checkout" {
		url, err = a.achCheckout(r.Context(), tx, u)
	} else if path == "checkout" && stripeEnabled() && !achEnabled() {
		url, err = checkout(tx, u, a.ID)
	} else {
		err = a.run(tx, u, path, demo && !stripeEnabled())
	}
	if err == nil {
		err = tx.Commit()
	}
	if err != nil {
		var dbErr *pq.Error
		if errors.As(err, &dbErr) && dbErr.Code == "GL001" {
			http.Error(w, "Books are locked for this date. Review the close in Books.", 422)
			return
		}
		var problem validation
		if errors.As(err, &problem) {
			http.Error(w, string(problem), 422)
			return
		}
		if !errors.Is(err, sql.ErrNoRows) {
			log.Print(path, ": ", err)
		}
		http.Error(w, "Unable to save. Check the details and refresh for recent changes.", 409)
		return
	}
	if path == "message" || path == "read" {
		s.live.signal(a.To)
		s.live.signal(u)
	}
	reply(w, map[string]string{"url": url, "complex": complexID})
}

var queries = map[string]string{
	"reviews":     reviewList,
	"vendors":     "select * from vendors where host_id=$1 order by name",
	"bills":       "select * from bill_balances where host_id=$1 order by due,created",
	"chart":       "select code,name,class from gl_accounts where $1::uuid is not null order by code",
	"journal":     "select * from gl_journal where host_id=$1 order by posted desc,created desc,id",
	"locks":       "select through_date from gl_periods where host_id=$1",
	"checkStatus": "select c.payment_id,c.amount,c.received,c.deposited,c.cleared,c.returned from assistance_checks c join payments p using(payment_id) where p.guest_id=$1 order by received desc",
	"checks":      "select id,payment_id,authority,reference,amount,received,deposited,cleared,returned,reason,bank,deposit_ref,fingerprint is not null as scanned from assistance_checks where host_id=$1 order by received desc,id",
	"book":        "select b.*,m.line_id from cash_book b left join bank_matches m on m.entry_id=b.id where host_id=$1 order by posted desc,created desc",
	"bank":        "select l.*,exists(select from bank_matches m where m.line_id=l.id) as matched from bank_lines l where host_id=$1 order by posted desc",
	"closes":      "select * from bank_closes where host_id=$1 order by period desc",
	"audit":       "select * from book_audit where host_id=$1 order by created desc limit 100",

	"complexes":    "select c.* from complexes c where host_id=$1 and exists(select from unit_groups g where g.host_id=c.host_id and g.building=c.building) order by building",
	"groups":       "select g.property_id,g.building,g.unit,c.id as complex_id from unit_groups g join complexes c using(host_id,building) where g.host_id=$1 order by g.building,g.unit",
	"models":       "select building,model,updated from building_models where host_id=$1",
	"distribution": "select created from inventory_keys where host_id=$1",
	"channels":     `select c.property_id,c.channel,c.status,c.url,c.checked,current_date-c.tracked_live_since as tracked_days,c.snapshot<>` + listingContent + ` as stale from listing_channels c join rentals r using(property_id) where r.host_id=$1 order by c.channel`,
	"investments":  `select i.*,coalesce((select json_agg(v order by valued) from valuations v where v.property_id=i.property_id),'[]') as history from investments i join properties using(property_id) where host_id=$1`,
	"files":        "select id,property_id,name,category,created,octet_length(content) bytes,left(extracted,4000) preview from files where owner_id=$1 order by created desc",
	"me":           "select user_id,name,email,phone_number,current_date as today from users join people using(user_id) where user_id=$1",
	"properties": `select p.*,case when p.host_id=$1 then current_date-(select listed_since from properties where property_id=p.property_id) end as listed_days from rentals p where host_id=$1 or (is_available and not booked)
 or exists(select from applications a where a.property_id=p.property_id and guest_id=$1)
 or exists(select from leases l where l.property_id=p.property_id and guest_id=$1)
 or exists(select from messages m where m.property_id=p.property_id and $1 in(sender_id,receiver_id))
 order by created_at desc`,
	"applications": `select a.*,p.host_id,u.name,u2.email from applications a join properties p using(property_id) join people u on u.user_id=guest_id join users u2 on u2.user_id=guest_id where $1 in(guest_id,host_id) order by submitted_at desc`,
	"leases":       "select * from lease_terms where $1 in(guest_id,host_id) order by end_date",
	"payments":     "select p.*,coalesce((select state from rent_ach where session_id=p.transaction_id and payment_id=p.payment_id),'') as ach_state,coalesce(p.payment_type='Rent' and p.payment_date<i.first_due,false) as carried from payment_balances p left join imported_units i using(lease_id) where payment_status<>'CANCELLED' and $1 in(guest_id,host_id) order by payment_date desc",
	"expenses":     "select e.* from expenses e join properties using(property_id) where host_id=$1 order by incurred desc",
	"repairs":      "select r.*,host_id,name from repairs r join properties p using(property_id) join people on user_id=reporter where $1 in(host_id,reporter) order by created desc",
	"messages":     "select m.*,s.name as sender,t.name as receiver from messages m join people s on sender_id=s.user_id join people t on receiver_id=t.user_id where $1 in(sender_id,receiver_id) order by sent_at",
	"notices":      "select * from notices where recipient=$1 order by created desc limit 60",
}
