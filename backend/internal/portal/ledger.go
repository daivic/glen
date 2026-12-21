package portal

import (
	"database/sql"
	"github.com/google/uuid"
	"strings"
)

func (a action) ledger(tx *sql.Tx, u, path string) error {
	if !pastDate(a.Date) {
		return validation("Choose a date through today.")
	}
	memo := strings.TrimSpace(a.Notes)
	if memo == "" || len(memo) > 240 {
		return validation("Include a brief explanation.")
	}
	if path == "lock-books" || path == "unlock-books" {
		if _, err := tx.Exec("select pg_advisory_xact_lock(hashtextextended($1,0))", u); err != nil {
			return err
		}
		if path == "lock-books" {
			if err := change(tx, `insert into gl_periods(host_id,through_date)
 select $1::uuid,$2::date where $2::date=(date_trunc('month',$2::date)+interval '1 month - 1 day')::date
 and $2::date<current_date and exists(select from properties where host_id=$1)
 and not exists(select from bank_lines b where b.host_id=$1 and posted<=$2::date and not exists
 (select from bank_closes c where c.host_id=b.host_id and c.account=b.account and c.period=date_trunc('month',b.posted)))
 on conflict(host_id) do update set through_date=excluded.through_date where gl_periods.through_date<excluded.through_date`, u, a.Date); err != nil {
				return validation("Choose a completed month and close all imported statements through that month.")
			}
		} else {
			if err := change(tx, "delete from gl_periods where host_id=$1 and through_date=$2", u, a.Date); err != nil {
				return err
			}
		}
		return change(tx, "insert into book_audit(host_id,action,detail) values($1,$2,$3)", u, path, a.Date+" · "+memo)
	}
	if _, err := uuid.Parse(a.Request); err != nil {
		return validation("Reload this form and try again.")
	}
	if path == "reverse-journal" {
		return change(tx, `insert into gl_adjustments(host_id,property_id,posted,debit,credit,amount,memo,opening,request_id,reversal_of)
 select host_id,property_id,$1::date,credit,debit,amount,$2,opening,$3,id from gl_adjustments where id=$4 and host_id=$5 and posted<=$1::date and reversal_of is null`, a.Date, memo, a.Request, a.ID, u)
	}
	if !cashAmount.MatchString(a.Amount) || strings.Trim(a.Amount, "0.") == "" {
		return validation("Enter a positive dollar amount with at most two decimals.")
	}
	if path == "refund-deposit" {
		var id string
		if err := tx.QueryRow("select payment_id from payments where payment_id=$1 and host_id=$2 and payment_type='Deposit' for update", a.ID, u).Scan(&id); err != nil {
			return validation("Deposit unavailable.")
		}
		return change(tx, `insert into cash_book(host_id,property_id,payment_id,posted,kind,amount,memo,request_id)
 select host_id,property_id,payment_id,$1::date,'Deposit refund',-$2::numeric,$3,$4::uuid from cash_book
 where payment_id=$5 group by host_id,property_id,payment_id having sum(amount)>=$2::numeric and max(posted)<=$1::date`, a.Date, a.Amount, memo, a.Request, a.ID)
	}
	var owner string
	if err := tx.QueryRow("select host_id from properties where property_id=$1 and host_id=$2", a.Property, u).Scan(&owner); err != nil {
		return validation("Choose your own unit.")
	}
	if a.Debit == a.Credit {
		return validation("Select different debit and credit accounts.")
	}
	// Rent and deposits can only be posted through their resident subledgers.
	var eligible bool
	if err := tx.QueryRow(`select count(*)=2 from gl_accounts where code in($1,$2) and class in ('Asset','Liability','Equity') and code<>'2100'`, a.Debit, a.Credit).Scan(&eligible); err != nil || !eligible {
		return validation("Use the resident or expense workflow for this account.")
	}
	if a.Kind == "movement" {
		code, sign := a.Credit, 1
		if a.Credit == "1000" {
			code, sign = a.Debit, -1
		} else if a.Debit != "1000" {
			return validation("Include cash on one side of the entry.")
		}
		if code == "3200" {
			return validation("Choose opening balance for opening equity.")
		}
		return change(tx, `insert into cash_book(host_id,property_id,posted,kind,amount,memo,counterpart,request_id) values($1,$2,$3,'Balance movement',$4::numeric*$5::integer,$6,$7,$8)`, u, a.Property, a.Date, a.Amount, sign, memo, code, a.Request)
	}
	if a.Kind != "opening" && (a.Kind != "adjustment" || a.Debit == "1000" || a.Credit == "1000") {
		return validation("Use a cash movement for bank activity.")
	}
	return change(tx, `insert into gl_adjustments(host_id,property_id,posted,debit,credit,amount,memo,opening,request_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9)`, u, a.Property, a.Date, a.Debit, a.Credit, a.Amount, memo, a.Kind == "opening", a.Request)
}
