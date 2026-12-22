package portal

import (
	"database/sql"
	"os"
	"testing"

	"github.com/google/uuid"
)

func TestListingAgeTransitions(t *testing.T) {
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

	var host, other, propOff, propLive string
	if err = tx.QueryRow("insert into users(email,password_hash) values($1,'!test') returning user_id", uuid.NewString()+"@test.invalid").Scan(&host); err != nil {
		t.Fatal(err)
	}
	if err = tx.QueryRow("insert into users(email,password_hash) values($1,'!test') returning user_id", uuid.NewString()+"@test.invalid").Scan(&other); err != nil {
		t.Fatal(err)
	}

	// INSERT off-market -> listed_since IS NULL
	if err = tx.QueryRow(
		`insert into properties(host_id,title,address_line1,city,state,zip_code,property_type,rent_amount,is_available)
		 values($1,'Unit Off','1 Oak','Austin','TX','78701','APARTMENT',1500,false) returning property_id`,
		host,
	).Scan(&propOff); err != nil {
		t.Fatal(err)
	}
	var listedSince sql.NullTime
	if err = tx.QueryRow("select listed_since from properties where property_id=$1", propOff).Scan(&listedSince); err != nil || listedSince.Valid {
		t.Fatalf("expected NULL listed_since for off-market insert, got %v err=%v", listedSince, err)
	}

	// INSERT available -> listed_since = current_date
	if err = tx.QueryRow(
		`insert into properties(host_id,title,address_line1,city,state,zip_code,property_type,rent_amount,is_available)
		 values($1,'Unit Live','2 Oak','Austin','TX','78701','APARTMENT',1600,true) returning property_id`,
		host,
	).Scan(&propLive); err != nil {
		t.Fatal(err)
	}
	var days sql.NullInt64
	if err = tx.QueryRow("select current_date-listed_since from properties where property_id=$1", propLive).Scan(&days); err != nil || !days.Valid || days.Int64 != 0 {
		t.Fatalf("expected listed_days=0 on live insert, got %v err=%v", days, err)
	}

	// Backdate listed_since, then UPDATE while staying available -> preserves listed_since
	if _, err = tx.Exec("update properties set listed_since=current_date-5 where property_id=$1", propLive); err != nil {
		t.Fatal(err)
	}
	if _, err = tx.Exec("update properties set rent_amount=1650,is_available=true where property_id=$1", propLive); err != nil {
		t.Fatal(err)
	}
	if err = tx.QueryRow("select current_date-listed_since from properties where property_id=$1", propLive).Scan(&days); err != nil || !days.Valid || days.Int64 != 5 {
		t.Fatalf("expected listed_days=5 preserved across live->live update, got %v err=%v", days, err)
	}

	// Owner sees listed_days; non-owner sees NULL via properties query
	var ownerDays, guestDays sql.NullInt64
	if err = tx.QueryRow("select listed_days from ("+queries["properties"]+") q where property_id=$2", host, propLive).Scan(&ownerDays); err != nil || !ownerDays.Valid || ownerDays.Int64 != 5 {
		t.Fatalf("expected owner listed_days=5, got %v err=%v", ownerDays, err)
	}
	if err = tx.QueryRow("select listed_days from ("+queries["properties"]+") q where property_id=$2", other, propLive).Scan(&guestDays); err != nil || guestDays.Valid {
		t.Fatalf("expected non-owner listed_days=NULL, got %v err=%v", guestDays, err)
	}

	// Unlist -> listed_since IS NULL; relist -> listed_since resets to current_date (0 days)
	if _, err = tx.Exec("update properties set is_available=false where property_id=$1", propLive); err != nil {
		t.Fatal(err)
	}
	if err = tx.QueryRow("select listed_since from properties where property_id=$1", propLive).Scan(&listedSince); err != nil || listedSince.Valid {
		t.Fatalf("expected NULL listed_since after unlisting, got %v err=%v", listedSince, err)
	}
	if _, err = tx.Exec("update properties set is_available=true where property_id=$1", propLive); err != nil {
		t.Fatal(err)
	}
	if err = tx.QueryRow("select current_date-listed_since from properties where property_id=$1", propLive).Scan(&days); err != nil || !days.Valid || days.Int64 != 0 {
		t.Fatalf("expected listed_days=0 after relisting, got %v err=%v", days, err)
	}

	// External listing_channels transitions: Draft -> Live -> re-check Live (preserves) -> Paused -> Live
	if _, err = tx.Exec("insert into listing_channels(property_id,channel,status,url,snapshot) values($1,'Zillow','Draft','','{}')", propLive); err != nil {
		t.Fatal(err)
	}
	var tracked sql.NullTime
	if err = tx.QueryRow("select tracked_live_since from listing_channels where property_id=$1 and channel='Zillow'", propLive).Scan(&tracked); err != nil || tracked.Valid {
		t.Fatalf("expected NULL tracked_live_since for Draft, got %v err=%v", tracked, err)
	}
	if _, err = tx.Exec("update listing_channels set status='Live' where property_id=$1 and channel='Zillow'", propLive); err != nil {
		t.Fatal(err)
	}
	if _, err = tx.Exec("update listing_channels set tracked_live_since=current_date-4 where property_id=$1 and channel='Zillow'", propLive); err != nil {
		t.Fatal(err)
	}
	// Re-confirming Live status does not reset tracked_live_since
	if _, err = tx.Exec("update listing_channels set status='Live',checked=current_date where property_id=$1 and channel='Zillow'", propLive); err != nil {
		t.Fatal(err)
	}
	var trackedDays sql.NullInt64
	if err = tx.QueryRow("select tracked_days from ("+queries["channels"]+") c where property_id=$2 and channel='Zillow'", host, propLive).Scan(&trackedDays); err != nil || !trackedDays.Valid || trackedDays.Int64 != 4 {
		t.Fatalf("expected tracked_days=4 preserved across Live re-check, got %v err=%v", trackedDays, err)
	}
	// Paused clears tracked_live_since; returning to Live resets to 0
	if _, err = tx.Exec("update listing_channels set status='Paused' where property_id=$1 and channel='Zillow'", propLive); err != nil {
		t.Fatal(err)
	}
	if err = tx.QueryRow("select tracked_live_since from listing_channels where property_id=$1 and channel='Zillow'", propLive).Scan(&tracked); err != nil || tracked.Valid {
		t.Fatalf("expected NULL tracked_live_since when Paused, got %v err=%v", tracked, err)
	}
	if _, err = tx.Exec("update listing_channels set status='Live' where property_id=$1 and channel='Zillow'", propLive); err != nil {
		t.Fatal(err)
	}
	if err = tx.QueryRow("select tracked_days from ("+queries["channels"]+") c where property_id=$2 and channel='Zillow'", host, propLive).Scan(&trackedDays); err != nil || !trackedDays.Valid || trackedDays.Int64 != 0 {
		t.Fatalf("expected tracked_days=0 when returning to Live, got %v err=%v", trackedDays, err)
	}
}
