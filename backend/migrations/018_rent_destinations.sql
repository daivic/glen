BEGIN;
ALTER TABLE complexes ADD UNIQUE (id,host_id);
CREATE TABLE rent_destinations (
 complex_id uuid PRIMARY KEY,
 host_id uuid NOT NULL,
 stripe_test_account text NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (complex_id,host_id) REFERENCES complexes(id,host_id) ON DELETE CASCADE
);
COMMIT;
