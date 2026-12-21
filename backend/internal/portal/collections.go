package portal

import (
	"crypto/sha256"
	"database/sql"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
)

var cashAmount = regexp.MustCompile(`^\d{1,8}(\.\d{1,2})?$`)
var checkRef = regexp.MustCompile(`(?i)\b(?:check|cheque|warrant)(?:\s*(?:number|no\.?))?[\s:#-]*([0-9]{3,16})\b`)
var checkValue = regexp.MustCompile(`\$\s*([0-9][0-9,]*\.[0-9]{2})\b`)

// A scan only proposes fields and a duplicate fingerprint. Neither the image
// nor OCR text is written to the database, sent to a bank or returned in state.
func scanCheck(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Upload a check", 405)
		return
	}
	b, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 8<<20))
	if e != nil {
		http.Error(w, "Use a file up to 8 MB.", 400)
		return
	}
	switch http.DetectContentType(b) {
	case "image/png", "image/jpeg", "application/pdf":
	default:
		http.Error(w, "Choose a JPG, PNG or PDF.", 422)
		return
	}
	text, err := extract(r.Context(), b)
	if err != nil {
		http.Error(w, "Could not read the check. Enter details manually.", 422)
		return
	}
	fields := map[string]string{"fingerprint": fmt.Sprintf("%x", sha256.Sum256(b))}
	if m := checkRef.FindStringSubmatch(text); m != nil {
		fields["reference"] = m[1]
	}
	if m := checkValue.FindStringSubmatch(text); m != nil {
		fields["amount"] = strings.ReplaceAll(m[1], ",", "")
	}
	reply(w, fields)
}
func pastDate(d string) bool {
	v, e := time.Parse("2006-01-02", d)
	return e == nil && v.Year() >= 1900 && !v.After(time.Now())
}
func (a action) share(tx *sql.Tx, u string) error {
	authority := strings.Join(strings.Fields(a.Authority), " ")
	if !cashAmount.MatchString(a.Amount) || len(authority) > 140 {
		return validation("Check the authority and monthly amount.")
	}
	var lease, day string
	if e := tx.QueryRow("select p.lease_id,p.payment_date::text from payments p join leases l using(lease_id) where p.payment_id=$1 and p.host_id=$2 and payment_type='Rent' and payment_status='PENDING' for update of l,p", a.ID, u).Scan(&lease, &day); e != nil {
		return validation("Rent installment unavailable.")
	}
	rows, e := tx.Query(`select payment_id from payments where lease_id=$1 and payment_type='Rent' and payment_status<>'CANCELLED' and (payment_id=$2 or ($3 and payment_date>$4)) order by payment_date for update`, lease, a.ID, a.Future, day)
	if e != nil {
		return e
	}
	var ids []string
	for rows.Next() {
		var id string
		if e = rows.Scan(&id); e != nil {
			rows.Close()
			return e
		}
		ids = append(ids, id)
	}
	if e = rows.Err(); e != nil {
		return e
	}
	for _, id := range ids {
		err := change(tx, `with changed as (update payments set assistance=$1::numeric,authority=case when $1::numeric=0 then '' else $2 end
 where payment_id=$3 and payment_status='PENDING' and resident_paid=0 and prepaid=0 and $1::numeric<=amount and ($1::numeric=0 or $2<>'')
 and not exists(select from assistance_checks where payment_id=$3 and returned is null)
 returning payment_id,host_id,authority,assistance)
 insert into share_history(payment_id,actor,authority,assistance) select * from changed`, a.Amount, authority, id)
		if err != nil {
			return validation("Enter an authority and share up to total rent. Only untouched months can be changed. Try this month alone.")
		}
	}
	if a.Future {
		_, e = tx.Exec("update monthly_terms set assistance=$1::numeric,authority=case when $1::numeric=0 then '' else $2 end where lease_id=$3", a.Amount, authority, lease)
		return e
	}
	return nil
}
func (a action) check(tx *sql.Tx, u, path string) error {
	if !pastDate(a.Date) {
		return validation("Enter a valid date through today.")
	}
	if path == "check" {
		if !cashAmount.MatchString(a.Amount) || strings.TrimSpace(a.Reference) == "" || len(a.Reference) > 64 {
			return validation("Enter the check number and amount.")
		}
		if a.Fingerprint != "" && !regexp.MustCompile("^[0-9a-f]{64}$").MatchString(a.Fingerprint) {
			return validation("Invalid scan.")
		}
		var id string
		if e := tx.QueryRow("select payment_id from payments where payment_id=$1 and host_id=$2 and payment_status<>'CANCELLED' for update", a.ID, u).Scan(&id); e != nil {
			return validation("Payment unavailable.")
		}
		e := change(tx, `insert into assistance_checks(payment_id,host_id,authority,reference,amount,received,fingerprint)
 select payment_id,host_id,authority,$2,$3::numeric,$4,nullif($5,'') from payment_balances where payment_id=$1 and assistance-agency_paid-pending_check>=$3::numeric`, a.ID, strings.TrimSpace(a.Reference), a.Amount, a.Date, a.Fingerprint)
		if e != nil {
			return validation("Check already recorded or amount exceeds the remaining agency share. Check the number and scan.")
		}
		return nil
	}
	var id string
	if err := tx.QueryRow("select payment_id from assistance_checks where id=$1 and host_id=$2 and returned is null for update", a.ID, u).Scan(&id); err != nil {
		return validation("Check unavailable or already returned.")
	}
	if _, err := tx.Exec("select 1 from payments where payment_id=$1 for update", id); err != nil {
		return err
	}
	switch path {
	case "deposit":
		if strings.TrimSpace(a.Bank) == "" || strings.TrimSpace(a.Reference) == "" {
			return validation("Enter bank and deposit confirmation.")
		}
		return change(tx, `update assistance_checks set deposited=$1,bank=$2,deposit_ref=$3 where id=$4 and deposited is null and received<=$1::date`, a.Date, a.Bank, a.Reference, a.ID)
	case "clear":
		return change(tx, `with c as (update assistance_checks set cleared=$1 where id=$2 and cleared is null and deposited<=$1::date returning *)
 insert into cash_book(host_id,property_id,payment_id,check_id,posted,kind,amount,memo)
 select c.host_id,l.property_id,c.payment_id,c.id,c.cleared,'Assistance',c.amount,c.authority||' #'||c.reference from c join payments p using(payment_id) join leases l using(lease_id)`, a.Date, a.ID)
	case "return":
		if strings.TrimSpace(a.Notes) == "" {
			return validation("Give the return or void reason.")
		}
		if err := change(tx, `update assistance_checks set returned=$1,reason=$2 where id=$3 and coalesce(cleared,deposited,received)<=$1::date`, a.Date, a.Notes, a.ID); err != nil {
			return err
		}
		_, err := tx.Exec(`insert into cash_book(host_id,property_id,payment_id,check_id,posted,kind,amount,memo,reversal_of)
 select host_id,property_id,payment_id,check_id,$1,kind,-amount,'Returned check',id from cash_book where check_id=$2 and reversal_of is null`, a.Date, a.ID)
		return err
	}
	return validation("Unknown check action")
}
func (a action) reverseReceipt(tx *sql.Tx, u string) error {
	if strings.TrimSpace(a.Notes) == "" {
		return validation("Give the reversal reason.")
	}
	var payment string
	if err := tx.QueryRow("select p.payment_id from payments p join cash_book b using(payment_id) where b.id=$1 and b.host_id=$2 for update of p", a.ID, u).Scan(&payment); err != nil {
		return validation("Receipt unavailable.")
	}
	return change(tx, `with r as (
 update payments p set resident_paid=resident_paid-b.amount,paid_on=null,payment_status='PENDING',payment_method=null
 from cash_book b where b.id=$1 and b.host_id=$2 and b.payment_id=p.payment_id and b.kind in ('Rent','Deposit') and b.memo<>'Stripe' and not b.opening and b.amount>0 and p.payment_status<>'CHECKOUT'
 and not exists(select from cash_book where payment_id=p.payment_id and kind='Deposit refund')
 and not exists(select from cash_book where reversal_of=b.id)
 returning b.*)
 insert into cash_book(host_id,property_id,payment_id,posted,kind,amount,memo,reversal_of)
 select host_id,property_id,payment_id,current_date,kind,-amount,$3,id from r`, a.ID, u, a.Notes)
}
