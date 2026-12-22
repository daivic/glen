package portal

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"golang.org/x/crypto/bcrypt"
	"net/http"
	"strings"
)

type validation string

func (v validation) Error() string { return string(v) }

type action struct {
	Count                                                                                                                            int
	Units                                                                                                                            []string
	Roll                                                                                                                             []importRow
	VendorName, Vendor, Document, Repair, Bill, Email                                                                                string
	Account, Debit, Credit, Request                                                                                                  string
	Authority, Reference, Bank, Fingerprint                                                                                          string
	Future                                                                                                                           bool
	Revision                                                                                                                         *int
	Lines                                                                                                                            []bankLine
	Entries                                                                                                                          []string
	Opening, Ending                                                                                                                  string
	Building, Unit, Channel, URL                                                                                                     string
	Model                                                                                                                            *underwriting
	Price, Purchased, Financing, Principal, Rate, Months, FirstDue, Valuation, Valued                                                string
	ID, Property, Title, Address, City, State, Zip, Kind, Description, Rent, Beds, Baths, Area                                       string
	Available                                                                                                                        bool
	Amenities, Photos, Remove                                                                                                        []string
	Phone, History, Employment, Move, Notes, Status, Start, End, Deposit, PDF, To, Priority, Amount, Date, Method, Password, Current string
}

func file(s string) ([]byte, error) {
	_, data, ok := strings.Cut(s, ",")
	b, err := base64.StdEncoding.DecodeString(data)
	if !ok || err != nil || len(b) > 8<<20 {
		return nil, validation("Invalid attachment. Maximum 8 MB.")
	}
	return b, nil
}
func change(tx *sql.Tx, q string, args ...any) error {
	r, e := tx.Exec(q, args...)
	if e != nil {
		return e
	}
	n, e := r.RowsAffected()
	if n == 0 {
		return validation("Record unavailable or already updated.")
	}
	return e
}
func (a action) run(tx *sql.Tx, u, path string, simulate bool) error {
	switch path {
	case "grant-review", "revoke-review":
		return a.reviewAccess(tx, u, path)
	case "import-roll":
		return a.importRoll(tx, u)
	case "bill", "vendor", "approve-bill", "void-bill", "pay-bill":
		return a.payable(tx, u, path)
	case "journal", "reverse-journal", "lock-books", "unlock-books", "refund-deposit":
		return a.ledger(tx, u, path)
	case "share":
		return a.share(tx, u)
	case "check", "deposit", "clear", "return":
		return a.check(tx, u, path)
	case "reverse-receipt":
		return a.reverseReceipt(tx, u)
	case "bank-import", "match", "unmatch", "close-month", "reopen-month", "bank-entry", "remove-line":
		return a.bankAction(tx, u, path)
	}
	if path == "seen" {
		_, e := tx.Exec("update notices set seen=true where recipient=$1", u)
		return e
	}
	if path == "password" {
		if Private() && len(a.Password) < 12 {
			return validation("Use a 12–72 byte password.")
		}
		var hash string
		if tx.QueryRow("select password_hash from users where user_id=$1 for update", u).Scan(&hash) != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(a.Current)) != nil || len(a.Password) < 8 || len(a.Password) > 72 {
			return validation("Check your current password and use 8–72 bytes for the new one.")
		}
		next, e := bcrypt.GenerateFromPassword([]byte(a.Password), bcrypt.DefaultCost)
		if e != nil {
			return e
		}
		return change(tx, "update users set password_hash=$1,recovery_hash=null,credentials_changed=clock_timestamp() where user_id=$2", string(next), u)
	}
	if path == "model" {
		return a.saveModel(tx, u)
	}
	if path == "property" {
		return a.saveProperty(tx, u)
	}
	var host, name string
	var available bool
	err := tx.QueryRow(`select host_id,coalesce(nullif(title,''),address_line1),is_available from properties where property_id=$1 for update`, a.Property).Scan(&host, &name, &available)
	if err != nil {
		return err
	}
	owner := host == u
	if owner && (path == "channel" || path == "market" || path == "untrack") {
		return a.marketing(tx, path)
	}
	if owner && path == "valuation" {
		return a.value(tx, a.Property)
	}
	if owner && path == "remove-value" {
		return change(tx, "delete from valuations where property_id=$1 and valued=$2", a.Property, a.Valued)
	}
	notify := func(to, page, body string) error {
		return change(tx, "insert into notices(recipient,page,body)values($1,$2,$3)", to, page, name+" · "+body)
	}
	switch path {
	case "continue-monthly", "end-lease":
		if owner {
			return a.termChange(tx, u, path)
		}
	case "connect-resident":
		if owner {
			return a.connectResident(tx, u)
		}
	case "join":
		if !owner {
			if err = change(tx, "delete from invitations where property_id=$1 and token=$2 and expires>now()", a.Property, a.ID); err != nil {
				return err
			}
			if err = change(tx, `insert into applications(property_id,guest_id,status,personal_info) values($1,$2,'APPROVED',jsonb_build_object('notes','Joined by private invitation','phone',$3::text))
 on conflict(property_id,guest_id) do update set status='APPROVED'`, a.Property, u, a.Phone); err != nil {
				return err
			}
			return notify(host, "Applications", "Tenant joined. Verify identity before linking or creating a lease.")
		}
	case "delete":
		if owner {
			return change(tx, `delete from properties where property_id=$1 and not exists(select from applications where property_id=$1) and not exists(select from leases where property_id=$1) and not exists(select from messages where property_id=$1)`, a.Property)
		}
	case "apply":
		if !owner && available && strings.TrimSpace(a.Phone) != "" && a.Employment != "" && a.History != "" {
			info, _ := json.Marshal(map[string]string{"phone": a.Phone, "move": a.Move, "notes": a.Notes})
			err = change(tx, `insert into applications(guest_id,property_id,personal_info,rental_history,employment_details)
 select $1,$2,$3,to_jsonb($4::text),to_jsonb($5::text) where $6::date>=current_date and not exists(select from leases where property_id=$2 and end_date>=current_date)
 on conflict(guest_id,property_id) do update set status='PENDING',submitted_at=now(),personal_info=excluded.personal_info,rental_history=excluded.rental_history,employment_details=excluded.employment_details where applications.status='WITHDRAWN'`, u, a.Property, info, a.History, a.Employment, a.Move)
			if err != nil {
				return err
			}
			return notify(host, "Applications", "New application")
		}
	case "decision":
		var guest string
		err = tx.QueryRow("select guest_id from applications where application_id=$1 and property_id=$2 and status='PENDING'", a.ID, a.Property).Scan(&guest)
		if err != nil {
			return err
		}
		if owner && (a.Status == "APPROVED" || a.Status == "REJECTED") || guest == u && a.Status == "WITHDRAWN" {
			if err = change(tx, "update applications set status=$1 where application_id=$2", a.Status, a.ID); err != nil {
				return err
			}
			if !owner {
				guest = host
			}
			return notify(guest, "Applications", "Application "+strings.ToLower(a.Status))
		}
	case "lease":
		if owner {
			return a.lease(tx, host, notify)
		}
	case "document":
		if owner {
			b, e := file(a.PDF)
			if e != nil || !bytes.HasPrefix(b, []byte("%PDF-")) {
				return validation("Choose a PDF under 8 MB.")
			}
			var guest string
			if e = tx.QueryRow("update leases set document=$1 where property_id=$2 and lease_id=$3 returning guest_id", b, a.Property, a.ID).Scan(&guest); e != nil {
				return e
			}
			return notify(guest, "Leases", "Lease PDF uploaded")
		}
	case "read":
		_, err = tx.Exec("update messages set is_read=true where receiver_id=$1 and sender_id=$2 and property_id=$3 and not is_read", u, a.To, a.Property)
		return err
	case "message":
		if owner {
			var offline bool
			if err = tx.QueryRow("select exists(select from imported_units where property_id=$1 and offline_id=$2 and connected is null)", a.Property, a.To).Scan(&offline); err != nil || offline {
				return validation("Connect the resident account before messaging.")
			}
		}
		if len(a.Notes) > 8000 {
			return validation("Messages can contain up to 8,000 bytes.")
		}
		if strings.TrimSpace(a.Notes) != "" && a.To != u {
			err = change(tx, `insert into messages(property_id,sender_id,receiver_id,content) select $1,$2,$3,$4 where
 ($3::uuid=$5 and ($6 or exists(select from messages where property_id=$1 and receiver_id=$2) or exists(select from applications where property_id=$1 and guest_id=$2) or exists(select from leases where property_id=$1 and guest_id=$2)))
 or ($2::uuid=$5 and (exists(select from messages where property_id=$1 and sender_id=$3) or exists(select from applications where property_id=$1 and guest_id=$3) or exists(select from leases where property_id=$1 and guest_id=$3)))`, a.Property, u, a.To, a.Notes, host, available)
			if err != nil {
				return err
			}
			return notify(a.To, "Messages", "New message")
		}
	case "repair":
		if strings.TrimSpace(a.Title) != "" {
			err = change(tx, `insert into repairs(property_id,reporter,title,notes,priority) select $1,$2,$3,$4,$5 where $6 or exists(select from leases where property_id=$1 and guest_id=$2 and current_date between start_date and end_date)`, a.Property, u, a.Title, a.Notes, a.Priority, owner)
			if err != nil || owner {
				return err
			}
			return notify(host, "Maintenance", a.Title)
		}
	case "resolve":
		if owner {
			var reporter string
			err = tx.QueryRow("update repairs set status=$1 where property_id=$2 and id=$3 returning reporter", a.Status, a.Property, a.ID).Scan(&reporter)
			if err != nil || reporter == host {
				return err
			}
			return notify(reporter, "Maintenance", "Request "+strings.ToLower(a.Status))
		}
	case "expense":
		if owner && a.Title != "" {
			return change(tx, "insert into expenses(property_id,title,amount,incurred,account) select $1,$2,$3,$4,coalesce(nullif($5,''),'5090') where $4::date<=current_date", a.Property, a.Title, a.Amount, a.Date, a.Account)
		}
	case "pay":
		if owner && (a.Method == "Cash" || a.Method == "Check" || a.Method == "Bank transfer") || simulate && !owner && a.Method == "Simulation" {
			var guest string
			if a.Amount != "" && (!cashAmount.MatchString(a.Amount) || a.Revision == nil) {
				return validation("Refresh and check the payment amount.")
			}
			err = tx.QueryRow(`update payments p set resident_paid=resident_paid+coalesce(nullif($5,'')::numeric,amount-assistance-resident_paid-prepaid),
 paid_on=case when coalesce(nullif($5,'')::numeric,amount-assistance-resident_paid-prepaid)=amount-assistance-resident_paid-prepaid then current_date end,
 payment_status=case when coalesce(nullif($5,'')::numeric,amount-assistance-resident_paid-prepaid)=amount-assistance-resident_paid-prepaid then 'PAID' else 'PENDING' end,payment_method=$1
 from leases l where l.lease_id=p.lease_id and l.property_id=$2 and p.payment_id=$3 and p.payment_status='PENDING' and $4 in(p.host_id,p.guest_id)
 and ($6::int is null or p.revision=$6) and coalesce(nullif($5,'')::numeric,amount-assistance-resident_paid-prepaid)>0
 and coalesce(nullif($5,'')::numeric,amount-assistance-resident_paid-prepaid)<=amount-assistance-resident_paid-prepaid returning p.guest_id`, a.Method, a.Property, a.ID, u, a.Amount, a.Revision).Scan(&guest)
			if err != nil {
				return validation("Payment changed or amount exceeds the resident balance. Refresh and try again.")
			}
			if !owner {
				guest = host
			}
			return notify(guest, "Payments", "Payment recorded")
		}
	}
	return validation("This action is unavailable.")
}
func (a action) saveProperty(tx *sql.Tx, u string) error {
	if strings.TrimSpace(a.Address) == "" || a.City == "" || a.State == "" || a.Zip == "" || a.Beds == "" || a.Baths == "" {
		return validation("Complete the address and room counts.")
	}
	amenities, _ := json.Marshal(a.Amenities)
	args := []any{u, a.Title, a.Address, a.City, a.State, a.Zip, a.Kind, a.Rent, a.Beds, a.Baths, a.Description, a.Available, amenities, a.Area}
	q := `insert into properties(host_id,title,address_line1,city,state,zip_code,property_type,rent_amount,bedrooms,bathrooms,description,is_available,amenities,square_footage) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,nullif($14,'')::int) returning property_id`
	if a.ID != "" {
		args = append(args, a.ID)
		q = `update properties set title=$2,address_line1=$3,city=$4,state=$5,zip_code=$6,property_type=$7,rent_amount=$8,bedrooms=$9,bathrooms=$10,description=$11,is_available=$12 and not exists(select from leases where property_id=$15 and end_date>=current_date),amenities=$13,square_footage=nullif($14,'')::int where host_id=$1 and property_id=$15 returning property_id`
	}
	if err := tx.QueryRow(q, args...).Scan(&a.ID); err != nil {
		return err
	}
	if err := a.group(tx, u); err != nil {
		return err
	}
	if err := a.invest(tx); err != nil {
		return err
	}
	for _, id := range a.Remove {
		if err := change(tx, "delete from property_images where image_id=$1 and property_id=$2", id, a.ID); err != nil {
			return err
		}
	}
	for i, s := range a.Photos {
		b, e := file(s)
		if e != nil {
			return e
		}
		switch http.DetectContentType(b) {
		case "image/jpeg", "image/png", "image/webp":
		default:
			return validation("Choose JPG, PNG or WebP photos.")
		}
		if e = change(tx, "insert into property_images(property_id,image_url,photo,order_index) values($1,'',$2,(select coalesce(max(order_index),0)+1 from property_images where property_id=$1))", a.ID, b); e != nil {
			return e
		}
		if i >= 9 {
			return validation("Add up to nine photos at once.")
		}
	}
	return nil
}
func (a action) lease(tx *sql.Tx, host string, notify func(string, string, string) error) error {
	var guest, id string
	monthly := a.Kind == "monthly"
	if monthly {
		a.End = openEnd
	}
	err := tx.QueryRow(`insert into leases(property_id,host_id,guest_id,start_date,end_date,rent_amount,security_deposit)
 select $1,$2,guest_id,$3,$4,$5,$6 from applications where property_id=$1 and application_id=$7 and status='APPROVED'
 and $6::numeric>=0 and (($8 and $4::date='9999-12-31') or (not $8 and $4::date<'9999-12-31' and $4::date<=$3::date+interval '10 years'))
 and not exists(select from leases where property_id=$1 and start_date<=$4 and end_date>=$3) returning lease_id,guest_id`, a.Property, host, a.Start, a.End, a.Rent, a.Deposit, a.ID, monthly).Scan(&id, &guest)
	if err != nil {
		return validation("Check dates and amounts. Leases must not overlap and can span up to ten years.")
	}
	if _, err = tx.Exec(`insert into payments(lease_id,guest_id,host_id,amount,payment_date,payment_type)
 select lease_id,guest_id,host_id,rent_amount,d,'Rent' from leases cross join lateral rent_dates(start_date,case when end_date<'9999-12-31' then end_date end) d where lease_id=$1
 union all select lease_id,guest_id,host_id,security_deposit,start_date,'Deposit' from leases where lease_id=$1 and security_deposit>0`, id); err != nil {
		return err
	}
	if monthly {
		if err = startMonthly(tx, id, a.Start, "0", ""); err != nil {
			return err
		}
	}
	if _, err = tx.Exec("delete from invitations where property_id=$1", a.Property); err != nil {
		return err
	}
	if err = change(tx, "update properties set is_available=false where property_id=$1", a.Property); err != nil {
		return err
	}
	if _, err = tx.Exec("update applications set status='REJECTED' where property_id=$1 and guest_id<>$2 and status='PENDING'", a.Property, guest); err != nil {
		return err
	}
	return notify(guest, "Leases", "Lease and payment schedule ready")
}
