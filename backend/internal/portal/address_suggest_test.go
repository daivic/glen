package portal

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestPhotonEndpointSelection(t *testing.T) {
	t.Setenv("GLEN_PHOTON_URL", "")
	t.Setenv("GLEN_DEMO", "0")
	t.Setenv("GLEN_PRIVATE", "0")
	if ep, pub := photonEndpoint(); ep != "" || pub {
		t.Fatalf("expected unconfigured, got %q %v", ep, pub)
	}

	t.Setenv("GLEN_DEMO", "1")
	t.Setenv("GLEN_PRIVATE", "1")
	if ep, pub := photonEndpoint(); ep != "" || pub {
		t.Fatalf("expected disabled in private mode even with GLEN_DEMO=1, got %q %v", ep, pub)
	}

	t.Setenv("GLEN_PRIVATE", "0")
	if ep, pub := photonEndpoint(); ep != defaultDemoPhotonURL || !pub {
		t.Fatalf("expected public demo endpoint, got %q %v", ep, pub)
	}

	t.Setenv("GLEN_DEMO", "0")
	t.Setenv("GLEN_PRIVATE", "1")
	t.Setenv("GLEN_PHOTON_URL", "https://photon.internal.example/api/")
	if ep, pub := photonEndpoint(); ep != "https://photon.internal.example/api/" || pub {
		t.Fatalf("expected configured endpoint in private mode, got %q %v", ep, pub)
	}

	// Shared public photon.komoot.io must be blocked outside non-private demo even if explicitly set.
	t.Setenv("GLEN_PHOTON_URL", "https://photon.komoot.io/api/")
	if ep, pub := photonEndpoint(); ep != "" || pub {
		t.Fatalf("expected komoot endpoint blocked in private mode, got %q %v", ep, pub)
	}
	t.Setenv("GLEN_PRIVATE", "0")
	t.Setenv("GLEN_DEMO", "0")
	if ep, pub := photonEndpoint(); ep != "" || pub {
		t.Fatalf("expected komoot endpoint blocked when GLEN_DEMO=0, got %q %v", ep, pub)
	}
	t.Setenv("GLEN_DEMO", "1")
	if ep, pub := photonEndpoint(); ep != "https://photon.komoot.io/api/" || !pub {
		t.Fatalf("expected komoot endpoint allowed and marked public in non-private demo, got %q %v", ep, pub)
	}

	t.Setenv("GLEN_DEMO", "1")
	t.Setenv("GLEN_PRIVATE", "0")
	for _, bad := range []string{
		"off",
		"ftp://photon.example/api",
		"https://user:pass@photon.example/api",
		"https://photon.example/api?q=injected",
		"https://photon.example/api#frag",
		"https:///nohost",
	} {
		t.Setenv("GLEN_PHOTON_URL", bad)
		if ep, pub := photonEndpoint(); ep != "" || pub {
			t.Fatalf("expected invalid GLEN_PHOTON_URL %q to fail closed, got %q %v", bad, ep, pub)
		}
	}
}

func TestNormalizeSpelledOrdinals(t *testing.T) {
	cases := [][2]string{
		{"70 n tenth st", "70 n 10th st"},
		{"123 twenty-first ave", "123 21st ave"},
		{"123 twenty first ave", "123 21st ave"},
		{"500 Fifth Ave, New York", "500 5th Ave, New York"},
		{"1600 pennsylvania ave washington", "1600 pennsylvania ave washington"},
		{"88 forty-second st.", "88 42nd st."},
	}
	for _, tc := range cases {
		if got := normalizeSpelledOrdinals(tc[0]); got != tc[1] {
			t.Fatalf("normalizeSpelledOrdinals(%q) = %q, want %q", tc[0], got, tc[1])
		}
	}
}

func TestAddressSuggestMockAndFiltering(t *testing.T) {
	var seenQuery, seenCC, seenLimit, seenCookie, seenAuth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seenQuery = r.URL.Query().Get("q")
		seenCC = r.URL.Query().Get("countrycode")
		seenLimit = r.URL.Query().Get("limit")
		seenCookie = r.Header.Get("Cookie")
		seenAuth = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{
			"type": "FeatureCollection",
			"features": [
				{"properties": {"countrycode": "US", "housenumber": "70", "street": "North 10th Street", "city": "San Jose", "state": "California", "postcode": ""}},
				{"properties": {"countrycode": "US", "housenumber": "70", "street": "N 10th St", "city": "San Jose", "state": "CA", "postcode": "95112-1234"}},
				{"properties": {"countrycode": "US", "housenumber": "700", "street": "North 10th Street", "city": "San Jose", "state": "California", "postcode": "95112"}},
				{"properties": {"countrycode": "US", "housenumber": "", "street": "North 10th Street", "city": "San Jose", "state": "California", "postcode": "95112"}},
				{"properties": {"countrycode": "US", "housenumber": "70", "street": "North 11th Street", "city": "San Jose", "state": "California", "postcode": "95112"}},
				{"properties": {"countrycode": "CA", "housenumber": "70", "street": "North 10th Street", "city": "Toronto", "state": "Ontario", "postcode": "M5V"}},
				{"properties": {"countrycode": "US", "housenumber": "70", "street": "North Tenth Street", "city": "Minneapolis", "state": "Minnesota", "postcode": ""}},
				{"properties": {"countrycode": "US", "housenumber": "70", "street": "North 10th Street", "city": "Brooklyn", "state": "New York", "postcode": "11249"}},
				{"properties": {"countrycode": "US", "housenumber": "70", "street": "North 10th Street", "city": "Newark", "state": "New Jersey", "postcode": "07107"}},
				{"properties": {"countrycode": "US", "housenumber": "70", "street": "North 10th Street", "city": "Reading", "state": "Pennsylvania", "postcode": "19601"}},
				{"properties": {"countrycode": "US", "housenumber": "70", "street": "North 10th Street", "city": "Columbia", "state": "Missouri", "postcode": "65201"}}
			]
		}`)
	}))
	defer srv.Close()

	got := addressSuggestWith(context.Background(), "70 n tenth st", srv.URL, srv.Client(), newSuggestLimiter(10, 10, nil), time.Second)
	if seenQuery != "70 n 10th st" || seenCC != "us" || seenLimit != photonQueryLimit {
		t.Fatalf("unexpected photon params: q=%q cc=%q limit=%q", seenQuery, seenCC, seenLimit)
	}
	if seenCookie != "" || seenAuth != "" {
		t.Fatalf("unexpected credentials forwarded: cookie=%q auth=%q", seenCookie, seenAuth)
	}
	if len(got) != 5 {
		t.Fatalf("expected max 5 deduped results, got %d: %+v", len(got), got)
	}
	// First entry should have been upgraded with the 5-digit ZIP from its duplicate.
	if got[0].Address != "70 North 10th Street" || got[0].City != "San Jose" || got[0].State != "CA" || got[0].Zip != "95112" || got[0].Source != "OpenStreetMap" {
		t.Fatalf("unexpected first suggestion: %+v", got[0])
	}
	// Second entry lacks postcode in provider response -> empty zip allowed, not fabricated.
	if got[1].City != "Minneapolis" || got[1].State != "MN" || got[1].Zip != "" || got[1].Source != "OpenStreetMap" {
		t.Fatalf("unexpected second suggestion: %+v", got[1])
	}
}

func TestAddressSuggestInvalidAndBounded(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		switch r.URL.Query().Get("q") {
		case "bad json":
			fmt.Fprint(w, "{not-json")
		case "http error":
			http.Error(w, "upstream down", http.StatusBadGateway)
		case "huge body":
			w.Write([]byte(`{"features":[` + strings.Repeat(`{"properties":{"street":"A","city":"B","state":"CA"}},`, 10000) + `]}`))
		}
	}))
	defer srv.Close()

	// Too short or too long should not hit upstream.
	if res := addressSuggestWith(context.Background(), "70", srv.URL, srv.Client(), nil, time.Second); len(res) != 0 {
		t.Fatalf("expected empty for short input, got %+v", res)
	}
	if res := addressSuggestWith(context.Background(), strings.Repeat("a", maxSuggestInputLen+1), srv.URL, srv.Client(), nil, time.Second); len(res) != 0 {
		t.Fatalf("expected empty for oversized input, got %+v", res)
	}
	if hits.Load() != 0 {
		t.Fatalf("expected 0 upstream hits for bounded input rejection, got %d", hits.Load())
	}

	for _, q := range []string{"bad json", "http error", "huge body"} {
		res := addressSuggestWith(context.Background(), q, srv.URL, srv.Client(), nil, time.Second)
		if res == nil || len(res) != 0 {
			t.Fatalf("query %q: expected non-nil empty slice, got %#v", q, res)
		}
	}
}

func TestAddressSuggestCancellationAndTimeout(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		select {
		case <-r.Context().Done():
		case <-time.After(2 * time.Second):
		}
	}))
	defer srv.Close()

	// Pre-canceled context never hits upstream.
	canceledCtx, cancel := context.WithCancel(context.Background())
	cancel()
	if res := addressSuggestWith(canceledCtx, "1600 pennsylvania ave", srv.URL, srv.Client(), nil, time.Second); len(res) != 0 {
		t.Fatalf("expected empty on canceled context, got %+v", res)
	}
	if hits.Load() != 0 {
		t.Fatalf("expected 0 hits on pre-canceled context, got %d", hits.Load())
	}

	// Short timeout aborts promptly.
	start := time.Now()
	if res := addressSuggestWith(context.Background(), "1600 pennsylvania ave", srv.URL, newPhotonHTTPClient(50*time.Millisecond), nil, 50*time.Millisecond); len(res) != 0 {
		t.Fatalf("expected empty on timeout, got %+v", res)
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("timeout took too long: %v", elapsed)
	}
}

func TestAddressSuggestNoRedirectOffHost(t *testing.T) {
	var offHostHits atomic.Int32
	offHost := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		offHostHits.Add(1)
		fmt.Fprint(w, `{"features":[{"properties":{"countrycode":"US","housenumber":"1600","street":"Pennsylvania Ave NW","city":"Washington","state":"DC","postcode":"20500"}}]}`)
	}))
	defer offHost.Close()

	redirecting := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/same" {
			http.Redirect(w, r, "/target?"+r.URL.RawQuery, http.StatusFound)
			return
		}
		if r.URL.Path == "/target" {
			fmt.Fprint(w, `{"features":[{"properties":{"countrycode":"US","housenumber":"1600","street":"Pennsylvania Ave NW","city":"Washington","state":"District of Columbia","postcode":"20500"}}]}`)
			return
		}
		http.Redirect(w, r, offHost.URL, http.StatusFound)
	}))
	defer redirecting.Close()

	client := newPhotonHTTPClient(time.Second)
	res := addressSuggestWith(context.Background(), "1600 pennsylvania ave", redirecting.URL+"/offhost", client, nil, time.Second)
	if len(res) != 0 || offHostHits.Load() != 0 {
		t.Fatalf("off-host redirect must be blocked: res=%+v hits=%d", res, offHostHits.Load())
	}

	res = addressSuggestWith(context.Background(), "1600 pennsylvania ave", redirecting.URL+"/same", client, nil, time.Second)
	if len(res) != 1 || res[0].State != "DC" || res[0].Zip != "20500" {
		t.Fatalf("same-host redirect should succeed: %+v", res)
	}
}

func TestAddressSuggestThrottling(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		fmt.Fprint(w, `{"features":[{"properties":{"countrycode":"US","housenumber":"1600","street":"Pennsylvania Ave NW","city":"Washington","state":"DC","postcode":"20500"}}]}`)
	}))
	defer srv.Close()

	now := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	limiter := newSuggestLimiter(0.5, 2, func() time.Time { return now })

	if got := addressSuggestWith(context.Background(), "1600 pennsylvania", srv.URL, srv.Client(), limiter, time.Second); len(got) != 1 {
		t.Fatalf("1st request should pass, got %+v", got)
	}
	if got := addressSuggestWith(context.Background(), "1600 pennsylvania", srv.URL, srv.Client(), limiter, time.Second); len(got) != 1 {
		t.Fatalf("2nd request (burst) should pass, got %+v", got)
	}
	if got := addressSuggestWith(context.Background(), "1600 pennsylvania", srv.URL, srv.Client(), limiter, time.Second); len(got) != 0 {
		t.Fatalf("3rd immediate request should be throttled, got %+v", got)
	}
	if hits.Load() != 2 {
		t.Fatalf("expected 2 upstream hits before refill, got %d", hits.Load())
	}

	now = now.Add(2 * time.Second)
	if got := addressSuggestWith(context.Background(), "1600 pennsylvania", srv.URL, srv.Client(), limiter, time.Second); len(got) != 1 {
		t.Fatalf("request after refill should pass, got %+v", got)
	}
	if hits.Load() != 3 {
		t.Fatalf("expected 3 upstream hits after refill, got %d", hits.Load())
	}
}

func TestOnboardingSuggestHandlerAndFallbacks(t *testing.T) {
	// Unauthenticated POST /api/onboarding must be rejected with 401 by Handler.
	t.Setenv("GLEN_PRIVATE", "0")
	h := Handler(nil, http.NotFoundHandler())
	req := httptest.NewRequest(http.MethodPost, "/api/onboarding", strings.NewReader(`{"kind":"suggest","address":"1600 pennsylvania"}`))
	req.Header.Set("Authorization", "Bearer invalid-token")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated /api/onboarding, got %d", rec.Code)
	}

	// Unconfigured suggest returns JSON [] (never null) and ignores client-supplied url.
	t.Setenv("GLEN_PHOTON_URL", "")
	t.Setenv("GLEN_DEMO", "0")
	t.Setenv("GLEN_PRIVATE", "0")
	s := server{}
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/api/onboarding", bytes.NewBufferString(`{"kind":"suggest","address":"1600 pennsylvania","url":"http://127.0.0.1:1/evil"}`))
	s.onboarding(rec, req)
	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != "[]" {
		t.Fatalf("expected 200 [], got %d %q", rec.Code, rec.Body.String())
	}

	// Configured GLEN_PHOTON_URL returns normalized OpenStreetMap suggestions.
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `{"features":[{"properties":{"countrycode":"US","housenumber":"1600","street":"Pennsylvania Avenue Northwest","city":"Washington","state":"District of Columbia","postcode":"20500"}}]}`)
	}))
	defer srv.Close()
	t.Setenv("GLEN_PHOTON_URL", srv.URL)

	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/api/onboarding", bytes.NewBufferString(`{"kind":"suggest","address":"1600 pennsylvania ave washington","url":"http://127.0.0.1:1/ignored"}`))
	s.onboarding(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var got []addressSuggestion
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v (%s)", err, rec.Body.String())
	}
	if len(got) != 1 || got[0].Address != "1600 Pennsylvania Avenue Northwest" || got[0].City != "Washington" || got[0].State != "DC" || got[0].Zip != "20500" || got[0].Source != "OpenStreetMap" {
		t.Fatalf("unexpected response: %+v", got)
	}

	// Existing explicit kind:"address" manual fallback still works when Census fails/cancels.
	canceledCtx, cancel := context.WithCancel(context.Background())
	cancel()
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/api/onboarding", bytes.NewBufferString(`{"kind":"address","address":"123 Main St, San Jose, CA 95112"}`)).WithContext(canceledCtx)
	s.onboarding(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 manual fallback for kind:address, got %d: %s", rec.Code, rec.Body.String())
	}
	var manual []map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &manual); err != nil || len(manual) != 1 || manual[0]["source"] != "Entered address · unverified" || manual[0]["zip"] != "95112" {
		t.Fatalf("unexpected kind:address fallback: %v %+v", err, manual)
	}
}
