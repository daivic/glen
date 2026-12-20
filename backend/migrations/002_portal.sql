BEGIN;
ALTER TABLE properties ADD COLUMN title text NOT NULL DEFAULT '';
ALTER TABLE property_images ADD COLUMN photo bytea;
ALTER TABLE leases ADD COLUMN document bytea;
ALTER TABLE payments ADD COLUMN paid_on date;
UPDATE payments SET paid_on=payment_date WHERE payment_status='PAID';
CREATE TABLE repairs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), property_id uuid NOT NULL REFERENCES properties,
 reporter uuid NOT NULL REFERENCES users, title text NOT NULL, notes text NOT NULL,
 priority text NOT NULL CHECK(priority in ('Low','Normal','Urgent')),
 status text NOT NULL DEFAULT 'Open' CHECK(status in ('Open','In progress','Resolved')),
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE expenses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), property_id uuid NOT NULL REFERENCES properties,
 title text NOT NULL, amount numeric(10,2) NOT NULL CHECK(amount>0), incurred date NOT NULL
);
CREATE TABLE notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient uuid NOT NULL REFERENCES users,
 body text NOT NULL, page text NOT NULL, created timestamptz DEFAULT now(), seen boolean DEFAULT false
);
CREATE INDEX ON notices(recipient,created);
CREATE VIEW people AS SELECT user_id,coalesce(nullif(trim(concat_ws(' ',first_name,last_name)),''),'Glen member') AS name FROM users;
CREATE VIEW rentals AS SELECT p.*,u.name AS owner,
 coalesce(nullif(p.title,''),p.address_line1) AS name,
 (SELECT json_agg(json_build_object('id',image_id,'url',case when photo is null then image_url else '/api/image/'||image_id end) ORDER BY order_index,uploaded_at)
 FROM property_images i WHERE i.property_id=p.property_id) AS images,
 EXISTS(SELECT 1 FROM leases l WHERE l.property_id=p.property_id AND current_date BETWEEN start_date AND end_date) AS occupied,
 EXISTS(SELECT 1 FROM leases l WHERE l.property_id=p.property_id AND end_date>=current_date) AS booked
 FROM properties p JOIN people u ON p.host_id=u.user_id;
CREATE VIEW agreements AS SELECT lease_id, property_id,guest_id,host_id,start_date,end_date,rent_amount,security_deposit,
 document is not null AS pdf, name AS tenant,email,phone_number
 FROM leases JOIN users ON guest_id=user_id JOIN people USING(user_id);
COMMIT;
