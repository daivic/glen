BEGIN;
-- Rent paid before conversion has already been accounted for in the old books.
ALTER TABLE payments ADD COLUMN prepaid numeric(10,2) NOT NULL DEFAULT 0,
 ADD CHECK(prepaid>=0 AND prepaid+resident_paid+assistance<=amount
 AND (prepaid=0 OR (payment_type='Rent' AND payment_status<>'CANCELLED')));
CREATE OR REPLACE FUNCTION book_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous numeric:=0;
BEGIN
 IF TG_OP='UPDATE' THEN previous:=OLD.resident_paid; NEW.revision:=OLD.revision+1; END IF;
 IF NEW.paid_on IS NOT NULL THEN NEW.resident_paid:=NEW.amount-NEW.assistance-NEW.prepaid; END IF;
 IF NEW.resident_paid>previous THEN
 INSERT INTO cash_book(host_id,property_id,payment_id,posted,kind,amount,memo)
 SELECT NEW.host_id,property_id,NEW.payment_id,coalesce(NEW.paid_on,current_date),NEW.payment_type,NEW.resident_paid-previous,coalesce(NEW.payment_method,'Payment') FROM leases WHERE lease_id=NEW.lease_id;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE VIEW payment_balances AS
 SELECT p.payment_id,p.lease_id,p.guest_id,p.host_id,p.amount,p.payment_date,p.payment_method,
 p.transaction_id,p.payment_status,p.payment_type,p.created_at,p.updated_at,p.paid_on,p.assistance,
 p.authority,p.resident_paid,p.revision,l.property_id,p.amount-p.assistance-p.resident_paid-p.prepaid AS resident_due,
 coalesce((SELECT sum(c.amount) FROM assistance_checks c WHERE c.payment_id=p.payment_id AND c.returned IS NULL AND c.cleared IS NOT NULL),0) AS agency_paid,
 coalesce((SELECT sum(c.amount) FROM assistance_checks c WHERE c.payment_id=p.payment_id AND c.returned IS NULL AND c.cleared IS NULL),0) AS pending_check,
 coalesce((SELECT json_agg(json_build_object('id',b.id,'posted',b.posted,'kind',b.kind,'amount',b.amount,'method',case when b.check_id is null then b.memo else 'Housing assistance' end,'reversed',exists(SELECT FROM cash_book r WHERE r.reversal_of=b.id)) order by b.posted,b.created) FROM cash_book b WHERE b.payment_id=p.payment_id),'[]') AS receipts,p.prepaid
 FROM payments p JOIN leases l USING(lease_id);
COMMIT;
