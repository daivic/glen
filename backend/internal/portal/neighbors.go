package portal

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
)

// Aliases are not access grants. Recheck membership from the lease on every call.
const residentRooms = `select distinct c.id,c.building from leases l
 join unit_groups g using(property_id,host_id)
 join complexes c using(host_id,building)
 where l.guest_id=$1 and c.host_id<>$1 and current_date between l.start_date and l.end_date`

type neighborRequest struct{ Room, Action, Body, Post string }

func (s server) neighbors(w http.ResponseWriter, r *http.Request, user string) {
	ctx := r.Context()
	input := neighborRequest{Room: r.URL.Query().Get("room")}
	switch r.Method {
	case http.MethodGet:
	case http.MethodPost:
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192))
		dec.DisallowUnknownFields()
		if dec.Decode(&input) != nil || input.Room == "" {
			http.Error(w, "Invalid request", 400)
			return
		}
	default:
		http.Error(w, "Method not allowed", 405)
		return
	}
	fail := func() { http.Error(w, "Neighbors is unavailable. Try again later.", 503) }
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		fail()
		return
	}
	defer tx.Rollback()
	finish := func(data any) {
		if tx.Commit() != nil {
			fail()
			return
		}
		reply(w, data)
	}
	if input.Room == "" {
		// Allocate an independent random display name in each building, never derived from a user ID.
		_, err = tx.ExecContext(ctx, `insert into neighbor_aliases(room,resident) select id,$1 from (`+residentRooms+`) eligible on conflict(room,resident) do nothing`, user)
		if err != nil {
			fail()
			return
		}
		var rooms json.RawMessage
		err = tx.QueryRowContext(ctx, `select coalesce(json_agg(t order by building),'[]') from (select c.id,c.building,a.alias from (`+residentRooms+`) c join neighbor_aliases a on a.room=c.id and a.resident=$1) t`, user).Scan(&rooms)
		if err != nil {
			fail()
			return
		}
		finish(map[string]any{"rooms": rooms})
		return
	}
	if _, err = uuid.Parse(input.Room); err != nil {
		http.Error(w, "Invalid building", 400)
		return
	}
	var allowed bool
	err = tx.QueryRowContext(ctx, `select exists(select from (`+residentRooms+`) eligible where id=$2)`, user, input.Room).Scan(&allowed)
	if err != nil {
		fail()
		return
	}
	if !allowed {
		http.Error(w, "This room requires a current lease in the building.", 403)
		return
	}
	if r.Method == http.MethodGet {
		var posts json.RawMessage
		err = tx.QueryRowContext(ctx, `select coalesce(json_agg(t order by sent,id),'[]') from (
   select p.id,a.alias,p.body,p.author=$1 as mine,p.sent,
     exists(select from neighbor_reports where post=p.id and reporter=$1) as reported
   from neighbor_posts p join neighbor_aliases a on a.room=p.room and a.resident=p.author
   where p.room=$2 and p.body is not null order by p.sent desc,p.id desc limit 80) t`, user, input.Room).Scan(&posts)
		if err != nil {
			fail()
			return
		}
		finish(map[string]any{"posts": posts})
		return
	}
	switch input.Action {
	case "post":
		body := strings.TrimSpace(input.Body)
		if body == "" || strings.ContainsRune(body, 0) || utf8.RuneCountInString(body) > 600 {
			http.Error(w, "Write a message of 1–600 characters.", 400)
			return
		}
		// Serialize sends by this resident, including when two tabs post at once.
		if _, err = tx.ExecContext(ctx, `insert into neighbor_aliases(room,resident) values($2,$1) on conflict(room,resident) do nothing`, user, input.Room); err != nil {
			fail()
			return
		}
		if _, err = tx.ExecContext(ctx, `select from neighbor_aliases where resident=$1 and room=$2 for update`, user, input.Room); err != nil {
			fail()
			return
		}
		var limited bool
		err = tx.QueryRowContext(ctx, `select count(*)>=10 from neighbor_posts where author=$1 and room=$2 and sent>now()-interval '1 minute'`, user, input.Room).Scan(&limited)
		if err != nil {
			fail()
			return
		}
		if limited {
			http.Error(w, "Too many messages. Try again in a minute.", 429)
			return
		}
		_, err = tx.ExecContext(ctx, `insert into neighbor_posts(room,author,body) values($2,$1,$3)`, user, input.Room, body)
	case "remove", "report":
		if _, err = uuid.Parse(input.Post); err != nil {
			http.Error(w, "Invalid message", 400)
			return
		}
		var id string
		if input.Action == "remove" {
			err = tx.QueryRowContext(ctx, `update neighbor_posts set body=null where room=$2 and id=$3 and author=$1 and body is not null returning id`, user, input.Room, input.Post).Scan(&id)
		} else {
			err = tx.QueryRowContext(ctx, `insert into neighbor_reports(post,reporter) select id,$1 from neighbor_posts where room=$2 and id=$3 and author<>$1 and body is not null on conflict do nothing returning post`, user, input.Room, input.Post).Scan(&id)
		}
		if errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "Message unavailable or already reported.", 404)
			return
		}
	default:
		http.Error(w, "Invalid action", 400)
		return
	}
	if err != nil {
		fail()
		return
	}
	finish(map[string]bool{"ok": true})
}
