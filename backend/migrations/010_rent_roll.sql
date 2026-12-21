BEGIN;
CREATE TABLE rent_imports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),host_id uuid NOT NULL REFERENCES users,
 building varchar(90) NOT NULL, created timestamptz NOT NULL DEFAULT now(),
 request_id uuid NOT NULL, UNIQUE(host_id,request_id)
);
CREATE TABLE imported_units (
 property_id uuid PRIMARY KEY REFERENCES properties, batch uuid NOT NULL REFERENCES rent_imports,
 lease_id uuid UNIQUE REFERENCES leases, offline_id uuid UNIQUE REFERENCES users,
 contact varchar(255), first_due date, connected timestamptz,
 CHECK((offline_id IS NULL)=(lease_id IS NULL))
);
ALTER TABLE cash_book ADD COLUMN opening boolean NOT NULL DEFAULT false;
ALTER TABLE cash_book ADD CHECK(NOT opening OR (kind='Deposit' AND payment_id IS NOT NULL));
CREATE VIEW managed_leases AS
 SELECT a.lease_id,a.property_id,a.guest_id,a.host_id,a.start_date,a.end_date,a.rent_amount,a.security_deposit,a.pdf,
 a.tenant,CASE WHEN i.offline_id=a.guest_id THEN i.contact ELSE a.email END AS email,a.phone_number,
 coalesce(i.offline_id=a.guest_id,false) AS offline,i.first_due
 FROM agreements a LEFT JOIN imported_units i USING(lease_id);
COMMIT;
