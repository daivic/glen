BEGIN;
CREATE TABLE rent_ach (
 session_id text PRIMARY KEY,
 payment_id uuid NOT NULL REFERENCES payments,
 destination text NOT NULL,
 cents bigint NOT NULL CHECK(cents>0),
 state text NOT NULL CHECK(state IN ('open','processing','paid','failed','expired','returned')),
 intent text UNIQUE,
 receipt uuid UNIQUE REFERENCES cash_book,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX rent_ach_active ON rent_ach(payment_id) WHERE state IN ('open','processing');
COMMIT;
