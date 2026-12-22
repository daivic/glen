package portal

import (
	"database/sql"
	"strconv"
	"strings"

	"github.com/lib/pq"
)

func (a action) createComplex(tx *sql.Tx, u string) (string, error) {
	b := strings.Join(strings.Fields(a.Building), " ")
	street := strings.TrimSpace(a.Address)
	if b == "" || len(b) > 90 || street == "" || len(street) > 210 || strings.TrimSpace(a.City) == "" || strings.TrimSpace(a.State) == "" || strings.TrimSpace(a.Zip) == "" {
		return "", validation("Enter a complex name and complete street address.")
	}
	if a.Count > 0 && a.Count <= 300 && a.Units == nil {
		for i := 1; i <= a.Count; i++ {
			a.Units = append(a.Units, strconv.Itoa(i))
		}
	}
	if a.Count != 0 && a.Count != len(a.Units) {
		return "", validation("Provide one label per unit.")
	}
	if len(a.Units) < 1 || len(a.Units) > 300 {
		return "", validation("Enter 1 to 300 units.")
	}
	seen := map[string]bool{}
	for i, v := range a.Units {
		v = strings.TrimSpace(v)
		key := strings.ToLower(v)
		if v == "" || len(v) > 32 || seen[key] {
			return "", validation("Give every unit a unique label of up to 32 characters.")
		}
		seen[key] = true
		a.Units[i] = v
	}
	if a.Rent == "" {
		a.Rent = "0"
	}
	if !cashAmount.MatchString(a.Rent) {
		return "", validation("Check the starting monthly rent.")
	}
	if _, err := tx.Exec("select pg_advisory_xact_lock(hashtextextended($1,0))", u); err != nil {
		return "", err
	}
	var id string
	err := tx.QueryRow(`insert into complexes(host_id,building,address,city,state,zip)
 select $1::uuid,$2::text,$3::text,$4,$5,$6::text where not exists
 (select from complexes c join unit_groups g using(host_id,building)
 where c.host_id=$1 and (lower(c.building)=lower($2) or (lower(c.address)=lower($3) and c.zip=$6)))
 on conflict(host_id,building) do update set address=excluded.address,city=excluded.city,state=excluded.state,zip=excluded.zip
 returning id`, u, b, street, strings.TrimSpace(a.City), strings.TrimSpace(a.State), strings.TrimSpace(a.Zip)).Scan(&id)
	if err == sql.ErrNoRows {
		return "", validation("This complex already exists. Open it in Properties to add a unit.")
	}
	if err != nil {
		return "", err
	}
	err = change(tx, `with made as (
 insert into properties(host_id,property_type,title,address_line1,city,state,zip_code,rent_amount,is_available,amenities,description)
 select host_id,'APARTMENT',building||' · '||label,address||', Unit '||label,city,state,zip,$3::numeric,false,'[]',''
 from complexes cross join unnest($2::text[]) as label where id=$1
 returning property_id,host_id,title)
 insert into unit_groups(property_id,host_id,building,unit)
 select property_id,host_id,$4::text,substring(title from char_length($4::text)+4) from made`, id, pq.Array(a.Units), a.Rent, b)
	return id, err
}
