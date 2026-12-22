package portal

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
)

const reviewList = `select f.id,f.building,f.host_id=$1 as outgoing,
 case when f.host_id=$1 then r.email else h.email end as contact,
 f.through_month,f.expires,cardinality(f.units) as count
 from financial_reviews f join users h on h.user_id=f.host_id join users r on r.user_id=f.reviewer
 where $1 in (f.host_id,f.reviewer) and f.revoked is null and f.expires>now() order by f.created desc`

func (a action) reviewAccess(tx *sql.Tx, u, path string) error {
	if !Private() {
		return validation("Financial sharing requires private access.")
	}
	var building, contact, review string
	if path == "grant-review" {
		if !pastDate(a.Date) {
			return validation("Choose a report month through today.")
		}
		var hash string
		if tx.QueryRow("select password_hash from users where user_id=$1 for update", u).Scan(&hash) != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(a.Current)) != nil {
			return validation("Check your current password.")
		}
		// Bind to the exact properties the owner saw, never future additions to the building.
		err := tx.QueryRow(`with scope as (
 select array_agg(g.property_id order by g.property_id) ids from unit_groups g join properties p on p.property_id=g.property_id and p.host_id=g.host_id
 where g.host_id=$1 and g.building=$2)
 insert into financial_reviews(host_id,reviewer,building,units,through_month)
 select $1,v.user_id,$2,scope.ids,$5::date from users v join private_access a using(user_id) cross join scope
 where v.email=$3 and v.user_id<>$1 and a.enabled and scope.ids=$4::uuid[]
 and $5::date=date_trunc('month',$5::date)::date and $5::date<=current_date
 and not exists(select from financial_reviews f where f.host_id=$1 and f.reviewer=v.user_id and f.building=$2 and f.revoked is null and f.expires>now())
 returning id,building`, u, a.Building, strings.TrimSpace(a.Email), pq.Array(a.Units), a.Date).Scan(&review, &building)
		if err != nil {
			return validation("Check the enrolled email, unit list and report month. Revoke any existing grant before replacing it.")
		}
		contact = strings.TrimSpace(a.Email) + " through " + a.Date[:7]
	} else {
		if err := tx.QueryRow(`update financial_reviews f set revoked=clock_timestamp() from users v
 where f.id=$1 and f.host_id=$2 and v.user_id=f.reviewer and revoked is null returning f.id,f.building,v.email`, a.ID, u).Scan(&review, &building, &contact); err != nil {
			return validation("Review unavailable.")
		}
	}
	return change(tx, "insert into book_audit(host_id,action,detail) values($1,$2,$3)", u, path, building+" · "+contact+" · "+review)
}

// A reviewer never impersonates an owner. Only allowlisted journal fields
// are returned, excluding free-text descriptions and counterparty details.
func (s server) review(w http.ResponseWriter, r *http.Request, u string) {
	if !Private() || r.Method != "GET" {
		http.NotFound(w, r)
		return
	}
	var raw json.RawMessage
	err := s.db.QueryRowContext(r.Context(), `with permitted as (
 select f.* from financial_reviews f join private_access a on a.user_id=f.host_id and a.enabled
 where f.id=$1 and reviewer=$2 and revoked is null and f.expires>now()
 ), scoped as (
 select g.property_id,g.unit,g.building,f.host_id,f.through_month
 from permitted f join unit_groups g on g.host_id=f.host_id and g.building=f.building and g.property_id=any(f.units)
 join properties p on p.property_id=g.property_id and p.host_id=g.host_id
 ), lines as (
 select j.id,j.property_id,j.posted,j.kind,j.kind as memo,j.debit,j.credit,j.amount,j.reversal_of,
 case when b.id is null or b.opening then 'Not applicable'
 when m.entry_id is null then 'Unmatched' else 'Matched' end as bank_status
 from scoped s join gl_journal j using(property_id,host_id)
 left join cash_book b on b.id=j.id and b.host_id=j.host_id
 left join bank_matches m on m.entry_id=b.id
 where j.posted<s.through_month+interval '1 month' order by j.posted desc,j.created desc,j.id
 )
 select json_build_object('journal',coalesce((select json_agg(l) from lines l),'[]'),
 'groups',(select json_agg(json_build_object('property_id',property_id,'unit',unit,'building',building) order by unit) from scoped))
 from permitted where cardinality(units)=(select count(*) from scoped)`, r.URL.Query().Get("id"), u).Scan(&raw)
	if err != nil {
		http.Error(w, "Report access expired, changed or unavailable.", 403)
		return
	}
	reply(w, raw)
}
