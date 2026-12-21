BEGIN;
CREATE TABLE gl_accounts (
 code text PRIMARY KEY, name text NOT NULL UNIQUE,
 class text NOT NULL CHECK(class IN ('Asset','Liability','Equity','Income','Expense'))
);
INSERT INTO gl_accounts VALUES
 ('1000','Cash and bank','Asset'),('1200','Prepaid expenses','Asset'),
 ('1500','Land','Asset'),('1510','Buildings','Asset'),('1520','Capital improvements','Asset'),
 ('2000','Accounts payable','Liability'),('2100','Resident deposits held','Liability'),
 ('2300','Mortgage payable','Liability'),('3000','Owner capital','Equity'),
 ('3100','Owner draws','Equity'),('3200','Opening equity','Equity'),
 ('4000','Resident rent','Income'),('4010','Housing assistance','Income'),('4100','Other income','Income'),
 ('5000','Repairs and maintenance','Expense'),('5010','Utilities','Expense'),
 ('5020','Insurance','Expense'),('5030','Property taxes','Expense'),
 ('5040','Management fees','Expense'),('5050','Grounds and cleaning','Expense'),
 ('5060','Bank and processing fees','Expense'),('5090','Other operating expenses','Expense'),
 ('6000','Mortgage interest','Expense');
ALTER TABLE expenses ADD COLUMN account text REFERENCES gl_accounts DEFAULT '5090' NOT NULL CHECK(account LIKE '5%' OR account='6000');
-- Exact seed labels only. Unknown descriptions stay in other operating expenses.
UPDATE expenses SET account=CASE title
 WHEN 'Maintenance' THEN '5000' WHEN 'Water & waste' THEN '5010'
 WHEN 'Insurance' THEN '5020' WHEN 'Property tax' THEN '5030'
 WHEN 'Management' THEN '5040' WHEN 'Grounds' THEN '5050' ELSE '5090' END;
ALTER TABLE cash_book DROP CONSTRAINT cash_book_kind_check,
 ADD CONSTRAINT cash_book_kind_check CHECK(kind IN ('Rent','Assistance','Deposit','Expense','Other income','Bank fee','Deposit refund','Balance movement')),
 ADD COLUMN counterpart text REFERENCES gl_accounts,
 ADD COLUMN request_id uuid,
 ADD UNIQUE(host_id,request_id),
 ADD CHECK((kind='Balance movement')=(counterpart IS NOT NULL));
CREATE TABLE gl_adjustments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),host_id uuid NOT NULL REFERENCES users,
 property_id uuid NOT NULL REFERENCES properties, posted date NOT NULL,
 debit text NOT NULL REFERENCES gl_accounts,credit text NOT NULL REFERENCES gl_accounts,
 amount numeric(12,2) NOT NULL CHECK(amount>0), memo varchar(240) NOT NULL,
 opening boolean NOT NULL, request_id uuid NOT NULL, created timestamptz DEFAULT now(),
 reversal_of uuid UNIQUE REFERENCES gl_adjustments,
 CHECK(debit<>credit),UNIQUE(host_id,request_id)
);
-- One pair per source row guarantees equal debits and credits, including historical receipts.
-- A negative posting swaps the legs. No separate posting job or duplicate snapshot.
CREATE VIEW gl_journal AS
 WITH coded AS (
 SELECT b.*, CASE b.kind
 WHEN 'Rent' THEN '4000' WHEN 'Assistance' THEN '4010'
 WHEN 'Deposit' THEN '2100' WHEN 'Deposit refund' THEN '2100'
 WHEN 'Expense' THEN coalesce(e.account,'5090') WHEN 'Other income' THEN '4100'
 WHEN 'Bank fee' THEN '5060' ELSE b.counterpart END AS offset_code
 FROM cash_book b LEFT JOIN expenses e ON e.id=b.expense_id)
 SELECT id,host_id,property_id,posted,kind,memo,
 CASE WHEN amount>0 THEN '1000' ELSE offset_code END debit,
 CASE WHEN amount>0 THEN offset_code ELSE '1000' END credit,
 abs(amount) amount,reversal_of,created FROM coded
 UNION ALL
 SELECT id,host_id,property_id,posted,CASE WHEN opening THEN 'Opening' ELSE 'Adjustment' END,
 memo,debit,credit,amount,reversal_of,created FROM gl_adjustments;
CREATE TABLE gl_periods(host_id uuid PRIMARY KEY REFERENCES users,through_date date NOT NULL);
CREATE FUNCTION guard_period() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.host_id::text,0));
 IF EXISTS(SELECT 1 FROM gl_periods WHERE host_id=NEW.host_id AND through_date>=NEW.posted) THEN
 RAISE EXCEPTION 'Accounting period is closed' USING ERRCODE='GL001';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_cash BEFORE INSERT ON cash_book FOR EACH ROW EXECUTE FUNCTION guard_period();
CREATE TRIGGER guard_adjustment BEFORE INSERT ON gl_adjustments FOR EACH ROW EXECUTE FUNCTION guard_period();
COMMIT;
