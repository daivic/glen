BEGIN;
-- The existing booking predicates require a finite, non-null end date.
-- Only the open end marker denotes an open term. Generate a bounded schedule.
CREATE UNIQUE INDEX rent_once_per_day ON payments(lease_id,payment_date) WHERE payment_type='Rent';
CREATE TABLE monthly_terms (
 lease_id uuid PRIMARY KEY REFERENCES leases, anchor date NOT NULL,
 assistance numeric(10,2) NOT NULL CHECK(assistance>=0),
 authority varchar(140) NOT NULL,
 scheduled_until date,
 prior_end date,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE lease_endings (
 lease_id uuid PRIMARY KEY REFERENCES leases, original_end date NOT NULL,
 final_day date NOT NULL, reason varchar(240) NOT NULL,created timestamptz NOT NULL DEFAULT now()
);
-- Always compute from the anchor, so Jan 31 -> Feb 28 -> Mar 31.
CREATE FUNCTION rent_dates(first_due date,last_due date)
RETURNS SETOF date LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT due::date FROM (
 SELECT first_due::timestamp + n*interval '1 month' AS due
 FROM generate_series(0,(extract(year from last_due)::int-extract(year from first_due)::int)*12
 +extract(month from last_due)::int-extract(month from first_due)::int) n
 ) d WHERE due<=last_due
$$;
CREATE FUNCTION extend_monthly(target uuid, as_of date) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
 l leases%ROWTYPE;
 t monthly_terms%ROWTYPE;
 horizon date;
BEGIN
 SELECT * INTO l FROM leases WHERE lease_id=target FOR UPDATE;
 SELECT * INTO t FROM monthly_terms WHERE lease_id=target FOR UPDATE;
 IF NOT FOUND OR l.end_date<as_of THEN RETURN; END IF;
 horizon:=least(l.end_date,(date_trunc('month',greatest(as_of,t.anchor))+interval '25 months - 1 day')::date);
 IF t.scheduled_until>=horizon THEN RETURN; END IF;
 INSERT INTO payments(lease_id,guest_id,host_id,amount,payment_date,payment_type,assistance,authority)
 SELECT l.lease_id,l.guest_id,l.host_id,l.rent_amount,d,'Rent',t.assistance,t.authority
 FROM rent_dates(t.anchor,horizon) d WHERE t.scheduled_until IS NULL OR d>t.scheduled_until
 ON CONFLICT(lease_id,payment_date) WHERE payment_type='Rent' DO NOTHING;
 UPDATE monthly_terms SET scheduled_until=horizon WHERE lease_id=target;
END $$;
CREATE VIEW lease_terms AS
 SELECT l.*,t.anchor AS monthly_from,t.prior_end,t.scheduled_until,e.final_day
 FROM managed_leases l LEFT JOIN monthly_terms t USING(lease_id) LEFT JOIN lease_endings e USING(lease_id);
COMMIT;
