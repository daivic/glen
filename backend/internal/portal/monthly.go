package portal

import (
	"context"
	"database/sql"
	"log"
	"strings"
	"time"
)

const openEnd = "9999-12-31"

// Generate obligations only. Nothing in this job initiates collection.
func MaintainRent(ctx context.Context, db *sql.DB) {
	ticker := time.NewTicker(time.Hour)
	defer ticker.Stop()
	for {
		if err := refreshRent(ctx, db); err != nil && ctx.Err() == nil {
			log.Print("renew monthly schedules: ", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
func refreshRent(ctx context.Context, db *sql.DB) error {
	rows, err := db.QueryContext(ctx, `select lease_id from monthly_terms join leases using(lease_id)
 where end_date>=current_date and (scheduled_until is null or scheduled_until<least(end_date,(date_trunc('month',current_date)+interval '25 months - 1 day')::date))`)
	if err != nil {
		return err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return err
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	for _, id := range ids {
		if _, err := db.ExecContext(ctx, "select extend_monthly($1,current_date)", id); err != nil {
			log.Print("monthly rent schedule: ", err)
		}
	}
	return nil
}

func startMonthly(tx *sql.Tx, id, anchor, assistance, authority string) error {
	if err := change(tx, `insert into monthly_terms(lease_id,anchor,assistance,authority)
 select lease_id,$2::date,$3::numeric,$4 from leases where lease_id=$1 and $3::numeric<=rent_amount and $2::date between start_date and end_date
 and $2::date between current_date-interval '10 years' and current_date+interval '1 year'`, id, anchor, assistance, authority); err != nil {
		return validation("Check the assistance amount and first monthly rent date.")
	}
	_, err := tx.Exec("select extend_monthly($1,current_date)", id)
	return err
}

func (a action) termChange(tx *sql.Tx, u, path string) error {
	notes := strings.TrimSpace(a.Notes)
	if notes == "" || len(notes) > 240 {
		return validation("Include a brief record of the agreement.")
	}
	var guest, prior string
	if err := tx.QueryRow(`select guest_id,end_date::text from leases where lease_id=$1 and property_id=$2 and host_id=$3 and end_date>=current_date for update`, a.ID, a.Property, u).Scan(&guest, &prior); err != nil || prior != a.Current {
		return validation("Lease changed or ended. Refresh and review.")
	}
	if path == "continue-monthly" {
		if prior == openEnd {
			return validation("Already month-to-month.")
		}
		if err := change(tx, `update leases l set end_date='9999-12-31' where lease_id=$1 and end_date<current_date+interval '1 year'
 and not exists(select from leases x where x.property_id=l.property_id and x.start_date>l.end_date)
 and not exists(select from lease_endings where lease_id=$1)`, a.ID); err != nil {
			return validation("Check for another booked term or an existing move-out. Continue within one year of expiry.")
		}
		if err := change(tx, `insert into monthly_terms(lease_id,anchor,prior_end,assistance,authority)
 select lease_id,$2::date+1,$2::date,assistance,authority from payments where lease_id=$1 and payment_type='Rent' order by payment_date desc limit 1`, a.ID, prior); err != nil {
			return err
		}
		if _, err := tx.Exec("select extend_monthly($1,current_date)", a.ID); err != nil {
			return err
		}
		a.End = "Month-to-month after " + prior
	} else {
		day, err := time.Parse("2006-01-02", a.End)
		if err != nil || a.End < time.Now().UTC().Format("2006-01-02") || day.After(time.Now().AddDate(1, 0, 0)) || a.End >= prior {
			return validation("Choose an earlier final day from today through the next year.")
		}
		if err := change(tx, `update leases set end_date=$2 where lease_id=$1 and start_date<$2::date`, a.ID, a.End); err != nil {
			return validation("The final day must follow the start date.")
		}
		// Lock before validating so a concurrent receipt or check cannot be hidden.
		if _, err = tx.Exec("select 1 from payments where lease_id=$1 and payment_date>$2 for update", a.ID, a.End); err != nil {
			return err
		}
		var blocked bool
		if err = tx.QueryRow(`select exists(select from payments p where lease_id=$1 and payment_date>$2 and
 (payment_status<>'PENDING' or resident_paid<>0 or prepaid<>0 or transaction_id is not null or exists(select from cash_book where payment_id=p.payment_id)
 or exists(select from assistance_checks where payment_id=p.payment_id)))`, a.ID, a.End).Scan(&blocked); err != nil || blocked {
			return validation("A later installment has payment or check activity. Review it before ending the lease.")
		}
		if _, err = tx.Exec("update payments set payment_status='CANCELLED' where lease_id=$1 and payment_date>$2 and payment_type='Rent'", a.ID, a.End); err != nil {
			return err
		}
		if err = change(tx, "insert into lease_endings(lease_id,original_end,final_day,reason) values($1,$2,$3,$4)", a.ID, prior, a.End, notes); err != nil {
			return err
		}
	}
	if err := change(tx, "insert into book_audit(host_id,action,detail) values($1,$2,$3)", u, path, a.ID+" · "+a.End+" · "+notes); err != nil {
		return err
	}
	return change(tx, "insert into notices(recipient,page,body) values($1,'Leases',$2)", guest, "Lease schedule updated · "+a.End)
}
