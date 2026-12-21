package portal

import (
	"database/sql"
	"fmt"
	"net/mail"
	"strings"
	"time"

	"github.com/google/uuid"
)

type arrear struct {
	Unit, Resident, Due, ResidentDue, AgencyDue, Authority string
}

type importRow struct {
	Arrears                                                                                     []arrear
	Monthly                                                                                     bool
	Prepaid                                                                                     string
	Unit, Resident, Email, Rent, Start, End, FirstDue, Held, Assistance, Authority, Beds, Baths string
	Vacant                                                                                      bool
}

func (a action) importRoll(tx *sql.Tx, u string) error {
	building := strings.Join(strings.Fields(a.Building), " ")
	if len(a.Roll) < 1 || len(a.Roll) > 150 || building == "" || len(building) > 90 || strings.TrimSpace(a.Address) == "" || strings.TrimSpace(a.City) == "" || strings.TrimSpace(a.State) == "" || strings.TrimSpace(a.Zip) == "" {
		return validation("Provide an address and 1–150 units for one building.")
	}
	if _, err := uuid.Parse(a.Request); err != nil {
		return validation("Refresh the import.")
	}
	if _, err := tx.Exec("select pg_advisory_xact_lock(hashtextextended($1,0))", u); err != nil {
		return err
	}
	var batch string
	if err := tx.QueryRow("insert into rent_imports(host_id,building,request_id) values($1,$2,$3) returning id", u, building, a.Request).Scan(&batch); err != nil {
		return validation("Import already submitted. Check Tenants.")
	}
	count := 0
	for i, r := range a.Roll {
		count += len(r.Arrears)
		if count > 1000 {
			return validation("Limit the import to 1,000 prior rent balances.")
		}
		if err := a.importUnit(tx, u, batch, building, r); err != nil {
			var reason = "Check for a duplicate unit, invalid dates, account lock or invalid values."
			if v, ok := err.(validation); ok {
				reason = string(v)
			}
			return validation(fmt.Sprintf("Row %d · %s No rows imported.", i+1, reason))
		}
	}
	return change(tx, "insert into book_audit(host_id,action,detail) values($1,'rent-roll',$2)", u, fmt.Sprintf("%s · %d units · %d prior balances · %s", building, len(a.Roll), count, batch))
}
func (a action) importUnit(tx *sql.Tx, u, batch, building string, r importRow) error {
	unit := strings.Join(strings.Fields(r.Unit), " ")
	if unit == "" || len(unit) > 32 || !cashAmount.MatchString(r.Rent) || strings.Trim(r.Rent, "0.") == "" {
		return validation("Enter a unit and positive monthly rent.")
	}
	if r.Prepaid == "" {
		r.Prepaid = "0"
	}
	if !cashAmount.MatchString(r.Prepaid) {
		return validation("Enter a nonnegative prepaid rent amount.")
	}
	if r.Held == "" {
		r.Held = "0"
	}
	if r.Assistance == "" {
		r.Assistance = "0"
	}
	if !cashAmount.MatchString(r.Held) || !cashAmount.MatchString(r.Assistance) {
		return validation("Check deposit and assistance amounts.")
	}
	r.Authority = strings.TrimSpace(r.Authority)
	r.Resident = strings.TrimSpace(r.Resident)
	r.Email = strings.TrimSpace(r.Email)
	if r.Monthly {
		r.End = openEnd
	}
	if r.Vacant {
		if len(r.Arrears) > 0 || r.Resident+r.Email+r.Start+r.End+r.FirstDue+r.Authority != "" || strings.Trim(r.Held+r.Assistance+r.Prepaid, "0.") != "" {
			return validation("Vacant units cannot carry tenant data.")
		}
	} else {
		if r.Resident == "" || len(r.Resident) > 100 || !pastDate(r.Start) {
			return validation("Enter the current resident and original start date.")
		}
		if r.Email != "" {
			parsed, e := mail.ParseAddress(r.Email)
			if e != nil || parsed.Address != r.Email {
				return validation("Check the contact email.")
			}
		}
		end, e := time.Parse("2006-01-02", r.End)
		due, e2 := time.Parse("2006-01-02", r.FirstDue)
		if e != nil || e2 != nil || r.Start > r.FirstDue || r.End < r.FirstDue || (!r.Monthly && (r.End == openEnd || end.After(due.AddDate(10, 0, 0)))) || r.End < time.Now().UTC().Format("2006-01-02") {
			return validation("Check active lease dates and the first unpaid rent date.")
		}
		if strings.Trim(r.Assistance, "0.") != "" && r.Authority == "" {
			return validation("Provide the housing authority.")
		}
	}
	var property string
	address := strings.TrimSpace(a.Address) + ", Unit " + unit
	err := tx.QueryRow(`insert into properties(host_id,property_type,title,address_line1,city,state,zip_code,rent_amount,bedrooms,bathrooms,is_available,amenities,description)
 select $1::uuid,'APARTMENT',$2,$3::text,$4,$5,$6::text,$7,nullif($8,'')::int,nullif($9,'')::numeric,false,'[]',''
 where not exists(select from properties where host_id=$1 and lower(address_line1)=lower($3::text) and zip_code=$6::text) returning property_id`,
		u, building+" · "+unit, address, a.City, a.State, a.Zip, r.Rent, r.Beds, r.Baths).Scan(&property)
	if err != nil {
		return err
	}
	if err = change(tx, "insert into unit_groups(property_id,host_id,building,unit) values($1,$2,$3,$4)", property, u, building, unit); err != nil {
		return err
	}
	if r.Vacant {
		return change(tx, "insert into imported_units(property_id,batch) values($1,$2)", property, batch)
	}
	// A disabled, unique identity prevents granting a lease by matching an unverified email.
	var guest, lease string
	if err = tx.QueryRow("insert into users(email,password_hash,first_name) values($1,'!offline',$2) returning user_id", uuid.NewString()+"@offline.glen.invalid", r.Resident).Scan(&guest); err != nil {
		return err
	}
	if err = tx.QueryRow(`insert into leases(property_id,host_id,guest_id,start_date,end_date,rent_amount,security_deposit)
 values($1,$2,$3,$4,$5,$6,$7) returning lease_id`, property, u, guest, r.Start, r.End, r.Rent, r.Held).Scan(&lease); err != nil {
		return err
	}
	if err = change(tx, `insert into imported_units(property_id,batch,lease_id,offline_id,contact,first_due) values($1,$2,$3,$4,$5,$6)`, property, batch, lease, guest, r.Email, r.FirstDue); err != nil {
		return err
	}
	if r.Monthly {
		if err = startMonthly(tx, lease, r.FirstDue, r.Assistance, r.Authority); err != nil {
			return err
		}
	} else if err = change(tx, `insert into payments(lease_id,guest_id,host_id,amount,payment_date,payment_type,assistance,authority)
 select lease_id,guest_id,host_id,rent_amount,d,'Rent',$2::numeric,$3 from leases cross join lateral rent_dates($4::date,end_date) d
 where lease_id=$1 and rent_amount>=$2::numeric`, lease, r.Assistance, r.Authority, r.FirstDue); err != nil {
		return validation("Check the schedule and assistance share.")
	}
	// Apply only to full scheduled rent, before importing earlier arrears.
	if strings.Trim(r.Prepaid, "0.") != "" {
		var complete bool
		err = tx.QueryRow(`with due as (
 select payment_id, amount-assistance as share,
 coalesce(sum(amount-assistance) over(order by payment_date rows between unbounded preceding and 1 preceding),0) as prior
 from payments where lease_id=$1 and payment_type='Rent'
 ), applied as (
 update payments p set prepaid=least(share,$2::numeric-prior)
 from due d where d.payment_id=p.payment_id and prior<$2::numeric and share>0
 returning p.prepaid)
 select coalesce(sum(prepaid),0)=$2::numeric from applied`, lease, r.Prepaid).Scan(&complete)
		if err != nil {
			return err
		}
		if !complete {
			return validation("Prepaid rent exceeds scheduled resident shares. Check the first full rent date and lease term.")
		}
	}
	if err = importArrears(tx, lease, r); err != nil {
		return err
	}
	if strings.Trim(r.Held, "0.") != "" {
		var payment string
		if err = tx.QueryRow(`insert into payments(lease_id,guest_id,host_id,amount,payment_date,payment_type,payment_status,paid_on,payment_method)
 select lease_id,guest_id,host_id,security_deposit,current_date,'Deposit','PAID',current_date,'Opening balance' from leases where lease_id=$1 returning payment_id`, lease).Scan(&payment); err != nil {
			return err
		}
		return change(tx, "update cash_book set opening=true where payment_id=$1", payment)
	}
	return nil
}
func (a action) connectResident(tx *sql.Tx, u string) error {
	var guest, old string
	err := tx.QueryRow(`select app.guest_id,i.offline_id from imported_units i join leases l using(lease_id)
 join applications app on app.property_id=l.property_id join users v on v.user_id=app.guest_id
 where l.host_id=$1 and l.lease_id=$2 and l.property_id=$3 and i.offline_id=l.guest_id and i.connected is null
 and app.application_id=$4 and app.status='APPROVED' and lower(v.email)=lower($5::text)
 and (i.contact='' or lower(i.contact)=lower(v.email)) and app.guest_id<>l.host_id
 for update of i,l,app`, u, a.ID, a.Property, a.To, strings.TrimSpace(a.Email)).Scan(&guest, &old)
	if err != nil {
		return validation("Verify the approved account email and the imported resident contact.")
	}
	if err = change(tx, "update leases set guest_id=$1 where lease_id=$2 and guest_id=$3", guest, a.ID, old); err != nil {
		return err
	}
	if err = change(tx, "update payments set guest_id=$1 where lease_id=$2 and guest_id=$3", guest, a.ID, old); err != nil {
		return err
	}
	if err = change(tx, "update imported_units set connected=now() where lease_id=$1", a.ID); err != nil {
		return err
	}
	if _, err = tx.Exec("delete from invitations where property_id=$1", a.Property); err != nil {
		return err
	}
	return change(tx, "insert into book_audit(host_id,action,detail) values($1,'connect-resident',$2)", u, a.ID+" · "+guest)
}

// Only outstanding principal enters the rent schedule. The cash book records
// actual collections later, through the same receipt path as ordinary rent.
func importArrears(tx *sql.Tx, lease string, row importRow) error {
	seen := map[string]bool{}
	clean := func(s string) string { return strings.Join(strings.Fields(s), " ") }
	for _, b := range row.Arrears {
		if !strings.EqualFold(clean(b.Unit), clean(row.Unit)) || !strings.EqualFold(clean(b.Resident), clean(row.Resident)) {
			return validation("Match each prior balance to its unit and resident.")
		}
		if !pastDate(b.Due) || b.Due < row.Start || b.Due[:7] >= row.FirstDue[:7] || seen[b.Due[:7]] {
			return validation("Use one prior rent balance per month, within the tenancy and before the first full month.")
		}
		seen[b.Due[:7]] = true
		authority := clean(b.Authority)
		if !cashAmount.MatchString(b.ResidentDue) || !cashAmount.MatchString(b.AgencyDue) || len(authority) > 140 {
			return validation("Check prior resident and agency balances.")
		}
		if err := change(tx, `insert into payments(lease_id,guest_id,host_id,amount,payment_date,payment_type,assistance,authority)
 select lease_id,guest_id,host_id,$2::numeric+$3::numeric,$4,'Rent',$3::numeric,case when $3::numeric>0 then $5::text else '' end
 from leases where lease_id=$1 and $2::numeric+$3::numeric>0 and $2::numeric+$3::numeric<=rent_amount and ($3::numeric=0 or $5::text<>'')`, lease, b.ResidentDue, b.AgencyDue, b.Due, authority); err != nil {
			return validation("Prior rent must be positive, within monthly rent, and include the authority for unpaid assistance.")
		}
	}
	return nil
}
