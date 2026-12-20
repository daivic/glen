BEGIN;
CREATE TABLE browser_sessions (
 digest bytea PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 issued timestamptz NOT NULL DEFAULT clock_timestamp(), expires timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
CREATE INDEX ON browser_sessions(expires);
CREATE TABLE files (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users,
 property_id uuid REFERENCES properties, name varchar(255) NOT NULL, category text NOT NULL,
 content bytea NOT NULL, extracted text NOT NULL, created timestamptz DEFAULT now()
);
CREATE INDEX ON files(owner_id,created);
CREATE INDEX ON messages(receiver_id,is_read);
COMMIT;
