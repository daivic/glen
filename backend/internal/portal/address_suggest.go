package portal

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
	"unicode"
)

const (
	defaultDemoPhotonURL   = "https://photon.komoot.io/api/"
	maxSuggestResults      = 5
	maxSuggestInputLen     = 220
	maxPhotonResponseBytes = 256 << 10
	photonRequestTimeout   = 2500 * time.Millisecond
	photonQueryLimit       = "10"
)

type addressSuggestion struct {
	Address string `json:"address"`
	City    string `json:"city"`
	State   string `json:"state"`
	Zip     string `json:"zip"`
	Source  string `json:"source"`
}

type suggestLimiter struct {
	mu     sync.Mutex
	tokens float64
	last   time.Time
	rate   float64
	burst  float64
	now    func() time.Time
}

func newSuggestLimiter(rate, burst float64, now func() time.Time) *suggestLimiter {
	if now == nil {
		now = time.Now
	}
	return &suggestLimiter{rate: rate, burst: burst, now: now}
}

func (l *suggestLimiter) allow() bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	t := l.now()
	if l.last.IsZero() {
		l.tokens = l.burst
		l.last = t
	} else if elapsed := t.Sub(l.last).Seconds(); elapsed > 0 {
		l.tokens += elapsed * l.rate
		if l.tokens > l.burst {
			l.tokens = l.burst
		}
		l.last = t
	}
	if l.tokens < 1 {
		return false
	}
	l.tokens -= 1
	return true
}

var (
	publicDemoPhotonLimiter = newSuggestLimiter(0.5, 2, nil)
	configuredPhotonLimiter = newSuggestLimiter(5.0, 8, nil)
	defaultPhotonHTTPClient = newPhotonHTTPClient(photonRequestTimeout)
)

func newPhotonHTTPClient(timeout time.Duration) *http.Client {
	return &http.Client{
		Timeout: timeout,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) == 0 || len(via) >= 2 {
				return http.ErrUseLastResponse
			}
			orig := via[0].URL
			if !strings.EqualFold(req.URL.Host, orig.Host) || req.URL.Scheme != orig.Scheme {
				return http.ErrUseLastResponse
			}
			return nil
		},
	}
}

// photonEndpoint returns the configured Photon API endpoint URL and whether it
// targets the shared public demo service. The shared public photon.komoot.io
// host is guarded to non-private demo mode only (GLEN_DEMO=1 && !Private());
// when unconfigured or blocked, it returns "".
func photonEndpoint() (string, bool) {
	demoPublicAllowed := os.Getenv("GLEN_DEMO") == "1" && !Private()
	if raw := strings.TrimSpace(os.Getenv("GLEN_PHOTON_URL")); raw != "" {
		u, err := url.Parse(raw)
		if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
			return "", false
		}
		isPublic := strings.EqualFold(u.Hostname(), "photon.komoot.io")
		if isPublic && !demoPublicAllowed {
			return "", false
		}
		return u.String(), isPublic
	}
	if demoPublicAllowed {
		return defaultDemoPhotonURL, true
	}
	return "", false
}

func addressSuggest(ctx context.Context, raw string) []addressSuggestion {
	endpoint, isPublic := photonEndpoint()
	if endpoint == "" {
		return []addressSuggestion{}
	}
	limiter := configuredPhotonLimiter
	if isPublic {
		limiter = publicDemoPhotonLimiter
	}
	return addressSuggestWith(ctx, raw, endpoint, defaultPhotonHTTPClient, limiter, photonRequestTimeout)
}

func addressSuggestWith(ctx context.Context, raw, endpoint string, client *http.Client, limiter *suggestLimiter, timeout time.Duration) []addressSuggestion {
	empty := []addressSuggestion{}
	if endpoint == "" || len(raw) > maxSuggestInputLen {
		return empty
	}
	cleaned := cleanSuggestInput(raw)
	if len([]rune(cleaned)) < 3 || !containsLetter(cleaned) {
		return empty
	}
	if ctx.Err() != nil {
		return empty
	}
	if limiter != nil && !limiter.allow() {
		return empty
	}
	query := normalizeSpelledOrdinals(cleaned)
	u, err := url.Parse(endpoint)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return empty
	}
	params := url.Values{
		"q":           {query},
		"countrycode": {"us"},
		"limit":       {photonQueryLimit},
	}
	u.RawQuery = params.Encode()

	reqCtx := ctx
	var cancel context.CancelFunc
	if timeout > 0 {
		reqCtx, cancel = context.WithTimeout(ctx, timeout)
		defer cancel()
	}
	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, u.String(), nil)
	if err != nil {
		return empty
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "glen-address-suggest/1.0")

	if client == nil {
		client = defaultPhotonHTTPClient
	}
	res, err := client.Do(req)
	if err != nil {
		return empty
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return empty
	}

	var payload photonResponse
	if err := json.NewDecoder(io.LimitReader(res.Body, maxPhotonResponseBytes)).Decode(&payload); err != nil {
		return empty
	}
	return filterPhotonSuggestions(query, payload.Features)
}

type photonResponse struct {
	Features []photonFeature `json:"features"`
}

type photonFeature struct {
	Properties photonProperties `json:"properties"`
}

type photonProperties struct {
	CountryCode string `json:"countrycode"`
	State       string `json:"state"`
	City        string `json:"city"`
	Town        string `json:"town"`
	Village     string `json:"village"`
	Locality    string `json:"locality"`
	District    string `json:"district"`
	Postcode    string `json:"postcode"`
	Street      string `json:"street"`
	HouseNumber string `json:"housenumber"`
}

type parsedQuery struct {
	houseNum      string
	streetNumbers []string
	zip           string
}

func parseSuggestQuery(query string) parsedQuery {
	tokens := splitQueryTokens(query)
	var pq parsedQuery
	if len(tokens) == 0 {
		return pq
	}
	start := 0
	if len(tokens) >= 2 && isHouseNumberToken(tokens[0]) {
		pq.houseNum = strings.ToLower(tokens[0])
		start = 1
	}
	end := len(tokens)
	if end > start {
		if z := normalizeUSZip(tokens[end-1]); z != "" && end-1 > 0 {
			pq.zip = z
			end--
		}
	}
	seen := map[string]bool{}
	for _, tok := range tokens[start:end] {
		if num := extractStreetNumber(tok); num != "" && !seen[num] {
			seen[num] = true
			pq.streetNumbers = append(pq.streetNumbers, num)
		}
	}
	return pq
}

func filterPhotonSuggestions(query string, features []photonFeature) []addressSuggestion {
	pq := parseSuggestQuery(query)
	out := make([]addressSuggestion, 0, maxSuggestResults)
	seen := make(map[string]int, len(features))

	for _, f := range features {
		p := f.Properties
		if cc := strings.TrimSpace(p.CountryCode); cc != "" && !strings.EqualFold(cc, "US") {
			continue
		}
		street := collapseSpaces(p.Street)
		if street == "" {
			continue
		}
		house := collapseSpaces(p.HouseNumber)
		if pq.houseNum != "" {
			if house == "" || !houseNumbersMatch(pq.houseNum, house) {
				continue
			}
		}
		if len(pq.streetNumbers) > 0 && !streetContainsAllNumbers(street, pq.streetNumbers) {
			continue
		}
		city := firstNonEmpty(p.City, p.Town, p.Village, p.Locality, p.District)
		if city == "" {
			continue
		}
		state := normalizeUSState(p.State)
		if state == "" {
			continue
		}
		zip := normalizeUSZip(p.Postcode)
		if pq.zip != "" && zip != "" && zip != pq.zip {
			continue
		}
		addr := street
		if house != "" {
			addr = house + " " + street
		}
		cand := addressSuggestion{
			Address: addr,
			City:    city,
			State:   state,
			Zip:     zip,
			Source:  "OpenStreetMap",
		}
		key := suggestionDedupeKey(cand)
		if idx, exists := seen[key]; exists {
			if out[idx].Zip == "" && cand.Zip != "" {
				out[idx].Zip = cand.Zip
			}
			continue
		}
		seen[key] = len(out)
		out = append(out, cand)
	}
	if len(out) > maxSuggestResults {
		out = out[:maxSuggestResults]
	}
	return out
}

func cleanSuggestInput(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	lastSpace := true
	for _, r := range s {
		if r < 0x20 || r == 0x7f {
			if !lastSpace {
				b.WriteByte(' ')
				lastSpace = true
			}
			continue
		}
		if unicode.IsSpace(r) {
			if !lastSpace {
				b.WriteByte(' ')
				lastSpace = true
			}
			continue
		}
		b.WriteRune(r)
		lastSpace = false
	}
	return strings.TrimSpace(b.String())
}

func containsLetter(s string) bool {
	for _, r := range s {
		if unicode.IsLetter(r) {
			return true
		}
	}
	return false
}

func collapseSpaces(s string) string {
	return strings.Join(strings.Fields(s), " ")
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if c := collapseSpaces(v); c != "" {
			return c
		}
	}
	return ""
}

var singleOrdinals = map[string]string{
	"first":       "1st",
	"second":      "2nd",
	"third":       "3rd",
	"fourth":      "4th",
	"fifth":       "5th",
	"sixth":       "6th",
	"seventh":     "7th",
	"eighth":      "8th",
	"ninth":       "9th",
	"tenth":       "10th",
	"eleventh":    "11th",
	"twelfth":     "12th",
	"thirteenth":  "13th",
	"fourteenth":  "14th",
	"fifteenth":   "15th",
	"sixteenth":   "16th",
	"seventeenth": "17th",
	"eighteenth":  "18th",
	"nineteenth":  "19th",
	"twentieth":   "20th",
	"thirtieth":   "30th",
	"fortieth":    "40th",
	"fiftieth":    "50th",
	"sixtieth":    "60th",
	"seventieth":  "70th",
	"eightieth":   "80th",
	"ninetieth":   "90th",
}

var tensWords = map[string]string{
	"twenty":  "2",
	"thirty":  "3",
	"forty":   "4",
	"fifty":   "5",
	"sixty":   "6",
	"seventy": "7",
	"eighty":  "8",
	"ninety":  "9",
}

var unitOrdinals = map[string]string{
	"first":   "1st",
	"second":  "2nd",
	"third":   "3rd",
	"fourth":  "4th",
	"fifth":   "5th",
	"sixth":   "6th",
	"seventh": "7th",
	"eighth":  "8th",
	"ninth":   "9th",
}

func trimTokenPunct(tok string) (lead, core, trail string) {
	i := 0
	for i < len(tok) && (tok[i] == ',' || tok[i] == '.' || tok[i] == '(' || tok[i] == '#') {
		i++
	}
	j := len(tok)
	for j > i && (tok[j-1] == ',' || tok[j-1] == '.' || tok[j-1] == ')') {
		j--
	}
	return tok[:i], tok[i:j], tok[j:]
}

// normalizeSpelledOrdinals replaces English ordinal street words such as
// "tenth" -> "10th" and "twenty-first"/"twenty first" -> "21st".
func normalizeSpelledOrdinals(s string) string {
	fields := strings.Fields(s)
	if len(fields) == 0 {
		return ""
	}
	out := make([]string, 0, len(fields))
	for i := 0; i < len(fields); i++ {
		lead, core, trail := trimTokenPunct(fields[i])
		low := strings.ToLower(core)
		if tens, ok := tensWords[low]; ok && trail == "" && i+1 < len(fields) {
			nextLead, nextCore, nextTrail := trimTokenPunct(fields[i+1])
			if nextLead == "" {
				if unit, ok2 := unitOrdinals[strings.ToLower(nextCore)]; ok2 {
					out = append(out, lead+tens+unit+nextTrail)
					i++
					continue
				}
			}
		}
		if a, b, ok := strings.Cut(low, "-"); ok {
			if tens, ok1 := tensWords[a]; ok1 {
				if unit, ok2 := unitOrdinals[b]; ok2 {
					out = append(out, lead+tens+unit+trail)
					continue
				}
			}
		}
		if ord, ok := singleOrdinals[low]; ok {
			out = append(out, lead+ord+trail)
			continue
		}
		out = append(out, fields[i])
	}
	return strings.Join(out, " ")
}

func splitQueryTokens(s string) []string {
	var out []string
	for _, f := range strings.Fields(s) {
		_, core, _ := trimTokenPunct(f)
		if core != "" {
			out = append(out, core)
		}
	}
	return out
}

func isOrdinalToken(tok string) bool {
	low := strings.ToLower(tok)
	for _, suf := range []string{"st", "nd", "rd", "th"} {
		if strings.HasSuffix(low, suf) && len(low) > len(suf) {
			digits := low[:len(low)-len(suf)]
			if allDigits(digits) {
				return true
			}
		}
	}
	return false
}

func isHouseNumberToken(tok string) bool {
	if tok == "" || isOrdinalToken(tok) {
		return false
	}
	low := strings.ToLower(tok)
	digits, suffix := splitHouseNumber(low)
	if digits == "" || len(digits) > 7 {
		return false
	}
	// Accept pure digits, hyphenated digits (12-34), or single trailing letter (70a).
	if suffix == "" {
		return true
	}
	if len(suffix) == 1 && suffix[0] >= 'a' && suffix[0] <= 'z' {
		return true
	}
	if strings.HasPrefix(suffix, "-") && len(suffix) > 1 && allDigits(suffix[1:]) {
		return true
	}
	return false
}

func splitHouseNumber(s string) (digits, rest string) {
	s = strings.ToLower(strings.TrimSpace(s))
	i := 0
	for i < len(s) && s[i] >= '0' && s[i] <= '9' {
		i++
	}
	return s[:i], s[i:]
}

func houseNumbersMatch(queryHouse, featureHouse string) bool {
	qNorm := strings.ToLower(strings.TrimSpace(queryHouse))
	fNorm := strings.ToLower(strings.TrimSpace(featureHouse))
	if qNorm == fNorm {
		return true
	}
	qDigits, qRest := splitHouseNumber(qNorm)
	fDigits, fRest := splitHouseNumber(fNorm)
	if qDigits == "" || qDigits != fDigits {
		return false
	}
	if qRest == "" {
		// Allow single-letter unit suffix on feature (e.g. "70A" for "70"), reject numeric mismatch.
		return len(fRest) == 1 && fRest[0] >= 'a' && fRest[0] <= 'z'
	}
	return qRest == fRest
}

func extractStreetNumber(tok string) string {
	low := strings.ToLower(tok)
	for _, suf := range []string{"st", "nd", "rd", "th"} {
		if strings.HasSuffix(low, suf) && len(low) > len(suf) {
			d := low[:len(low)-len(suf)]
			if allDigits(d) {
				return strings.TrimLeft(d, "0")
			}
		}
	}
	if allDigits(low) && len(low) <= 4 {
		return strings.TrimLeft(low, "0")
	}
	return ""
}

func streetContainsAllNumbers(street string, want []string) bool {
	norm := normalizeSpelledOrdinals(street)
	have := map[string]bool{}
	for _, tok := range splitQueryTokens(norm) {
		if num := extractStreetNumber(tok); num != "" {
			have[num] = true
		}
	}
	for _, w := range want {
		if !have[w] {
			return false
		}
	}
	return true
}

func allDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func normalizeUSZip(raw string) string {
	s := strings.TrimSpace(raw)
	if len(s) >= 5 && allDigits(s[:5]) {
		if len(s) == 5 || (len(s) == 10 && s[5] == '-' && allDigits(s[6:])) {
			return s[:5]
		}
	}
	return ""
}

var usStateCodes = map[string]string{
	"al": "AL", "alabama": "AL",
	"ak": "AK", "alaska": "AK",
	"az": "AZ", "arizona": "AZ",
	"ar": "AR", "arkansas": "AR",
	"ca": "CA", "california": "CA",
	"co": "CO", "colorado": "CO",
	"ct": "CT", "connecticut": "CT",
	"de": "DE", "delaware": "DE",
	"dc": "DC", "district of columbia": "DC", "washington, d.c.": "DC", "washington dc": "DC",
	"fl": "FL", "florida": "FL",
	"ga": "GA", "georgia": "GA",
	"hi": "HI", "hawaii": "HI",
	"id": "ID", "idaho": "ID",
	"il": "IL", "illinois": "IL",
	"in": "IN", "indiana": "IN",
	"ia": "IA", "iowa": "IA",
	"ks": "KS", "kansas": "KS",
	"ky": "KY", "kentucky": "KY",
	"la": "LA", "louisiana": "LA",
	"me": "ME", "maine": "ME",
	"md": "MD", "maryland": "MD",
	"ma": "MA", "massachusetts": "MA",
	"mi": "MI", "michigan": "MI",
	"mn": "MN", "minnesota": "MN",
	"ms": "MS", "mississippi": "MS",
	"mo": "MO", "missouri": "MO",
	"mt": "MT", "montana": "MT",
	"ne": "NE", "nebraska": "NE",
	"nv": "NV", "nevada": "NV",
	"nh": "NH", "new hampshire": "NH",
	"nj": "NJ", "new jersey": "NJ",
	"nm": "NM", "new mexico": "NM",
	"ny": "NY", "new york": "NY",
	"nc": "NC", "north carolina": "NC",
	"nd": "ND", "north dakota": "ND",
	"oh": "OH", "ohio": "OH",
	"ok": "OK", "oklahoma": "OK",
	"or": "OR", "oregon": "OR",
	"pa": "PA", "pennsylvania": "PA",
	"ri": "RI", "rhode island": "RI",
	"sc": "SC", "south carolina": "SC",
	"sd": "SD", "south dakota": "SD",
	"tn": "TN", "tennessee": "TN",
	"tx": "TX", "texas": "TX",
	"ut": "UT", "utah": "UT",
	"vt": "VT", "vermont": "VT",
	"va": "VA", "virginia": "VA",
	"wa": "WA", "washington": "WA",
	"wv": "WV", "west virginia": "WV",
	"wi": "WI", "wisconsin": "WI",
	"wy": "WY", "wyoming": "WY",
	"pr": "PR", "puerto rico": "PR",
	"vi": "VI", "u.s. virgin islands": "VI", "united states virgin islands": "VI", "virgin islands": "VI",
	"gu": "GU", "guam": "GU",
	"as": "AS", "american samoa": "AS",
	"mp": "MP", "northern mariana islands": "MP",
}

func normalizeUSState(raw string) string {
	key := strings.ToLower(collapseSpaces(raw))
	return usStateCodes[key]
}

var dedupeAbbrev = map[string]string{
	"street":    "st",
	"avenue":    "ave",
	"boulevard": "blvd",
	"drive":     "dr",
	"road":      "rd",
	"lane":      "ln",
	"court":     "ct",
	"place":     "pl",
	"circle":    "cir",
	"terrace":   "ter",
	"parkway":   "pkwy",
	"highway":   "hwy",
	"north":     "n",
	"south":     "s",
	"east":      "e",
	"west":      "w",
	"northeast": "ne",
	"northwest": "nw",
	"southeast": "se",
	"southwest": "sw",
}

func suggestionDedupeKey(s addressSuggestion) string {
	norm := func(v string) string {
		v = normalizeSpelledOrdinals(strings.ToLower(v))
		var b strings.Builder
		for _, r := range v {
			if unicode.IsLetter(r) || unicode.IsDigit(r) {
				b.WriteRune(r)
			} else {
				b.WriteByte(' ')
			}
		}
		fields := strings.Fields(b.String())
		for i, f := range fields {
			if abbr, ok := dedupeAbbrev[f]; ok {
				fields[i] = abbr
			}
		}
		return strings.Join(fields, " ")
	}
	return norm(s.Address) + "|" + norm(s.City) + "|" + s.State
}
