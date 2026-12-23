BEGIN;
-- Keep membership and post attribution out of the general portal state.
CREATE TABLE neighbor_aliases (
 room uuid REFERENCES complexes(id) ON DELETE CASCADE,
 resident uuid REFERENCES users(user_id) ON DELETE CASCADE,
 alias text NOT NULL DEFAULT ('Neighbor ' || upper(left(gen_random_uuid()::text, 8))),
 PRIMARY KEY (room, resident), UNIQUE(room, alias)
);
CREATE TABLE neighbor_posts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 room uuid NOT NULL, author uuid NOT NULL,
 body text CHECK (length(btrim(body)) BETWEEN 1 AND 600), -- null once removed
 sent timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (room, author) REFERENCES neighbor_aliases ON DELETE CASCADE
);
CREATE INDEX neighbor_feed ON neighbor_posts(room, sent DESC);
CREATE INDEX neighbor_rate ON neighbor_posts(room, author, sent DESC);
CREATE TABLE neighbor_reports (
 post uuid REFERENCES neighbor_posts ON DELETE CASCADE,
 reporter uuid REFERENCES users(user_id) ON DELETE CASCADE,
 created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(post, reporter)
);
COMMIT;
