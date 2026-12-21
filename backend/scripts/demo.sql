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

-- Fictional financing, restricted to the original demo inventory.
WITH seed AS (
 SELECT p.property_id, round(p.rent_amount*115,-3) price,
        date_trunc('month',current_date)-interval '3 years' bought
 FROM properties p JOIN users u ON u.user_id=p.host_id JOIN property_images im USING(property_id)
 WHERE u.email='demo@demo.glen.invalid' AND u.password_hash='!demo'
 AND im.image_url ~ '^/([1-9]|1[0-2])[.]jpg$'
), inserted AS (
 INSERT INTO investments(property_id,price,purchased,financing,principal,rate,months,first_due)
 SELECT property_id,price,bought,'fixed',price*.75,5.25,360,bought+interval '1 month' FROM seed
 ON CONFLICT DO NOTHING RETURNING *
)
INSERT INTO valuations(property_id,valued,amount)
SELECT property_id,purchased+yr*interval '1 year',round(price*(1+yr*0.04),-2)
FROM inserted CROSS JOIN generate_series(1,3) yr;
