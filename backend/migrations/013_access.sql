BEGIN;
CREATE TABLE private_installation (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), key_digest bytea NOT NULL
);
CREATE TABLE private_access (
 user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 secret bytea NOT NULL, invitation bytea UNIQUE, expires timestamptz,
 enabled boolean NOT NULL DEFAULT false, last_step bigint NOT NULL DEFAULT -1,
 attempts int NOT NULL DEFAULT 0, window_start timestamptz NOT NULL DEFAULT now(),
 CHECK(NOT enabled OR invitation IS NULL)
);
ALTER TABLE browser_sessions ADD COLUMN verified boolean NOT NULL DEFAULT false;
CREATE TABLE access_log (
 id bigserial PRIMARY KEY,account uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 event text NOT NULL, created timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMIT;
