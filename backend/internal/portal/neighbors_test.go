package portal

import (
	"database/sql"
	"encoding/json"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestNeighbors(t *testing.T) {
	dsn := os.Getenv("GLEN_TEST_DSN")
	if dsn == "" {
		t.Skip("requires a test database")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := db.Exec(q, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`create temp table complexes(id uuid primary key,host_id uuid,building text);
 create temp table users(user_id uuid primary key);
 create temp table leases(property_id uuid,host_id uuid,guest_id uuid,start_date date,end_date date);
 create temp table unit_groups(property_id uuid,host_id uuid,building text)`)
	migration, err := os.ReadFile("../../migrations/020_neighbors.sql")
	if err != nil {
		t.Fatal(err)
	}
	exec(strings.ReplaceAll(string(migration), "CREATE TABLE", "CREATE TEMP TABLE"))
	a, b, owner, other, room, second := uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString()
	exec(`insert into users values($1),($2),($3),($4)`, a, b, owner, other)
	exec(`insert into complexes values($1,$2,'Maple'),($3,$2,'Hazel')`, room, owner, second)
	for _, user := range []string{a, b, other, owner} {
		name := "Maple"
		if user == other {
			name = "Hazel"
		}
		exec(`with g as (insert into unit_groups values(gen_random_uuid(),$1,$2) returning *) insert into leases select property_id,host_id,$3,current_date-1,current_date from g`, owner, name, user)
	}
	call := func(user, roomID, action, body, post string, status int) string {
		t.Helper()
		method := "GET"
		if action != "" {
			method = "POST"
		}
		payload, _ := json.Marshal(neighborRequest{roomID, action, body, post})
		w := httptest.NewRecorder()
		server{db: db}.neighbors(w, httptest.NewRequest(method, "/api/neighbors?room="+roomID, strings.NewReader(string(payload))), user)
		out := w.Body.String()
		if w.Code != status {
			t.Fatalf("%s: %d, want %d: %s", action, w.Code, status, out)
		}
		for _, private := range []string{a, b, owner, other, "author", "reporter", "property_id"} {
			if strings.Contains(out, private) {
				t.Fatal("exposed private attribution")
			}
		}
		return out
	}
	rooms := call(a, "", "", "", "", 200)
	if !strings.Contains(rooms, room) || strings.Contains(rooms, second) || rooms != call(a, "", "", "", "", 200) {
		t.Fatal(rooms)
	}
	for _, u := range []string{other, owner} {
		call(u, room, "", "", "", 403)
		call(u, room, "post", "hello", "", 403)
	}
	call(a, room, "post", "  ", "", 400)
	call(a, room, "post", strings.Repeat("界", 601), "", 400)
	call(a, room, "post", "Hi neighbors", "", 200)
	var feed struct {
		Posts []struct {
			ID, Alias, Body string
			Mine            bool
		}
	}
	if err := json.Unmarshal([]byte(call(b, room, "", "", "", 200)), &feed); err != nil || len(feed.Posts) != 1 {
		t.Fatal(err)
	}
	p := feed.Posts[0]
	if p.Mine || p.Body != "Hi neighbors" || p.Alias == "" || !strings.Contains(rooms, p.Alias) {
		t.Fatal(p)
	}
	call(b, room, "remove", "", p.ID, 404)
	call(other, second, "report", "", p.ID, 404)
	call(b, room, "report", "", p.ID, 200)
	if !strings.Contains(call(b, room, "", "", "", 200), `"reported":true`) {
		t.Fatal("report not visible")
	}
	if strings.Contains(call(a, room, "", "", "", 200), `"reported":true`) {
		t.Fatal("report leaked")
	}
	call(a, room, "remove", "", p.ID, 200)
	if strings.Contains(call(b, room, "", "", "", 200), "Hi neighbors") {
		t.Fatal("removal failed")
	}
	for i := 0; i < 9; i++ {
		call(a, room, "post", "hello", "", 200)
	}
	call(a, room, "post", "hello", "", 429)
	exec(`update leases set end_date=current_date-1 where guest_id=$1`, a)
	call(a, room, "", "", "", 403)
	call(a, room, "post", "hello", "", 403)
}
