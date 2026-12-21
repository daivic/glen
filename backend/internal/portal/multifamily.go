package portal

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type comparable struct {
	Label string  `json:"label"`
	Sold  string  `json:"sold"`
	Units int     `json:"units"`
	Miles float64 `json:"miles"`
	Price float64 `json:"price"`
	NOI   float64 `json:"noi"`
	Cap   float64 `json:"cap"`
}

type underwriting struct {
	Loss     float64      `json:"loss"`
	Other    float64      `json:"other"`
	Cost     float64      `json:"cost"`
	Fallback float64      `json:"fallback"`
	Sales    []comparable `json:"sales"`
}

func (a action) saveModel(tx *sql.Tx, u string) error {
	m := a.Model
	if m == nil || m.Sales == nil || m.Loss < 0 || m.Loss > 100 || m.Cost < 0 || m.Other < 0 || m.Fallback < 0 || m.Fallback > 100 || len(m.Sales) > 100 {
		return validation("Check your annual figures and cap rate.")
	}
	for _, c := range m.Sales {
		d, e := time.Parse("2006-01-02", c.Sold)
		if e != nil || d.After(time.Now()) || strings.TrimSpace(c.Label) == "" || len(c.Label) > 160 || c.Units < 1 || c.Miles < 0 || c.Price <= 0 || c.NOI < 0 || c.NOI > c.Price || c.Cap < 0 || c.Cap > 100 || (c.Cap == 0) == (c.NOI == 0) {
			return validation("Enter one reported cap rate or annual NOI for each closed sale.")
		}
	}
	b, e := json.Marshal(m)
	if e != nil {
		return e
	}
	return change(tx, `insert into building_models(host_id,building,model) select $1::uuid,$2::varchar,$3::jsonb where exists(select from unit_groups where host_id=$1 and building=$2)
 on conflict(host_id,building) do update set model=excluded.model,updated=current_date`, u, a.Building, b)
}

func (a action) group(tx *sql.Tx, u string) error {
	if a.Building == "" && a.Unit == "" {
		_, err := tx.Exec("delete from unit_groups where property_id=$1", a.ID)
		return err
	}
	b, n := strings.TrimSpace(a.Building), strings.TrimSpace(a.Unit)
	if b == "" || n == "" {
		return validation("Provide both the complex name and unit number.")
	}
	err := change(tx, `insert into unit_groups(property_id,host_id,building,unit) values($1,$2,coalesce((select building from unit_groups where host_id=$2 and lower(building)=lower($3) limit 1),$3),$4)
 on conflict(property_id) do update set building=excluded.building,unit=excluded.unit`, a.ID, u, b, n)
	if err != nil {
		return validation("Use a unique unit number within this complex.")
	}
	return nil
}

func (a action) marketing(tx *sql.Tx, path string) error {
	if path == "market" {
		if a.Available {
			return change(tx, `update properties set is_available=true where property_id=$1 and not exists(select from leases where property_id=$1 and end_date>=current_date)`, a.Property)
		}
		return change(tx, "update properties set is_available=false where property_id=$1", a.Property)
	}
	name := strings.TrimSpace(a.Channel)
	if name == "" || len(name) > 50 || strings.EqualFold(name, "Glen") {
		return validation("Enter an external platform name.")
	}
	if path == "untrack" {
		return change(tx, "delete from listing_channels where property_id=$1 and channel=$2 and status in ('Removed','Draft')", a.Property, name)
	}
	if a.URL != "" {
		link, e := url.Parse(a.URL)
		if e != nil || link.Scheme != "https" || link.Hostname() == "" || link.User != nil || len(a.URL) > 1024 {
			return validation("Use a valid HTTPS listing URL.")
		}
	}
	return change(tx, `insert into listing_channels(property_id,channel,status,url,snapshot)
 select property_id,$2,$3,$4,`+listingContent+` from rentals r where property_id=$1
 on conflict(property_id,channel) do update set url=excluded.url,status=excluded.status,snapshot=excluded.snapshot,checked=current_date`, a.Property, name, a.Status, a.URL)
}

const listingContent = `jsonb_build_object('name',r.name,'address',r.address_line1,'city',r.city,'state',r.state,'zip',r.zip_code,'rent',r.rent_amount,'beds',r.bedrooms,'baths',r.bathrooms,'area',r.square_footage,'description',r.description,'images',r.images,'amenities',r.amenities)`

// A distribution key only grants read access to external inventory, never portal records.
func (s server) distribution(w http.ResponseWriter, r *http.Request, u string) {
	if r.Method == "DELETE" {
		_, err := s.db.Exec("delete from inventory_keys where host_id=$1", u)
		if err != nil {
			http.Error(w, "Unable to revoke access", 503)
			return
		}
		reply(w, true)
		return
	}
	if r.Method != "POST" {
		http.Error(w, "Invalid method", 405)
		return
	}
	token := rand.Text() + rand.Text()
	digest := sha256.Sum256([]byte(token))
	_, err := s.db.Exec("insert into inventory_keys(host_id,digest) values($1,$2) on conflict(host_id) do update set digest=excluded.digest,created=current_date", u, digest[:])
	if err != nil {
		http.Error(w, "Unable to create key", 503)
		return
	}
	reply(w, map[string]string{"key": token})
}
func (s server) inventory(w http.ResponseWriter, r *http.Request) {
	token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	h := sha256.Sum256([]byte(token))
	var b []byte
	if !ok || r.Method != "GET" || s.db.QueryRowContext(r.Context(), `select coalesce((select json_agg(jsonb_build_object('id',r.property_id,'channel',c.channel,'action',case when c.status='Live' and not r.booked then 'publish' else 'withdraw' end,'listing',case when c.status='Live' and not r.booked then `+listingContent+` end)) from listing_channels c join rentals r using(property_id) where r.host_id=k.host_id and c.status<>'Draft'),'[]') from inventory_keys k where digest=$1`, h[:]).Scan(&b) != nil {
		http.Error(w, "Inventory key required", 401)
		return
	}
	reply(w, json.RawMessage(b))
}
