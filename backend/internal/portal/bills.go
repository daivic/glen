package portal

import (
	"database/sql"
	"fmt"
	"strings"
	"time"
)

func (a action) payable(tx *sql.Tx, u, path string) error {
	title := strings.Join(strings.Fields(a.Title), " ")
	if path == "vendor" {
		if title == "" {
			return validation("Enter the vendor name.")
		}
		if a.ID != "" {
			return change(tx, "update vendors set name=$1,trade=$2,phone=$3,email=$4 where id=$5 and host_id=$6", title, a.Kind, a.Phone, a.Email, a.ID, u)
		}
		return change(tx, "insert into vendors(host_id,name,trade,phone,email) select $1::uuid,$2,$3,$4,$5 where exists(select from properties where host_id=$1)", u, title, a.Kind, a.Phone, a.Email)
	}
	var detail string
	switch path {
	case "bill":
		invoice := strings.TrimSpace(a.Reference)
		_, err := time.Parse("2006-01-02", a.End)
		if title == "" || invoice == "" || err != nil || !pastDate(a.Date) || a.Date > a.End || !cashAmount.MatchString(a.Amount) || strings.Trim(a.Amount, "0.") == "" {
			return validation("Check the invoice number, amount and issue and due dates.")
		}
		if a.Vendor == "" {
			name := strings.Join(strings.Fields(a.VendorName), " ")
			if name == "" {
				return validation("Enter a vendor name.")
			}
			if err := tx.QueryRow("insert into vendors(host_id,name) values($1,$2) returning id", u, name).Scan(&a.Vendor); err != nil {
				return validation("Choose an existing vendor or enter a different name.")
			}
		}
		err = tx.QueryRow(`insert into bills(host_id,vendor_id,property_id,invoice,title,issued,due,amount,account,file_id,repair_id)
 select p.host_id,v.id,p.property_id,$4,$5,$6,$7,$8,$9,nullif($10,'')::uuid,nullif($11,'')::uuid
 from properties p join vendors v using(host_id) where p.host_id=$1 and v.id=$2 and p.property_id=$3
 and ($10='' or exists(select from files where id=nullif($10,'')::uuid and owner_id=$1 and (property_id is null or property_id=p.property_id)))
 and ($11='' or exists(select from repairs where id=nullif($11,'')::uuid and property_id=p.property_id)) returning id`, u, a.Vendor, a.Property, invoice, title, a.Date, a.End, a.Amount, a.Account, a.Document, a.Repair).Scan(&a.ID)
		if err != nil {
			return validation("Check the vendor, unit and invoice. An active invoice number or attachment cannot be reused.")
		}
		detail = invoice + " · " + a.Amount
	case "approve-bill":
		if err := change(tx, "update bills set approved=now(),revision=revision+1 where id=$1 and host_id=$2 and approved is null and voided is null", a.ID, u); err != nil {
			return err
		}
	case "void-bill":
		detail = strings.TrimSpace(a.Notes)
		if detail == "" {
			return validation("Record a reason for voiding this bill.")
		}
		if a.Revision == nil {
			return validation("Reload the bill.")
		}
		if err := change(tx, `update bills set voided=now(),reason=$1,revision=revision+1 where id=$2 and host_id=$3 and revision=$4 and voided is null and not exists(select from expenses where bill_id=$2)`, detail, a.ID, u, a.Revision); err != nil {
			return err
		}
	case "pay-bill":
		if _, err := a.payBill(tx, u); err != nil {
			return err
		}
		detail = a.Amount + " · " + a.Date + " · " + a.Reference
	default:
		return validation("Unknown bill action.")
	}
	return change(tx, "insert into book_audit(host_id,action,detail) values($1,$2,$3)", u, path, a.ID+" · "+detail)
}

// The bill tracks outstanding commitments. Only actual external payments
// create expenses, which post to the cash book via the existing trigger.
func (a action) payBill(tx *sql.Tx, u string) (string, error) {
	if !pastDate(a.Date) || !cashAmount.MatchString(a.Amount) || strings.Trim(a.Amount, "0.") == "" || strings.TrimSpace(a.Reference) == "" || a.Revision == nil {
		return "", validation("Enter the payment date, amount and reference.")
	}
	if err := change(tx, "update bills set revision=revision+1 where id=$1 and host_id=$2 and approved is not null and voided is null and revision=$3", a.ID, u, a.Revision); err != nil {
		return "", validation("Bill changed or awaiting approval. Reload before posting.")
	}
	var expense, entry string
	err := tx.QueryRow(`insert into expenses(property_id,title,amount,incurred,account,bill_id,receipt)
 select property_id,vendor||' #'||invoice||' · '||title,$1::numeric,$2::date,account,id,$3 from bill_balances
 where id=$4 and host_id=$5 and balance>=$1::numeric and issued<=$2::date returning id`, a.Amount, a.Date, a.Reference, a.ID, u).Scan(&expense)
	if err == sql.ErrNoRows {
		return "", validation("Payment exceeds the balance or predates the invoice.")
	}
	if err != nil {
		return "", err
	}
	err = tx.QueryRow("select id from cash_book where expense_id=$1", expense).Scan(&entry)
	if err != nil {
		return "", fmt.Errorf("bill posting: %w", err)
	}
	return entry, nil
}
