-- Optional fixtures. Only use in an isolated demo database.
DO $$
DECLARE
 h uuid; g uuid; p uuid; l uuid; i int; m date:=date_trunc('month',current_date); rent int;
 names text[]:=array['Olivia Chen','James Walker','Sofia Rivera','Liam Brooks','Isabel Reed','Noah Kim','Chloe Martin','Eli Grant','Ava Wilson','Grace Hall','Leo Ellis','Mia Davis'];
 titles text[]:=array['Willow House','The Meridian','Cedar Heights','Parkside Loft','Oakwood Villa','Vista Tower','Juniper Place','The Belmont','Maple Cottage','Harbor View','Summit Flats','Rosewood House'];
BEGIN
 INSERT INTO users(email,password_hash,first_name,last_name) values('demo@demo.glen.invalid','!demo','Alex','Morgan') returning user_id into h;
 FOR i IN 1..12 LOOP
 rent:=(array[2850,2200,3200,1950,3500,2350,2700,2050,2600,2300,2800,3100])[i];
 INSERT INTO users(email,password_hash,first_name,last_name,phone_number) values((case when i=1 then 'renter' else 'guest'||i end)||'@demo.glen.invalid','!demo',split_part(names[i],' ',1),split_part(names[i],' ',2),'512-555-01'||lpad(i::text,2,'0')) returning user_id into g;
 INSERT INTO properties(host_id,property_type,title,address_line1,city,state,zip_code,description,rent_amount,bedrooms,bathrooms,square_footage,is_available,amenities,created_at)
 values(h,(case when i in (1,3,5,7,9,12) then 'HOME' else 'APARTMENT' end)::property_type_enum,titles[i],
 (array['124 Willow Creek Dr','810 Congress Ave, Unit 4','42 Cedar Ln','618 Parkside Blvd','920 Oakwood Dr','410 W 6th St','230 Juniper St','1725 Lamar Blvd','815 Maple Ave','36 Lake Shore Dr','140 Summit Way','409 Rosewood Ave'])[i],
 'Austin','TX','78701','Light-filled rooms, ample storage and a quiet neighborhood near local shops and trails.',rent,1+i%3,1+i%2,800+80*i,i in(3,10),'["Parking","Laundry","Air conditioning"]',now()-i*interval '1 minute') returning property_id into p;
 INSERT INTO property_images(property_id,image_url) values(p,'/'||i||'.jpg');
 IF i not in(3,10,12) THEN
 INSERT INTO leases(host_id,guest_id,property_id,start_date,end_date,rent_amount,security_deposit) values(h,g,p,m-interval '11 months',m+((i%6)+1)*interval '1 month'-interval '1 day',rent,rent) returning lease_id into l;
 INSERT INTO payments(lease_id,host_id,guest_id,amount,payment_date,payment_type,paid_on,payment_status,payment_method)
 select l,h,g,rent,d,'Rent',case when paid then d end,case when paid then 'PAID' else 'PENDING' end,case when paid then 'Bank transfer' end
 from (select (m-n*interval '1 month')::date d, i<=(array[8,11,9,8,10,8,9,6,8,7,8,5])[n+1] paid from generate_series(0,11)n) t;
 INSERT INTO payments(lease_id,host_id,guest_id,amount,payment_date,payment_type) select l,h,g,rent,m+n*interval '1 month','Rent' from generate_series(1,i%6)n;
 IF i in(1,2,4,5) THEN
 INSERT INTO repairs(property_id,reporter,title,notes,priority,created) values(p,g,(array['Leaking kitchen faucet','AC not cooling','','Broken window latch','Dishwasher repair'])[i],'Please call before entering.',(array['Urgent','Normal','','Low','Normal'])[i],now()-i*interval '3 hours');
 END IF;
 IF i in(1,2) THEN
 INSERT INTO messages(property_id,sender_id,receiver_id,content,sent_at) values(p,g,h,case when i=1 then 'Is the plumber available on Thursday?' else 'I can be home tomorrow after noon.' end,now()-i*interval '1 hour');
 END IF;
 ELSE
 INSERT INTO applications(guest_id,property_id,personal_info,rental_history,employment_details) values(g,p,jsonb_build_object('move',m+interval '1 month','phone','512-555-0100'),' "Three years at current address" ','"Full-time designer"');
 END IF;
 INSERT INTO expenses(property_id,title,amount,incurred) values(p,'Property services',(array[4200,5100,3600,6100,4900,3000,4400,3800,5200,2600,4100,3200])[i],m-(i-1)*interval '1 month');
 END LOOP;
 INSERT INTO notices(recipient,page,body) values(h,'Maintenance','Willow House · Leaking kitchen faucet'),(h,'Applications','Cedar Heights · New application');
END $$;

-- Apartment demo inventory, only the 12 original fixtures.
BEGIN;
WITH demo AS (
 SELECT p.property_id,host_id,substring(image_url from '[0-9]+')::int n
 FROM properties p JOIN users u ON u.user_id=p.host_id JOIN property_images im USING(property_id)
 WHERE u.email='demo@demo.glen.invalid' AND u.password_hash='!demo'
 AND im.image_url ~ '^/([1-9]|1[0-2])[.]jpg$'
 AND p.title IN ('Willow House','The Meridian','Cedar Heights','Parkside Loft','Oakwood Villa','Vista Tower','Juniper Place','The Belmont','Maple Cottage','Harbor View','Summit Flats','Rosewood House')
)
INSERT INTO unit_groups SELECT property_id,host_id,
 CASE WHEN n<=6 THEN 'Cypress Court' ELSE 'The Meridian' END,
 (array['101','102','201','202','301','302'])[1+((n-1)%6)] FROM demo;
UPDATE properties p SET property_type='APARTMENT',title=g.building||' · '||g.unit,
 address_line1=(case when g.building='Cypress Court' then '124 Willow Creek Dr' else '810 Congress Ave' end)||', Apt '||g.unit,
 description='Light-filled apartment at '||g.building||' with generous closets, in-unit laundry and access to a shared courtyard.'
 FROM unit_groups g JOIN users u ON u.user_id=g.host_id
 WHERE g.property_id=p.property_id AND u.email='demo@demo.glen.invalid' AND u.password_hash='!demo';
UPDATE property_images im SET image_url='/'||(case g.unit when '101' then 2 when '201' then 8 when '301' then 10 when '102' then 4 when '302' then 8 else 2 end)||'.jpg'
 FROM unit_groups g JOIN users u ON u.user_id=g.host_id
 WHERE im.property_id=g.property_id AND u.email='demo@demo.glen.invalid' AND u.password_hash='!demo' AND im.photo is null;
UPDATE notices SET body='Cypress Court · 101 · Leaking kitchen faucet' WHERE body='Willow House · Leaking kitchen faucet' AND recipient=(select user_id from users where email='demo@demo.glen.invalid');
UPDATE notices SET body='Cypress Court · 201 · New application' WHERE body='Cedar Heights · New application' AND recipient=(select user_id from users where email='demo@demo.glen.invalid');
INSERT INTO building_models(host_id,building,model)
 SELECT distinct g.host_id,g.building,jsonb_build_object('loss',case when g.building='Cypress Court' then 6 else 8 end,'other',3600,'cost',case when g.building='Cypress Court' then 71600 else 65300 end,'fallback',0,
 'sales',jsonb_build_array(
 jsonb_build_object('label','Linden Flats · Demo','sold',current_date-62,'units',8,'miles',1.4,'price',2730000,'noi',148500,'cap',0),
 jsonb_build_object('label','Oak Terrace · Demo','sold',current_date-128,'units',6,'miles',2.1,'price',2080000,'noi',0,'cap',5.65),
 jsonb_build_object('label','Waller Place · Demo','sold',current_date-205,'units',10,'miles',3.5,'price',3220000,'noi',186000,'cap',0)))
 FROM unit_groups g JOIN users u ON u.user_id=g.host_id WHERE u.email='demo@demo.glen.invalid' AND u.password_hash='!demo';
INSERT INTO listing_channels(property_id,channel,status,url,snapshot)
 SELECT r.property_id,channel,case when g.unit='302' then 'Draft' else 'Live' end,'',
 jsonb_build_object('name',r.name,'address',r.address_line1,'city',r.city,'state',r.state,'zip',r.zip_code,'rent',r.rent_amount,'beds',r.bedrooms,'baths',r.bathrooms,'area',r.square_footage,'description',r.description,'images',r.images,'amenities',r.amenities)
 FROM rentals r JOIN unit_groups g USING(property_id) JOIN users u ON u.user_id=g.host_id CROSS JOIN unnest(array['Zillow','Apartments.com']) channel
 WHERE u.email='demo@demo.glen.invalid' AND u.password_hash='!demo' AND (not r.booked or (g.unit='101' and g.building='Cypress Court' and channel='Zillow'));
COMMIT;

-- Demo housing assistance
BEGIN;
UPDATE payments p SET assistance=case when g.unit='201' then 1800 else 1600 end,authority='Austin Housing · Demo'
FROM leases l JOIN unit_groups g USING(property_id) JOIN users u ON u.user_id=g.host_id
WHERE p.lease_id=l.lease_id AND u.email='demo@demo.glen.invalid' AND u.password_hash='!demo'
 AND p.payment_type='Rent' AND p.paid_on IS NULL AND p.payment_date>=date_trunc('month',current_date)
 AND ((g.building='The Meridian' AND g.unit IN ('201','301')) OR (g.building='Cypress Court' AND g.unit='101'));
INSERT INTO assistance_checks(host_id,payment_id,authority,reference,amount,received)
 SELECT host_id,payment_id,authority,'10845',assistance,payment_date FROM payments
 WHERE assistance=1800 AND authority='Austin Housing · Demo' AND payment_date=date_trunc('month',current_date)
 AND host_id=(select user_id from users where email='demo@demo.glen.invalid' and password_hash='!demo');
COMMIT;

-- Standalone rental homes (not in unit_groups) with fixed-rate loans, opening balances,
-- 12 months paid rent + future scheduled rent, and trailing 12-month mortgage P&I GL history.
DO $$
DECLARE
 h uuid; g uuid; p uuid; l uuid;
 m date := date_trunc('month', current_date)::date;
 open_day date := (date_trunc('month', current_date) - interval '11 months' - interval '1 day')::date;
 rec record;
 purchased date; first_due date; pay_day date;
 r double precision; exact_pmt double precision; pmt numeric(12,2);
 k_open int; k int; j int;
 prev_bal numeric(12,2); curr_bal numeric(12,2); prin numeric(12,2); intr numeric(12,2);
BEGIN
 SELECT user_id INTO STRICT h FROM users WHERE email='demo@demo.glen.invalid' AND password_hash='!demo';
 FOR rec IN
  SELECT * FROM (VALUES
   (
    'Barton Creek House', '2418 Barton Creek Blvd', '78704',
    'Renovated single-family home with fenced yard, attached two-car garage and easy access to Barton Creek Greenbelt.',
    3650.00::numeric, 4, 2.5::numeric, 2240, '["Garage","Fenced yard","Laundry","Air conditioning"]'::jsonb, '/1.jpg',
    'guest13@demo.glen.invalid', 'Hannah', 'Patel', '512-555-01'||'13', 6,
    520000.00::numeric, 104000.00::numeric, 416000.00::numeric, 18000.00::numeric,
    36, 416000.00::numeric, 6.2500::numeric, 360,
    1860.00::numeric, 9, 4120.00::numeric, 3
   ),
   (
    'South Congress Bungalow', '1709 South Congress Ave', '78704',
    'Charming craftsman bungalow with shaded porch, updated kitchen and private driveway near South Congress shops.',
    3150.00::numeric, 3, 2.0::numeric, 1680, '["Parking","Porch","Laundry","Air conditioning"]'::jsonb, '/5.jpg',
    'guest14@demo.glen.invalid', 'Marcus', 'Bennett', '512-555-01'||'14', 4,
    385000.00::numeric, 77000.00::numeric, 308000.00::numeric, 14000.00::numeric,
    20, 288750.00::numeric, 5.6250::numeric, 180,
    1540.00::numeric, 8, 3280.00::numeric, 2
   )
  ) AS v(
   title, address_line1, zip_code, description, rent, beds, baths, sqft, amenities, image_url,
   guest_email, first_name, last_name, phone, future_months,
   price, land_basis, building_basis, opening_cash,
   purchased_ago, loan_principal, annual_rate, term_months,
   ins_amt, ins_ago, tax_amt, tax_ago
  )
 LOOP
  purchased := (m - make_interval(months => rec.purchased_ago))::date;
  first_due := (m - make_interval(months => rec.purchased_ago - 1))::date;
  k_open := rec.purchased_ago - 12;

  INSERT INTO users(email,password_hash,first_name,last_name,phone_number)
  VALUES (rec.guest_email,'!demo',rec.first_name,rec.last_name,rec.phone) RETURNING user_id INTO g;

  INSERT INTO properties(host_id,property_type,title,address_line1,city,state,zip_code,description,rent_amount,bedrooms,bathrooms,square_footage,is_available,amenities,created_at)
  VALUES (h,'HOME'::property_type_enum,rec.title,rec.address_line1,'Austin','TX',rec.zip_code,rec.description,rec.rent,rec.beds,rec.baths,rec.sqft,false,rec.amenities,purchased::timestamptz) RETURNING property_id INTO p;

  INSERT INTO property_images(property_id,image_url) VALUES (p,rec.image_url);

  INSERT INTO leases(host_id,guest_id,property_id,start_date,end_date,rent_amount,security_deposit)
  VALUES (h,g,p,(m - interval '11 months')::date,(m + make_interval(months => rec.future_months + 1) - interval '1 day')::date,rec.rent,rec.rent) RETURNING lease_id INTO l;

  -- 12 months paid rent (m - 11 months .. m; book_payment trigger posts 1000/4000 to cash_book).
  INSERT INTO payments(lease_id,host_id,guest_id,amount,payment_date,payment_type,paid_on,payment_status,payment_method)
  SELECT l,h,g,rec.rent,(m - make_interval(months => n))::date,'Rent',(m - make_interval(months => n))::date,'PAID','Bank transfer'
  FROM generate_series(0,11) n;

  -- Future scheduled rent (pending; no cash_book posting).
  INSERT INTO payments(lease_id,host_id,guest_id,amount,payment_date,payment_type)
  SELECT l,h,g,rec.rent,(m + make_interval(months => n))::date,'Rent'
  FROM generate_series(1,rec.future_months) n;

  -- Fixed-rate loan record and historical valuations.
  INSERT INTO investments(property_id,price,purchased,financing,principal,rate,months,first_due)
  VALUES (p,rec.price,purchased,'fixed',rec.loan_principal,rec.annual_rate,rec.term_months,first_due);

  IF rec.title = 'Barton Creek House' THEN
   INSERT INTO valuations(property_id,valued,amount) VALUES
    (p,(m - interval '24 months')::date,538000.00),
    (p,(m - interval '12 months')::date,559000.00),
    (p,m,581000.00);
  ELSE
   INSERT INTO valuations(property_id,valued,amount) VALUES
    (p,(m - interval '8 months')::date,399000.00),
    (p,m,412000.00);
  END IF;

  -- Exact amortization matching frontend/investment.js (cents-rounded scheduled balance).
  r := rec.annual_rate::double precision / 1200.0;
  exact_pmt := rec.loan_principal::double precision * r / (1.0 - power(1.0 + r, -rec.term_months));
  pmt := round(exact_pmt::numeric, 2);
  prev_bal := round((exact_pmt * (1.0 - power(1.0 + r, -(rec.term_months - k_open))) / r)::numeric, 2);

  -- Opening balance sheet entries on the day before the trailing 12-month window.
  INSERT INTO gl_adjustments(host_id,property_id,posted,debit,credit,amount,memo,opening,request_id) VALUES
   (h,p,open_day,'1500','3200',rec.land_basis,'Opening land basis',true,gen_random_uuid()),
   (h,p,open_day,'1510','3200',rec.building_basis,'Opening building basis',true,gen_random_uuid()),
   (h,p,open_day,'1000','3200',rec.opening_cash,'Opening operating cash reserve',true,gen_random_uuid()),
   (h,p,open_day,'3200','2300',prev_bal,'Opening mortgage payable',true,gen_random_uuid());

  -- Trailing 12 months actual mortgage principal (2300) and interest (6000) cash GL postings.
  FOR j IN 0..11 LOOP
   k := k_open + j + 1;
   pay_day := (m - make_interval(months => 11 - j))::date;
   curr_bal := round((exact_pmt * (1.0 - power(1.0 + r, -(rec.term_months - k))) / r)::numeric, 2);
   prin := prev_bal - curr_bal;
   intr := pmt - prin;

   INSERT INTO cash_book(host_id,property_id,posted,kind,amount,memo,counterpart,request_id)
   VALUES (h,p,pay_day,'Balance movement',-prin,'Mortgage principal #'||k,'2300',gen_random_uuid());

   INSERT INTO expenses(property_id,title,amount,incurred,account)
   VALUES (p,'Mortgage interest #'||k,intr,pay_day,'6000');

   prev_bal := curr_bal;
  END LOOP;

  -- Operating expenses (book_expense trigger posts 5020/5030 vs 1000 to cash_book).
  INSERT INTO expenses(property_id,title,amount,incurred,account) VALUES
   (p,'Insurance',rec.ins_amt,(m - make_interval(months => rec.ins_ago) + interval '14 days')::date,'5020'),
   (p,'Property tax',rec.tax_amt,(m - make_interval(months => rec.tax_ago) + interval '14 days')::date,'5030');
 END LOOP;
END $$;
