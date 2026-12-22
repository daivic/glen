package portal

import (
	"database/sql"
	"github.com/google/uuid"
	"os"
	"strings"
	"testing"
)

func TestDraft(t *testing.T) {
	d := draft("Property name: Cedar Court\n123 Main St, San Jose, CA 95112\n9-unit apartment\nAverage rent: $2,375.50\nOffering price: $3,500,000\nNOI: $210,000")
	if d["address"] != "123 Main St" || d["units"] != "9" || d["rent"] != "2375.50" || d["noi"] != "210000" || d["asking"] != "3500000" || d["title"] != "Cedar Court" {
		t.Fatal(d)
	}
	if draft("1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500")["zip"] != "20500" {
		t.Fatal("Census match")
	}
}
func TestGroupedRoll(t *testing.T) {
	groups, n, e := splitRoll("Rent Roll\nUnit,Tenant,Rent,Market Rent\nProperty: One\n101,Vacant,,1850\nTotals,,,1850\nProperty: Two\n102,Sample,1700,1850\n")
	if e != nil || len(groups) != 2 || n != 4 || !strings.Contains(groups[0].CSV, "Vacant,1850,1850") || !strings.Contains(groups[1].CSV, "Sample,1700,1850") {
		t.Fatal(groups, n, e)
	}
}
func TestRentHistory(t *testing.T) {
	dsn := os.Getenv("GLEN_TEST_DSN")
	if dsn == "" {
		t.Skip("set GLEN_TEST_DSN to a migrated test database")
	}
	db, e := sql.Open("postgres", dsn)
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	tx, e := db.Begin()
	if e != nil {
		t.Fatal(e)
	}
	defer tx.Rollback()
	owner, guest, unit, lease := uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(q, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec("insert into users(user_id,email,password_hash) values($1,$2,'!test'),($3,$4,'!test')", owner, owner+"@example.org", guest, guest+"@example.org")
	exec("insert into properties(property_id,host_id,property_type,address_line1,city,state,zip_code,rent_amount,created_at) values($1,$2,'APARTMENT','1 Test','San Jose','CA','95112',2900,'2024-02-01')", unit, owner)
	exec("insert into leases(lease_id,property_id,host_id,guest_id,start_date,end_date,rent_amount,security_deposit) values($1,$2,$3,$4,'2024-02-01','2024-02-15',2900,0)", lease, unit, owner, guest)
	exec("insert into payments(lease_id,host_id,guest_id,payment_type,payment_date,amount,resident_paid,assistance,authority,prepaid) values($1,$2,$3,'Rent','2024-02-01',1500,600,500,'Housing',100)", lease, owner, guest)
	var days, vacant, potential, resident, agency, loss, paid float64
	e = tx.QueryRow(`select (t->>'unit_days')::int,(t->>'vacant_days')::int,(t->>'potential')::numeric,(t->>'resident_due')::numeric,(t->>'agency_due')::numeric,(t->>'vacancy_loss')::numeric,(t->>'collected')::numeric from (select rental_performance($1,'2024-02-01')->'t12' t) a`, owner).Scan(&days, &vacant, &potential, &resident, &agency, &loss, &paid)
	if e != nil || days != 29 || vacant != 14 || potential != 2900 || resident != 300 || agency != 500 || loss != 1400 || paid != 600 {
		t.Fatal(days, vacant, potential, resident, agency, loss, paid, e)
	}

	a := action{Building: "Court", Address: "2 Test", City: "San Jose", State: "CA", Zip: "95112", Count: 3, Rent: "1000"}
	id, err := a.createComplex(tx, owner)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = a.createComplex(tx, owner); err == nil {
		t.Fatal("duplicate complex")
	}
	exec("update properties set created_at='2024-02-01' where host_id=$1 and property_id<>$2", owner, unit)
	var scoped, total, foreign int
	err = tx.QueryRow(`select (rental_performance($1,'2024-02-01',$2)->'t12'->>'potential')::numeric::int,
 (rental_performance($1,'2024-02-01')->'t12'->>'potential')::numeric::int,
 jsonb_array_length(rental_performance($3,'2024-02-01',$2)->'gaps')`, owner, id, guest).Scan(&scoped, &total, &foreign)
	if err != nil || scoped != 3000 || total != 5900 || foreign != 0 {
		t.Fatal(scoped, total, foreign, err)
	}
}
