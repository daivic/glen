-- Reusable verification script for backend/scripts/demo.sql.
-- Run after applying migrations 001..017 and backend/scripts/demo.sql on a fresh isolated database:
--   psql -v ON_ERROR_STOP=1 -U <user> -d <db> -f backend/scripts/verify_demo.sql

DO $$
DECLARE
 h uuid;
 grouped_count int;
 grouped_investments int;
 standalone_count int;
 future_gl int;
 future_paid int;
 future_exp int;
 future_val int;
 rec record;
 expected_bal numeric(12,2);
 actual_bal numeric(12,2);
 r double precision;
 exact_pmt double precision;
 k_paid int;
BEGIN
 SELECT user_id INTO STRICT h FROM users WHERE email='demo@demo.glen.invalid' AND password_hash='!demo';

 -- 1. Preserve existing 12 grouped units with zero per-unit mortgages.
 SELECT count(*) INTO grouped_count
 FROM properties p JOIN unit_groups g USING(property_id)
 WHERE p.host_id=h;
 IF grouped_count <> 12 THEN
  RAISE EXCEPTION 'Expected 12 grouped apartment units, got %', grouped_count;
 END IF;

 SELECT count(*) INTO grouped_investments
 FROM investments i JOIN unit_groups g USING(property_id)
 WHERE g.host_id=h;
 IF grouped_investments <> 0 THEN
  RAISE EXCEPTION 'Grouped properties must not have per-unit investments/mortgages, got %', grouped_investments;
 END IF;

 -- 2. Exactly 2 standalone rental homes (not in unit_groups).
 SELECT count(*) INTO standalone_count
 FROM properties p
 WHERE p.host_id=h AND p.property_type='HOME'
   AND NOT EXISTS (SELECT 1 FROM unit_groups g WHERE g.property_id=p.property_id);
 IF standalone_count <> 2 THEN
  RAISE EXCEPTION 'Expected 2 standalone HOME properties outside unit_groups, got %', standalone_count;
 END IF;

 -- 3. No backdating to the future in cash_book, gl_adjustments, expenses, paid payments, or valuations.
 SELECT count(*) INTO future_gl
 FROM gl_journal WHERE host_id=h AND posted > current_date;
 SELECT count(*) INTO future_paid
 FROM payments WHERE host_id=h AND paid_on > current_date;
 SELECT count(*) INTO future_exp
 FROM expenses e JOIN properties p USING(property_id) WHERE p.host_id=h AND e.incurred > current_date;
 SELECT count(*) INTO future_val
 FROM valuations v JOIN properties p USING(property_id) WHERE p.host_id=h AND v.valued > current_date;
 IF future_gl > 0 OR future_paid > 0 OR future_exp > 0 OR future_val > 0 THEN
  RAISE EXCEPTION 'Found future-dated records: gl=%, paid=%, exp=%, val=%', future_gl, future_paid, future_exp, future_val;
 END IF;

 -- 4. Verify each standalone home's rent, future schedule, loan P&I, uniqueness, amortization tie-out, and balance sheet.
 FOR rec IN
  SELECT p.property_id, p.title, p.rent_amount, i.principal, i.rate, i.months, i.first_due,
         CASE p.title WHEN 'Barton Creek House' THEN 6 ELSE 4 END AS expected_future,
         CASE p.title WHEN 'Barton Creek House' THEN 36 ELSE 20 END AS expected_k,
         CASE p.title WHEN 'Barton Creek House' THEN 2561.38::numeric ELSE 2378.53::numeric END AS expected_pmt,
         CASE p.title WHEN 'Barton Creek House' THEN 405937.11::numeric ELSE 280414.12::numeric END AS expected_open,
         CASE p.title WHEN 'Barton Creek House' THEN 5521.93::numeric ELSE 13103.41::numeric END AS expected_prin,
         CASE p.title WHEN 'Barton Creek House' THEN 25214.63::numeric ELSE 15438.95::numeric END AS expected_intr,
         CASE p.title WHEN 'Barton Creek House' THEN 400415.18::numeric ELSE 267310.71::numeric END AS expected_end,
         CASE p.title WHEN 'Barton Creek House' THEN 5980.00::numeric ELSE 4820.00::numeric END AS expected_opex
  FROM properties p
  JOIN investments i USING(property_id)
  WHERE p.host_id=h
    AND NOT EXISTS (SELECT 1 FROM unit_groups g WHERE g.property_id=p.property_id)
 LOOP
  -- Paid and future scheduled rent counts.
  IF (SELECT count(*) FROM payments pay JOIN leases l USING(lease_id)
      WHERE l.property_id=rec.property_id AND pay.payment_type='Rent' AND pay.payment_status='PAID' AND pay.paid_on IS NOT NULL) <> 12 THEN
   RAISE EXCEPTION '%: expected 12 paid rent payments', rec.title;
  END IF;

  IF (SELECT count(*) FROM payments pay JOIN leases l USING(lease_id)
      WHERE l.property_id=rec.property_id AND pay.payment_type='Rent' AND pay.payment_status='PENDING' AND pay.paid_on IS NULL AND pay.payment_date > date_trunc('month',current_date)::date) <> rec.expected_future THEN
   RAISE EXCEPTION '%: expected % future scheduled rent payments', rec.title, rec.expected_future;
  END IF;

  -- Principal (2300) and interest (6000) counts, distinctness, and exact sums.
  IF (SELECT count(*) FROM gl_journal WHERE property_id=rec.property_id AND debit='2300' AND credit='1000' AND kind='Balance movement') <> 12 THEN
   RAISE EXCEPTION '%: expected 12 principal cash movements on 2300', rec.title;
  END IF;
  IF (SELECT count(DISTINCT amount) FROM gl_journal WHERE property_id=rec.property_id AND debit='2300' AND credit='1000' AND kind='Balance movement') <> 12 THEN
   RAISE EXCEPTION '%: duplicate principal amounts detected on 2300', rec.title;
  END IF;
  IF (SELECT count(*) FROM gl_journal WHERE property_id=rec.property_id AND debit='6000' AND credit='1000' AND kind='Expense') <> 12 THEN
   RAISE EXCEPTION '%: expected 12 mortgage interest expenses on 6000', rec.title;
  END IF;
  IF (SELECT count(DISTINCT amount) FROM gl_journal WHERE property_id=rec.property_id AND debit='6000' AND credit='1000' AND kind='Expense') <> 12 THEN
   RAISE EXCEPTION '%: duplicate mortgage interest amounts detected on 6000', rec.title;
  END IF;

  -- Constant monthly P&I check across all 12 months.
  IF EXISTS (
   SELECT 1
   FROM (
    SELECT posted,
           sum(CASE WHEN debit='2300' THEN amount ELSE 0 END) +
           sum(CASE WHEN debit='6000' THEN amount ELSE 0 END) AS monthly_pi
    FROM gl_journal
    WHERE property_id=rec.property_id AND credit='1000' AND debit IN ('2300','6000')
    GROUP BY posted
   ) t
   WHERE monthly_pi <> rec.expected_pmt
  ) THEN
   RAISE EXCEPTION '%: monthly P&I sum does not equal expected %', rec.title, rec.expected_pmt;
  END IF;

  -- Exact 12-month principal, interest, opex, and opening/ending 2300 balance.
  IF (SELECT sum(amount) FROM gl_journal WHERE property_id=rec.property_id AND debit='3200' AND credit='2300' AND kind='Opening') <> rec.expected_open THEN
   RAISE EXCEPTION '%: opening 2300 balance mismatch', rec.title;
  END IF;
  IF (SELECT sum(amount) FROM gl_journal WHERE property_id=rec.property_id AND debit='2300' AND credit='1000') <> rec.expected_prin THEN
   RAISE EXCEPTION '%: 12m principal sum mismatch', rec.title;
  END IF;
  IF (SELECT sum(amount) FROM gl_journal WHERE property_id=rec.property_id AND debit='6000' AND credit='1000') <> rec.expected_intr THEN
   RAISE EXCEPTION '%: 12m interest sum mismatch', rec.title;
  END IF;
  IF (SELECT sum(amount) FROM gl_journal WHERE property_id=rec.property_id AND debit LIKE '5%' AND credit='1000') <> rec.expected_opex THEN
   RAISE EXCEPTION '%: 12m operating expense sum mismatch', rec.title;
  END IF;

  -- Scheduled amortization formula check against GL 2300 ending credit balance.
  k_paid := (extract(year from current_date)::int - extract(year from rec.first_due)::int) * 12
          + (extract(month from current_date)::int - extract(month from rec.first_due)::int)
          + CASE WHEN extract(day from current_date) >= extract(day from rec.first_due) THEN 1 ELSE 0 END;
  IF k_paid <> rec.expected_k THEN
   RAISE EXCEPTION '%: scheduled payment count % <> expected %', rec.title, k_paid, rec.expected_k;
  END IF;
  r := rec.rate::double precision / 1200.0;
  exact_pmt := rec.principal::double precision * r / (1.0 - power(1.0 + r, -rec.months));
  expected_bal := round((exact_pmt * (1.0 - power(1.0 + r, -(rec.months - k_paid))) / r)::numeric, 2);

  SELECT sum(CASE WHEN credit='2300' THEN amount ELSE 0 END) - sum(CASE WHEN debit='2300' THEN amount ELSE 0 END)
  INTO actual_bal
  FROM gl_journal WHERE property_id=rec.property_id AND (debit='2300' OR credit='2300');

  IF actual_bal <> expected_bal OR actual_bal <> rec.expected_end THEN
   RAISE EXCEPTION '%: GL 2300 ending balance % <> scheduled % (expected %)', rec.title, actual_bal, expected_bal, rec.expected_end;
  END IF;

  -- Balance sheet identity: Assets = Liabilities + Equity + Net Profit.
  IF (
   WITH acct AS (
    SELECT a.code, a.class,
           coalesce(sum(CASE WHEN j.debit=a.code THEN j.amount ELSE 0 END),0) -
           coalesce(sum(CASE WHEN j.credit=a.code THEN j.amount ELSE 0 END),0) AS dr_net
    FROM gl_accounts a
    LEFT JOIN gl_journal j ON (j.debit=a.code OR j.credit=a.code) AND j.property_id=rec.property_id
    GROUP BY a.code, a.class
   )
   SELECT sum(CASE WHEN class='Asset' THEN dr_net ELSE 0 END)
        - (sum(CASE WHEN class='Liability' THEN -dr_net ELSE 0 END)
         + sum(CASE WHEN class='Equity' THEN -dr_net ELSE 0 END)
         + sum(CASE WHEN class='Income' THEN -dr_net ELSE 0 END)
         - sum(CASE WHEN class='Expense' THEN dr_net ELSE 0 END))
   FROM acct
  ) <> 0 THEN
   RAISE EXCEPTION '%: balance sheet does not balance', rec.title;
  END IF;
 END LOOP;

 RAISE NOTICE 'All demo SQL assertions passed.';
END $$;

-- Report 1: Portfolio inventory & loan scope (grouped vs standalone).
SELECT
 CASE WHEN g.property_id IS NULL THEN 'Standalone' ELSE g.building END AS scope,
 count(*) AS properties,
 count(i.property_id) AS loans
FROM properties p
JOIN users u ON u.user_id=p.host_id
LEFT JOIN unit_groups g USING(property_id)
LEFT JOIN investments i USING(property_id)
WHERE u.email='demo@demo.glen.invalid' AND u.password_hash='!demo'
GROUP BY 1
ORDER BY 1;

-- Report 2: Standalone homes exact 12-month cash flow & 2300 amortization tie-out.
WITH standalone AS (
 SELECT p.property_id, p.title, i.principal, i.rate, i.months, i.first_due
 FROM properties p
 JOIN users u ON u.user_id=p.host_id
 JOIN investments i USING(property_id)
 WHERE u.email='demo@demo.glen.invalid' AND u.password_hash='!demo'
   AND NOT EXISTS (SELECT 1 FROM unit_groups g WHERE g.property_id=p.property_id)
)
SELECT
 s.title,
 sum(CASE WHEN j.credit='4000' AND j.debit='1000' THEN j.amount ELSE 0 END) AS rent_12m,
 sum(CASE WHEN j.debit LIKE '5%' AND j.credit='1000' THEN j.amount ELSE 0 END) AS opex_12m,
 sum(CASE WHEN j.credit='4000' AND j.debit='1000' THEN j.amount ELSE 0 END)
  - sum(CASE WHEN j.debit LIKE '5%' AND j.credit='1000' THEN j.amount ELSE 0 END) AS noi_12m,
 sum(CASE WHEN j.debit='6000' AND j.credit='1000' THEN j.amount ELSE 0 END) AS interest_12m,
 sum(CASE WHEN j.debit='2300' AND j.credit='1000' THEN j.amount ELSE 0 END) AS principal_12m,
 sum(CASE WHEN j.credit='4000' AND j.debit='1000' THEN j.amount ELSE 0 END)
  - sum(CASE WHEN j.debit LIKE '5%' AND j.credit='1000' THEN j.amount ELSE 0 END)
  - sum(CASE WHEN j.debit='6000' AND j.credit='1000' THEN j.amount ELSE 0 END)
  - sum(CASE WHEN j.debit='2300' AND j.credit='1000' THEN j.amount ELSE 0 END) AS cash_after_debt_12m,
 sum(CASE WHEN j.credit='2300' AND j.kind='Opening' THEN j.amount ELSE 0 END) AS opening_2300,
 sum(CASE WHEN j.credit='2300' THEN j.amount ELSE 0 END)
  - sum(CASE WHEN j.debit='2300' THEN j.amount ELSE 0 END) AS ending_2300
FROM standalone s
JOIN gl_journal j USING(property_id)
GROUP BY s.title
ORDER BY s.title;

-- Report 3: Standalone homes balance sheet identity.
WITH standalone AS (
 SELECT p.property_id, p.title
 FROM properties p JOIN users u ON u.user_id=p.host_id
 WHERE u.email='demo@demo.glen.invalid' AND u.password_hash='!demo'
   AND NOT EXISTS (SELECT 1 FROM unit_groups g WHERE g.property_id=p.property_id)
), acct AS (
 SELECT s.title, a.class,
        coalesce(sum(CASE WHEN j.debit=a.code THEN j.amount ELSE 0 END),0) -
        coalesce(sum(CASE WHEN j.credit=a.code THEN j.amount ELSE 0 END),0) AS dr_net
 FROM standalone s
 CROSS JOIN gl_accounts a
 LEFT JOIN gl_journal j ON j.property_id=s.property_id AND (j.debit=a.code OR j.credit=a.code)
 GROUP BY s.title, a.class
)
SELECT
 title,
 sum(CASE WHEN class='Asset' THEN dr_net ELSE 0 END) AS assets,
 sum(CASE WHEN class='Liability' THEN -dr_net ELSE 0 END) AS liabilities,
 sum(CASE WHEN class='Equity' THEN -dr_net ELSE 0 END) AS equity,
 sum(CASE WHEN class='Income' THEN -dr_net ELSE 0 END)
  - sum(CASE WHEN class='Expense' THEN dr_net ELSE 0 END) AS net_profit,
 sum(CASE WHEN class='Asset' THEN dr_net ELSE 0 END)
  - (sum(CASE WHEN class='Liability' THEN -dr_net ELSE 0 END)
   + sum(CASE WHEN class='Equity' THEN -dr_net ELSE 0 END)
   + sum(CASE WHEN class='Income' THEN -dr_net ELSE 0 END)
   - sum(CASE WHEN class='Expense' THEN dr_net ELSE 0 END)) AS balance_diff
FROM acct
GROUP BY title
ORDER BY title;

-- Report 4: Trailing 12-month posted P&I schedule per standalone home.
SELECT
 p.title,
 j.posted,
 sum(CASE WHEN j.debit='2300' THEN j.amount ELSE 0 END) AS principal_2300,
 sum(CASE WHEN j.debit='6000' THEN j.amount ELSE 0 END) AS interest_6000,
 sum(CASE WHEN j.debit IN ('2300','6000') THEN j.amount ELSE 0 END) AS total_pi
FROM gl_journal j
JOIN properties p USING(property_id)
JOIN users u ON u.user_id=p.host_id
WHERE u.email='demo@demo.glen.invalid' AND u.password_hash='!demo'
  AND NOT EXISTS (SELECT 1 FROM unit_groups g WHERE g.property_id=p.property_id)
  AND j.credit='1000' AND j.debit IN ('2300','6000')
GROUP BY p.title, j.posted
ORDER BY p.title, j.posted;
