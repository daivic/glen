BEGIN;
ALTER TABLE users ADD COLUMN recovery_hash bytea, ADD COLUMN credentials_changed timestamptz;
CREATE TABLE invitations (
 property_id uuid PRIMARY KEY REFERENCES properties ON DELETE CASCADE,
 token uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 expires timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
ALTER TABLE properties ADD CHECK(bedrooms>=0 AND bathrooms>=0 AND square_footage>0 AND rent_amount<100000000) NOT VALID;
ALTER TABLE leases ADD CHECK(rent_amount<100000000 AND security_deposit>=0 AND security_deposit<100000000 AND isfinite(start_date) AND isfinite(end_date)) NOT VALID;
ALTER TABLE expenses ADD CHECK(amount<100000000 AND isfinite(incurred));
COMMIT;
