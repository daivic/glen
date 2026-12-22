BEGIN;
CREATE TABLE financial_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 host_id uuid NOT NULL REFERENCES users,
 reviewer uuid NOT NULL REFERENCES users,
 building varchar(90) NOT NULL,
 units uuid[] NOT NULL CHECK(cardinality(units)>0),
 through_month date NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL DEFAULT now()+interval '30 days',
 revoked timestamptz,
 CHECK(host_id<>reviewer)
);
CREATE INDEX reviews_owner ON financial_reviews(host_id,expires);
CREATE INDEX reviews_reader ON financial_reviews(reviewer,expires);
COMMIT;
