package portal

import (
	"crypto/sha256"
	"database/sql"
	"fmt"
	"regexp"
	"strings"
)

type bankLine struct{ Date, Description, Amount, External string }

var signedMoney = regexp.MustCompile(`^-?[0-9]{1,12}(\.[0-9]{1,2})?$`)

// Serialise statement edits and close decisions per owner. A close freezes
// statement matches only. Cash entries can clear in a later period.
func (a action) bankAction(tx *sql.Tx, u, path string) error {
	if _, err := tx.Exec("select pg_advisory_xact_lock(hashtextextended($1,0))", u); err != nil {
		return err
	}
	bank := strings.TrimSpace(a.Bank)
	day := a.Date
	var amount string
	line := path == "match" || path == "unmatch" || path == "bank-entry" || path == "remove-line"
	if line {
		if err := tx.QueryRow("select account,posted::text,amount::text from bank_lines where id=$1 and host_id=$2", a.ID, u).Scan(&bank, &day, &amount); err != nil {
			return validation("Statement item unavailable.")
		}
		day = day[:7] + "-01"
	}
	if bank == "" || len(bank) > 100 || !pastDate(day) || !strings.HasSuffix(day, "-01") {
		return validation("Enter the bank nickname and statement month.")
	}
	var locked bool
	if err := tx.QueryRow("select exists(select from gl_periods where host_id=$1 and through_date>=$2::date)", u, day).Scan(&locked); err != nil || locked {
		return validation("Books are locked for this period.")
	}
	var closed bool
	if err := tx.QueryRow("select exists(select from bank_closes where host_id=$1 and account=$2 and period=$3)", u, bank, day).Scan(&closed); err != nil {
		return err
	}
	if closed != (path == "reopen-month") {
		return validation("Statement status changed. Reopen a closed statement before editing it.")
	}
	detail := bank + " · " + day[:7]
	if line {
		detail += " · " + a.ID + " " + amount
	}
	switch path {
	case "bank-import":
		if len(a.Lines) == 0 || len(a.Lines) > 2000 {
			return validation("Choose 1–2,000 transactions.")
		}
		counts := map[string]int{}
		added := int64(0)
		for _, l := range a.Lines {
			l.Description = strings.TrimSpace(l.Description)
			if !pastDate(l.Date) || day[:7] != l.Date[:7] || l.Description == "" || !signedMoney.MatchString(l.Amount) {
				return validation("Check transaction dates, descriptions and signed amounts.")
			}
			whole, fraction, _ := strings.Cut(l.Amount, ".")
			l.Amount = whole + "." + (fraction + "00")[:2]
			key := fmt.Sprintf("%x", sha256.Sum256([]byte(l.Date+"|"+l.Description+"|"+l.Amount)))
			counts[key]++
			id := fmt.Sprintf("%s-%d", key, counts[key])
			if l.External != "" {
				id = "id:" + l.External
			}
			r, e := tx.Exec(`insert into bank_lines(host_id,account,posted,description,amount,external_id) values($1,$2,$3,$4,$5,$6)
 on conflict(host_id,account,external_id) do nothing`, u, bank, l.Date, l.Description, l.Amount, id)
			if e != nil {
				return e
			}
			n, e := r.RowsAffected()
			if e != nil {
				return e
			}
			if n == 0 && l.External != "" {
				var same bool
				if err := tx.QueryRow("select posted=$1 and amount=$2 and description=$3 from bank_lines where host_id=$4 and account=$5 and external_id=$6", l.Date, l.Amount, l.Description, u, bank, id).Scan(&same); err != nil || !same {
					return validation("Conflicting bank transaction ID. Check your statement.")
				}
			}
			added += n
		}
		detail += fmt.Sprintf(" · %d added, %d skipped", added, int64(len(a.Lines))-added)
	case "unmatch":
		if err := change(tx, "delete from bank_matches where line_id=$1", a.ID); err != nil {
			return err
		}
	case "remove-line":
		if err := change(tx, "delete from bank_lines where id=$1 and not exists(select from bank_matches where line_id=$1)", a.ID); err != nil {
			return err
		}
	case "match", "bank-entry":
		var matched bool
		if err := tx.QueryRow("select exists(select from bank_matches where line_id=$1)", a.ID).Scan(&matched); err != nil || matched {
			return validation("Already matched.")
		}
		if path == "match" && a.Bill != "" {
			if a.Reference != "" || !strings.HasPrefix(amount, "-") {
				return validation("Choose one bill and a bank debit.")
			}
			var posted string
			if err := tx.QueryRow("select posted::text from bank_lines where id=$1", a.ID).Scan(&posted); err != nil {
				return err
			}
			payment := action{ID: a.Bill, Revision: a.Revision, Amount: strings.TrimPrefix(amount, "-"), Date: posted, Reference: "Statement " + a.ID}
			entry, err := payment.payBill(tx, u)
			if err != nil {
				return err
			}
			a.Entries = []string{entry}
			detail += " · bill " + a.Bill
		}
		if path == "match" && a.Reference != "" {
			// Both changes roll back if the check is no longer pending or totals differ.
			var posted, id string
			if err := tx.QueryRow(`select b.posted::text from bank_lines b join assistance_checks c on c.host_id=b.host_id and c.bank=b.account and c.amount=b.amount where b.id=$1 and c.id=$2`, a.ID, a.Reference).Scan(&posted); err != nil {
				return validation("Check bank or amount does not match.")
			}
			if err := (action{ID: a.Reference, Date: posted}).check(tx, u, "clear"); err != nil {
				return err
			}
			if err := tx.QueryRow("select id from cash_book where check_id=$1 and reversal_of is null", a.Reference).Scan(&id); err != nil {
				return err
			}
			a.Entries = []string{id}
			detail += " · cleared check " + a.Reference
		}
		if path == "bank-entry" {
			var id string
			if strings.HasPrefix(amount, "-") {
				var expense string
				if err := tx.QueryRow(`insert into expenses(property_id,title,amount,incurred,account) select property_id,left(b.description,100),-amount,posted,coalesce(nullif($3,''),'5090') from properties p join bank_lines b using(host_id) where p.property_id=$1 and b.id=$2 returning id`, a.Property, a.ID, a.Account).Scan(&expense); err != nil {
					return err
				}
				if err := tx.QueryRow("select id from cash_book where expense_id=$1", expense).Scan(&id); err != nil {
					return err
				}
			} else {
				if err := tx.QueryRow(`insert into cash_book(host_id,property_id,posted,kind,amount,memo) select host_id,property_id,posted,'Other income',amount,left(b.description,240) from properties p join bank_lines b using(host_id) where p.property_id=$1 and b.id=$2 returning id`, a.Property, a.ID).Scan(&id); err != nil {
					return err
				}
			}
			a.Entries = []string{id}
		}
		if len(a.Entries) == 0 || len(a.Entries) > 2000 {
			return validation("Select book entries.")
		}
		for _, id := range a.Entries {
			if err := change(tx, "insert into bank_matches select $1,id,now() from cash_book where id=$2 and host_id=$3 and not opening", a.ID, id, u); err != nil {
				return validation("Entry unavailable or already matched.")
			}
		}
		var exact bool
		if err := tx.QueryRow("select sum(amount)=$2::numeric from cash_book join bank_matches on entry_id=id where line_id=$1", a.ID, amount).Scan(&exact); err != nil || !exact {
			return validation("Selected total must equal the statement amount.")
		}
		detail += " · " + strings.Join(a.Entries, ",")
	case "close-month":
		if !signedMoney.MatchString(a.Opening) || !signedMoney.MatchString(a.Ending) {
			return validation("Enter both statement balances.")
		}
		if err := change(tx, `insert into bank_closes(host_id,account,period,opening,ending)
 select $1::uuid,$2::text,$3::date,$4::numeric,$5::numeric from bank_lines b
 where host_id=$1 and account=$2 and posted>=$3::date and posted<$3::date+interval '1 month'
 having count(*)>0 and bool_and(exists(select from bank_matches where line_id=b.id)) and sum(amount)+$4::numeric=$5::numeric
 and not exists(select from bank_closes where host_id=$1 and account=$2 and ((period=$3::date-interval '1 month' and ending<>$4::numeric) or (period=$3::date+interval '1 month' and opening<>$5::numeric)))`, u, bank, day, a.Opening, a.Ending); err != nil {
			return validation("Match every line and verify opening, ending and adjacent statement balances.")
		}
		detail += " · " + a.Opening + " → " + a.Ending
	case "reopen-month":
		if strings.TrimSpace(a.Notes) == "" {
			return validation("Give a reason for reopening.")
		}
		if err := change(tx, "delete from bank_closes where host_id=$1 and account=$2 and period=$3", u, bank, day); err != nil {
			return err
		}
		detail += " · " + a.Notes
	}
	return change(tx, "insert into book_audit(host_id,action,detail) values($1,$2,$3)", u, path, detail)
}
