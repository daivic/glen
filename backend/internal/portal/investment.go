package portal

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

var usd = regexp.MustCompile(`^[0-9]{1,12}([.][0-9]{1,2})?$`)

func (a action) invest(tx *sql.Tx) error {
	if a.Financing == "" {
		return nil
	}
	if a.Financing == "clear" {
		_, err := tx.Exec("delete from investments where property_id=$1", a.ID)
		return err
	}
	if !usd.MatchString(a.Price) {
		return validation("Enter a purchase price in dollars and cents.")
	}
	if a.Financing == "fixed" {
		if _, e := time.Parse("2006-01-02", a.FirstDue); e != nil || !usd.MatchString(a.Principal) {
			return validation("Enter a valid first payment date and original loan amount.")
		}
	}
	if a.Financing != "fixed" {
		a.Principal, a.Rate, a.Months, a.FirstDue = "", "", "", ""
	}
	var ok bool
	if err := tx.QueryRow(`select $2::date between date '1000-01-01' and current_date and not exists(select from valuations where property_id=$1 and valued<$2::date)`, a.ID, a.Purchased).Scan(&ok); err != nil || !ok {
		return validation("Check the purchase date. It must precede or match all recorded valuations and cannot be in the future.")
	}
	_, e := tx.Exec(`insert into investments(property_id,price,purchased,financing,principal,rate,months,first_due)
 values($1,$2,$3,$4,nullif($5,'')::numeric,nullif($6,'')::numeric,nullif($7,'')::int,nullif($8,'')::date)
 on conflict(property_id) do update set price=excluded.price,purchased=excluded.purchased,financing=excluded.financing,principal=excluded.principal,rate=excluded.rate,months=excluded.months,first_due=excluded.first_due`, a.ID, a.Price, a.Purchased, a.Financing, a.Principal, a.Rate, a.Months, a.FirstDue)
	if e != nil {
		return validation("Check purchase price, loan details and first payment date.")
	}
	if a.Valuation != "" || a.Valued != "" {
		return a.value(tx, a.ID)
	}
	return nil
}
func (a action) value(tx *sql.Tx, id string) error {
	if !usd.MatchString(a.Valuation) {
		return validation("Enter the market value in dollars and cents.")
	}
	err := change(tx, `insert into valuations(property_id,valued,amount)
 select property_id,$2::date,$3 from investments where property_id=$1 and $2::date between purchased and current_date
 on conflict(property_id,valued) do update set amount=excluded.amount`, id, a.Valued, a.Valuation)
	if err != nil {
		return validation("Enter a positive value and a date from purchase through today.")
	}
	return nil
}

type sale struct {
	Address, Date, Source string
	Price                 float64
}

var locationText = regexp.MustCompile(`^[A-Z0-9 .,#/'&-]{1,120}$`)

func quoted(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }
func (s server) sales(w http.ResponseWriter, r *http.Request) {
	var a action
	if r.Method != "POST" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048)).Decode(&a) != nil {
		http.Error(w, "Invalid search", 400)
		return
	}
	clean := func(s string) string { return strings.ToUpper(strings.Join(strings.Fields(s), " ")) }
	address, city, state, zip := clean(a.Address), clean(a.City), clean(a.State), clean(a.Zip)
	if !locationText.MatchString(address) || !locationText.MatchString(city) || !locationText.MatchString(state) || !regexp.MustCompile(`^[0-9]{5}$`).MatchString(zip) {
		http.Error(w, "Enter the street, city, state and five-digit ZIP first.", 422)
		return
	}
	var endpoint, source, where, order string
	key := os.Getenv("RENTCAST_API_KEY")
	switch {
	case state == "CT" || state == "CONNECTICUT":
		endpoint = "https://data.ct.gov/resource/5mzw-sjtu.json"
		source = "Connecticut OPM · Recorded date"
		where = "upper(town)=" + quoted(city) + " AND upper(address)=" + quoted(address)
		order = "daterecorded DESC"
	case (state == "NY" || state == "NEW YORK") && regexp.MustCompile(`^(10[0-4]|11[1-4]|116|1100[45])`).MatchString(zip):
		endpoint = "https://data.cityofnewyork.us/resource/usep-8jbt.json"
		source = "NYC Finance · Rolling sales"
		where = "upper(address)=" + quoted(address) + " AND zip_code=" + quoted(zip)
		order = "sale_date DESC"
	case key != "":
		endpoint = "https://api.rentcast.io/v1/properties?" + url.Values{"address": {fmt.Sprintf("%s, %s, %s %s", address, city, state, zip)}}.Encode()
		source = "RentCast · Last sale"
	default:
		http.Error(w, "No connected sale records for this area. Enter the purchase details below.", 422)
		return
	}
	if where != "" {
		endpoint += "?" + url.Values{"$where": {where}, "$order": {order}, "$limit": {"20"}}.Encode()
	}
	req, _ := http.NewRequestWithContext(r.Context(), "GET", endpoint, nil)
	if where == "" {
		req.Header.Set("X-Api-Key", key)
	}
	client := http.Client{Timeout: 9 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		http.Error(w, "Records unavailable. Try again or enter manually.", 502)
		return
	}
	defer res.Body.Close()
	var rows []struct {
		Address, Town, SaleAmount, DateRecorded, FormattedAddress, LastSaleDate string
		LastSalePrice                                                           float64
		Price                                                                   string `json:"sale_price"`
		Date                                                                    string `json:"sale_date"`
		Unit                                                                    string `json:"apartment_number"`
	}
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&rows) != nil {
		http.Error(w, "No records returned. Check the address or enter manually.", 502)
		return
	}
	results := []sale{}
	for _, v := range rows {
		name, d, p := strings.TrimSpace(v.Address+" "+v.Unit), v.Date, v.Price
		if v.DateRecorded != "" {
			name += " · " + v.Town
			d, p = v.DateRecorded, v.SaleAmount
		}
		price, _ := strconv.ParseFloat(p, 64)
		if where == "" {
			name, d, price = v.FormattedAddress, v.LastSaleDate, v.LastSalePrice
		}
		if len(d) >= 10 && price > 0 && name != "" {
			results = append(results, sale{name, d[:10], source, price})
		}
	}
	sort.Slice(results, func(i, j int) bool { return results[i].Date > results[j].Date })
	reply(w, results)
}
