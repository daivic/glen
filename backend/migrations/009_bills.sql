BEGIN;
CREATE TABLE vendors (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), host_id uuid NOT NULL REFERENCES users,
 name varchar(100) NOT NULL CHECK(length(trim(name))>0), phone varchar(40) NOT NULL DEFAULT '',
 email varchar(180) NOT NULL DEFAULT '', trade varchar(80) NOT NULL DEFAULT '',
 UNIQUE(host_id,id)
);
CREATE UNIQUE INDEX vendor_name ON vendors(host_id,lower(name));
CREATE TABLE bills (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),host_id uuid NOT NULL REFERENCES users,
 vendor_id uuid NOT NULL, FOREIGN KEY(host_id,vendor_id) REFERENCES vendors(host_id,id),
 property_id uuid NOT NULL REFERENCES properties, invoice varchar(64) NOT NULL CHECK(length(trim(invoice))>0),
 title varchar(150) NOT NULL CHECK(length(trim(title))>0), issued date NOT NULL, due date NOT NULL CHECK(due>=issued),
 amount numeric(10,2) NOT NULL CHECK(amount>0), account text NOT NULL REFERENCES gl_accounts CHECK(account LIKE '5%' OR account='6000'),
 file_id uuid REFERENCES files,repair_id uuid REFERENCES repairs,
 created timestamptz NOT NULL DEFAULT now(), approved timestamptz, voided timestamptz,reason varchar(240),
 revision integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX active_invoice ON bills(vendor_id,lower(invoice)) WHERE voided IS NULL;
CREATE UNIQUE INDEX bill_document ON bills(file_id) WHERE voided IS NULL;
CREATE INDEX ON bills(host_id,due);
ALTER TABLE expenses ADD COLUMN bill_id uuid REFERENCES bills, ADD COLUMN receipt varchar(120);
CREATE INDEX ON expenses(bill_id);
CREATE VIEW bill_balances AS
 SELECT b.*,v.name AS vendor,coalesce(e.paid,0) paid,
 CASE WHEN b.voided IS NULL THEN b.amount-coalesce(e.paid,0) ELSE 0 END AS balance,
 CASE WHEN b.voided IS NOT NULL THEN 'Void' WHEN b.approved IS NULL THEN 'Pending'
 WHEN e.paid=b.amount THEN 'Paid' WHEN e.paid>0 THEN 'Partial' ELSE 'Approved' END AS status
 FROM bills b JOIN vendors v ON v.id=b.vendor_id
 LEFT JOIN LATERAL (SELECT sum(amount) paid FROM expenses WHERE bill_id=b.id) e ON true;
COMMIT;
