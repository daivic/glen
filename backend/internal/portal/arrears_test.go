package portal

import (
	"database/sql"
	"github.com/google/uuid"
	"os"
	"testing"
)

func TestArrearsValidation(t *testing.T) {
	dsn := os.Getenv("GLEN_TEST_DSN")
	if dsn == "" {
		t.Skip("set GLEN_TEST_DSN to a migrated test database")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	tx, err := db.Begin()
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	var day, host string
	if err = tx.QueryRow("insert into users(email,password_hash) values($1,'!test') returning user_id,current_date::text", uuid.NewString()+"@test.invalid").Scan(&host, &day); err != nil {
		t.Fatal(err)
	}
	valid := arrear{Unit: "A", Resident: "Sample", Due: "2025-02-01", ResidentDue: "25.50", AgencyDue: "100", Authority: "City"}
	for _, test := range []struct {
		name string
		edit func(*arrear)
	}{
		{"duplicate month", func(b *arrear) { b.Due = "2025-02-20" }},
		{"overlap", func(b *arrear) { b.Due = day }},
		{"wrong tenant", func(b *arrear) { b.Resident = "Different" }},
		{"wrong unit", func(b *arrear) { b.Unit = "B" }},
		{"negative", func(b *arrear) { b.ResidentDue = "-1" }},
		{"zero", func(b *arrear) { b.ResidentDue = "0"; b.AgencyDue = "0" }},
		{"oversized", func(b *arrear) { b.AgencyDue = "2499" }},
		{"missing authority", func(b *arrear) { b.Authority = "" }},
	} {
		t.Run(test.name, func(t *testing.T) {
			if _, err = tx.Exec("savepoint test_case"); err != nil {
				t.Fatal(err)
			}
			defer tx.Exec("rollback to test_case")
			bad := valid
			bad.Due = "2025-03-01"
			test.edit(&bad)
			a := action{Request: uuid.NewString(), Building: "Trial", Address: "1 Trial", City: "Austin", State: "TX", Zip: "78701", Roll: []importRow{{Unit: "A", Resident: "Sample", Rent: "2500", Start: "2025-01-01", FirstDue: day, Monthly: true, Arrears: []arrear{valid, bad}}}}
			if err = a.importRoll(tx, host); err == nil {
				t.Fatal("invalid balance accepted")
			}
			var count int
			if err = tx.QueryRow("select count(*) from payments where host_id=$1 and payment_date<'2025-04-01'", host).Scan(&count); err != nil || count != 1 {
				t.Fatal("expected only the first valid row before rollback", count, err)
			}
		})
	}
}
