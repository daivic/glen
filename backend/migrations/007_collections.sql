BEGIN;
ALTER TABLE payments ADD COLUMN assistance numeric(10,2) NOT NULL DEFAULT 0,
 ADD COLUMN authority varchar(140) NOT NULL DEFAULT '',
 ADD COLUMN resident_paid numeric(10,2) NOT NULL DEFAULT 0,
 ADD COLUMN revision integer NOT NULL DEFAULT 0;
UPDATE payments SET resident_paid=amount WHERE paid_on IS NOT NULL;
ALTER TABLE payments ADD CHECK(assistance>=0 AND resident_paid>=0 AND assistance+resident_paid<=amount AND (assistance=0 OR (payment_type='Rent' AND authority<>'')));
CREATE TABLE assistance_checks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),host_id uuid NOT NULL REFERENCES users,
 payment_id uuid NOT NULL REFERENCES payments, authority varchar(140) NOT NULL,reference varchar(64) NOT NULL,
 amount numeric(10,2) NOT NULL CHECK(amount>0 AND amount<100000000),
 received date NOT NULL, deposited date, cleared date, returned date, reason varchar(240),
 fingerprint text, bank varchar(100), deposit_ref varchar(100),
 CHECK(deposited>=received AND cleared>=deposited AND returned>=coalesce(cleared,deposited,received)),
 CHECK(cleared IS NULL OR deposited IS NOT NULL)
);
CREATE UNIQUE INDEX check_number ON assistance_checks(host_id,lower(authority),lower(reference)) WHERE returned IS NULL;
CREATE UNIQUE INDEX check_file ON assistance_checks(host_id,fingerprint) WHERE returned IS NULL;
CREATE INDEX ON assistance_checks(payment_id);
CREATE TABLE cash_book(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), host_id uuid NOT NULL REFERENCES users,
 property_id uuid NOT NULL REFERENCES properties, payment_id uuid REFERENCES payments,
 check_id uuid REFERENCES assistance_checks, expense_id uuid REFERENCES expenses,
 posted date NOT NULL, kind text NOT NULL CHECK(kind IN ('Rent','Assistance','Deposit','Expense','Other income','Bank fee')),
 amount numeric(12,2) NOT NULL CHECK(amount<>0 AND abs(amount)<10000000000),
 memo varchar(240) NOT NULL, reversal_of uuid UNIQUE REFERENCES cash_book,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON cash_book(host_id,posted);
CREATE INDEX ON cash_book(payment_id);
CREATE TABLE share_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),payment_id uuid REFERENCES payments,actor uuid REFERENCES users,
 authority varchar(140),assistance numeric(10,2),created timestamptz DEFAULT clock_timestamp()
);
CREATE TABLE bank_lines(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), host_id uuid NOT NULL REFERENCES users,
 account varchar(100) NOT NULL, posted date NOT NULL, description varchar(400) NOT NULL,
 amount numeric(12,2) NOT NULL CHECK(amount<>0 AND abs(amount)<10000000000), external_id varchar(200) NOT NULL,
 UNIQUE(host_id,account,external_id)
);
CREATE TABLE bank_matches(
 line_id uuid REFERENCES bank_lines, entry_id uuid UNIQUE REFERENCES cash_book,matched timestamptz DEFAULT now(),
 PRIMARY KEY(line_id,entry_id)
);
CREATE TABLE bank_closes(
 host_id uuid REFERENCES users, account varchar(100),period date,opening numeric(15,2),ending numeric(15,2),created timestamptz DEFAULT now(),
 PRIMARY KEY(host_id,account,period)
);
CREATE TABLE book_audit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), host_id uuid REFERENCES users, action text NOT NULL,
 detail text NOT NULL, created timestamptz DEFAULT clock_timestamp()
);
INSERT INTO cash_book(host_id,property_id,payment_id,posted,kind,amount,memo)
 SELECT p.host_id,l.property_id,p.payment_id,p.paid_on,p.payment_type,p.amount,coalesce(p.payment_method,'Legacy')
 FROM payments p JOIN leases l USING(lease_id) WHERE paid_on IS NOT NULL;
INSERT INTO cash_book(host_id,property_id,expense_id,posted,kind,amount,memo)
 SELECT p.host_id,p.property_id,e.id,e.incurred,'Expense',-e.amount,left(e.title,240)
 FROM expenses e JOIN properties p USING(property_id);
CREATE FUNCTION book_expense() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO cash_book(host_id,property_id,expense_id,posted,kind,amount,memo)
 SELECT host_id,property_id,NEW.id,NEW.incurred,'Expense',-NEW.amount,left(NEW.title,240) FROM properties WHERE property_id=NEW.property_id;
 RETURN NEW;
END $$;
CREATE TRIGGER book_expense AFTER INSERT ON expenses FOR EACH ROW EXECUTE FUNCTION book_expense();
CREATE FUNCTION book_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous numeric:=0;
BEGIN
 IF TG_OP='UPDATE' THEN previous:=OLD.resident_paid; NEW.revision:=OLD.revision+1; END IF;
 IF NEW.paid_on IS NOT NULL THEN NEW.resident_paid:=NEW.amount-NEW.assistance; END IF;
 IF NEW.resident_paid>previous THEN
 INSERT INTO cash_book(host_id,property_id,payment_id,posted,kind,amount,memo)
 SELECT NEW.host_id,property_id,NEW.payment_id,coalesce(NEW.paid_on,current_date),NEW.payment_type,NEW.resident_paid-previous,coalesce(NEW.payment_method,'Payment') FROM leases WHERE lease_id=NEW.lease_id;
 END IF;
 RETURN NEW;
END $$;
-- Payment rows must exist before a receipt is posted.
ALTER TABLE cash_book DROP CONSTRAINT cash_book_payment_id_fkey;
ALTER TABLE cash_book ADD FOREIGN KEY(payment_id) REFERENCES payments DEFERRABLE INITIALLY DEFERRED;
CREATE TRIGGER book_payment BEFORE INSERT OR UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION book_payment();
CREATE VIEW payment_balances AS
 SELECT p.*,l.property_id,p.amount-p.assistance-p.resident_paid AS resident_due,
 coalesce((SELECT sum(c.amount) FROM assistance_checks c WHERE c.payment_id=p.payment_id AND c.returned IS NULL AND c.cleared IS NOT NULL),0) AS agency_paid,
 coalesce((SELECT sum(c.amount) FROM assistance_checks c WHERE c.payment_id=p.payment_id AND c.returned IS NULL AND c.cleared IS NULL),0) AS pending_check,
 coalesce((SELECT json_agg(json_build_object('id',b.id,'posted',b.posted,'kind',b.kind,'amount',b.amount,'method',case when b.check_id is null then b.memo else 'Housing assistance' end,'reversed',exists(SELECT FROM cash_book r WHERE r.reversal_of=b.id)) order by b.posted,b.created) FROM cash_book b WHERE b.payment_id=p.payment_id),'[]') AS receipts
 FROM payments p JOIN leases l USING(lease_id);
COMMIT;
