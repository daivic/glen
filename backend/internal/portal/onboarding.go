package portal

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
)

func (s server) performance(w http.ResponseWriter, r *http.Request, u string) {
	m, e := time.Parse("2006-01", r.URL.Query().Get("month"))
	if e != nil || m.Year() < 1900 || m.After(time.Now()) {
		http.Error(w, "Choose a reporting month through today.", 422)
		return
	}
	scope := r.URL.Query().Get("complex")
	if scope != "" {
		if _, err := uuid.Parse(scope); err != nil {
			http.Error(w, "Invalid complex", 422)
			return
		}
	}
	var result json.RawMessage
	if e = s.db.QueryRowContext(r.Context(), "select rental_performance($1,$2::date,nullif($3,'')::uuid)", u, m.Format("2006-01-02"), scope).Scan(&result); e != nil {
		http.Error(w, "Rent history unavailable", 503)
		return
	}
	reply(w, result)
}

var usAddress = regexp.MustCompile(`(?i)\b([0-9]{1,7}(?:[-–][0-9]+)?[ \t]+[a-z0-9 .#'/-]{2,85}),[ \t\r\n]*([a-z .'-]{2,48}),?[ \t]+([a-z]{2}),?[ \t]+([0-9]{5})\b`)

func draft(text string) map[string]string {
	out := map[string]string{}
	if a := usAddress.FindStringSubmatch(text); a != nil {
		out["address"] = strings.TrimSpace(a[1])
		out["city"] = strings.TrimSpace(a[2])
		out["state"] = strings.ToUpper(a[3])
		out["zip"] = a[4]
	}
	for field, pattern := range map[string]string{
		"title":  `(?:property name|building name|complex name)\s*[:|]\s*([^\r\n|]{2,80})`,
		"units":  `(?:number of units|total units|unit count|units)\s*[:|]?\s*([0-9]{1,4})\b`,
		"rent":   `(?:monthly rent|rent per unit|average rent|asking rent)\s*[:|]?\s*\$?([0-9,]+(?:\.[0-9]{1,2})?)`,
		"asking": `(?:listing price|offering price|asking price|list price)\s*[:|]?\s*\$?([0-9,]+)`,
		"noi":    `(?:net operating income|noi)\s*[:|]?\s*\$?([0-9,]+)`,
		"beds":   `(?:bedrooms|beds)\s*[:|]?\s*([0-9]{1,2})\b`,
		"baths":  `(?:bathrooms|baths)\s*[:|]?\s*([0-9]{1,2}(?:\.5)?)\b`,
		"area":   `(?:unit size|unit sq ft|unit area)\s*[:|]?\s*([0-9,]+)`,
	} {
		if m := regexp.MustCompile("(?i)" + pattern).FindStringSubmatch(text); m != nil {
			v := strings.TrimSpace(m[1])
			if field != "title" {
				v = strings.ReplaceAll(v, ",", "")
			}
			out[field] = v
		}
	}
	if out["units"] == "" {
		if m := regexp.MustCompile(`(?i)\b(\d{1,4})[ -]unit(?:s| apartment)\b`).FindStringSubmatch(text); m != nil {
			out["units"] = m[1]
		}
	}
	return out
}

func addressSearch(r *http.Request, address string) []map[string]string {
	q := url.Values{"address": {address}, "benchmark": {"Public_AR_Current"}, "format": {"json"}}
	req, _ := http.NewRequestWithContext(r.Context(), "GET", "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?"+q.Encode(), nil)
	client := http.Client{Timeout: 6 * time.Second}
	res, e := client.Do(req)
	if e == nil {
		defer res.Body.Close()
		var response struct {
			Result struct {
				AddressMatches []struct{ MatchedAddress string }
			}
		}
		if res.StatusCode == 200 && json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&response) == nil {
			var results []map[string]string
			for _, v := range response.Result.AddressMatches {
				d := draft(v.MatchedAddress)
				if d["address"] != "" {
					d["source"] = "U.S. Census address match"
					results = append(results, d)
				}
				if len(results) == 5 {
					break
				}
			}
			if len(results) > 0 {
				return results
			}
		}
	}
	d := draft(address)
	if d["address"] != "" {
		d["source"] = "Entered address · unverified"
		return []map[string]string{d}
	}
	return nil
}

type rollGroup struct {
	Building, CSV string
	Rows          int
	Fields        map[string]string
}

var totalLine = regexp.MustCompile(`(?i)^(?:grand total|totals?|subtotal|\d+ units?)(?:\s|:|$)`)

func splitRoll(text string) ([]rollGroup, int, error) {
	reader := csv.NewReader(strings.NewReader(strings.TrimPrefix(text, "\ufeff")))
	reader.FieldsPerRecord = -1
	rows, e := reader.ReadAll()
	if e != nil || len(rows) > 10000 {
		return nil, 0, validation("Check CSV quoting and keep the file under 10,000 lines.")
	}
	var header []string
	unit, building := -1, -1
	current := ""
	skipped := 0
	var names []string
	groups := map[string][][]string{}
	for _, row := range rows {
		key := func(i int) string {
			if i < 0 || i >= len(row) {
				return ""
			}
			return strings.TrimSpace(row[i])
		}
		if header == nil {
			for i := range row {
				switch strings.ToLower(key(i)) {
				case "unit", "unit #", "unit name", "unit number":
					unit = i
				}
			}
			if unit < 0 {
				skipped++
				continue
			}
			header = row
			for i := range row {
				switch strings.ToLower(key(i)) {
				case "property", "property name", "building", "property address":
					if building < 0 {
						building = i
					}
				}
			}
			continue
		}
		first := ""
		n := 0
		for i := range row {
			if key(i) != "" {
				if n == 0 {
					first = key(i)
				}
				n++
			}
		}
		if n == 0 || strings.EqualFold(key(unit), strings.TrimSpace(header[unit])) || totalLine.MatchString(first) {
			skipped++
			continue
		}
		if n == 1 && building < 0 && (strings.Contains(first, " - ") || strings.HasPrefix(strings.ToLower(first), "property:") || usAddress.MatchString(first)) {
			current = strings.TrimSpace(strings.TrimPrefix(first, "Property:"))
			skipped++
			continue
		}
		// An AppFolio vacancy may have an empty contract rent and only a market rate.
		if len(row) == len(header) {
			idx := func(names ...string) int {
				for i, h := range header {
					for _, name := range names {
						if strings.EqualFold(strings.TrimSpace(h), name) {
							return i
						}
					}
				}
				return -1
			}
			status := strings.ToLower(key(idx("Status", "Unit Status", "Occupancy")))
			if status == "vacant" || status == "vacant-unrented" || strings.EqualFold(key(idx("Tenant", "Resident")), "vacant") {
				ri, mi := idx("Rent", "Monthly Rent", "Contract Rent"), idx("Market Rent")
				if ri >= 0 && mi >= 0 && (key(ri) == "" || key(ri) == "0" || key(ri) == "0.00" || key(ri) == "$0.00") {
					row[ri] = key(mi)
				}
			}
		}
		name := current
		if building >= 0 {
			name = key(building)
			if name == "" {
				return nil, skipped, validation("Fill the property column for each unit before importing.")
			}
		}
		if len(name) > 300 || len(groups) > 300 {
			return nil, skipped, validation("Split large portfolios into smaller CSV files.")
		}
		if _, ok := groups[name]; !ok {
			names = append(names, name)
		}
		groups[name] = append(groups[name], row)
	}
	var out []rollGroup
	for _, name := range names {
		var buf bytes.Buffer
		writer := csv.NewWriter(&buf)
		writer.Write(header)
		writer.WriteAll(groups[name])
		fields := draft(name)
		label := strings.TrimSpace(strings.SplitN(name, " - ", 2)[0])
		out = append(out, rollGroup{label, buf.String(), len(groups[name]), fields})
	}
	if len(out) == 0 {
		return nil, skipped, validation("Export an AppFolio Rent Roll CSV with a Unit column.")
	}
	return out, skipped, nil
}

func (s server) onboarding(w http.ResponseWriter, r *http.Request) {
	var a action
	if r.Method != "POST" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<20)).Decode(&a) != nil {
		http.Error(w, "Check the input or file size.", 400)
		return
	}
	if a.Kind == "suggest" {
		reply(w, addressSuggest(r.Context(), a.Address))
		return
	}
	if a.Kind == "address" {
		if len(a.Address) < 5 || len(a.Address) > 220 {
			http.Error(w, "Enter a street, city and state.", 422)
			return
		}
		results := addressSearch(r, a.Address)
		if len(results) == 0 {
			http.Error(w, "No match. Include street, city, state and ZIP separated by commas.", 422)
			return
		}
		reply(w, results)
		return
	}
	b, e := file(a.Document)
	if e != nil {
		http.Error(w, e.Error(), 422)
		return
	}
	if a.Kind == "appfolio" {
		if len(b) > 2000000 {
			http.Error(w, "Choose a CSV under 2 MB.", 422)
			return
		}
		groups, skipped, e := splitRoll(string(b))
		if e != nil {
			http.Error(w, e.Error(), 422)
			return
		}
		reply(w, map[string]any{"groups": groups, "skipped": skipped})
		return
	}
	text, e := extract(r.Context(), b)
	if e != nil {
		http.Error(w, "Could not read this document. Use a text PDF, image or plain text.", 422)
		return
	}
	fields := draft(text)
	if len(fields) == 0 {
		http.Error(w, "No labeled property fields found. Try a listing sheet or a searchable PDF.", 422)
		return
	}
	fields["source"] = "Document · verify extracted fields"
	reply(w, []map[string]string{fields})
}
