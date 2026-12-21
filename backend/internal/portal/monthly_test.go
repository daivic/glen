package portal

import (
	"database/sql"
	"os"
	"testing"

	"github.com/google/uuid"
)

func TestMonthlySchedule(t *testing.T) {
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
	var dates, day, host, lease string
	err = tx.QueryRow("select string_agg(d::text,',' order by d),current_date::text from rent_dates('2024-01-31','2024-04-30') d").Scan(&dates, &day)
	if err != nil || dates != "2024-01-31,2024-02-29,2024-03-31,2024-04-30" {
		t.Fatal(dates, err)
	}
	if err = tx.QueryRow("insert into users(email,password_hash) values($1,'!test') returning user_id", uuid.NewString()+"@test.invalid").Scan(&host); err != nil {
		t.Fatal(err)
	}
	a := action{Request: uuid.NewString(), Building: "Trial", Address: "1 Trial", City: "Austin", State: "TX", Zip: "78701", Roll: []importRow{{Unit: "A", Resident: "Sample", Rent: "2500", Start: day, FirstDue: day, Monthly: true, Assistance: "1450", Authority: "Housing"}}}
	if err = a.importRoll(tx, host); err != nil {
		t.Fatal(err)
	}
	if err = tx.QueryRow("select lease_id from leases where host_id=$1", host).Scan(&lease); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if _, err = tx.Exec("select extend_monthly($1,(current_date+interval '1 month')::date)", lease); err != nil {
			t.Fatal(err)
		}
		var n int
		if err = tx.QueryRow("select count(*) from payments where lease_id=$1 and assistance=1450 and authority='Housing'", lease).Scan(&n); err != nil || n != 26 {
			t.Fatal(n, err)
		}
	}
}
