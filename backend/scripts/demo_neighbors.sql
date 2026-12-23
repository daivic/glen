-- Optional synthetic conversation for the isolated demo only, after demo.sql and migration 020.
BEGIN;
INSERT INTO neighbor_aliases(room,resident)
 SELECT c.id,l.guest_id FROM leases l JOIN unit_groups g USING(property_id,host_id)
 JOIN complexes c USING(host_id,building) JOIN users u ON u.user_id=l.guest_id
 JOIN users h ON h.user_id=c.host_id
 WHERE h.email='demo@demo.glen.invalid' AND h.password_hash='!demo'
 AND u.email IN ('guest2@demo.glen.invalid','guest4@demo.glen.invalid') AND u.password_hash='!demo'
 AND c.building='Cypress Court' AND current_date BETWEEN l.start_date AND l.end_date
 ON CONFLICT DO NOTHING;
INSERT INTO neighbor_posts(id,room,author,body,sent)
 SELECT seed.id::uuid,a.room,a.resident,seed.body,now()-seed.age
 FROM (VALUES
 ('143c0683-754b-4f0c-a3b7-c410a5833a56','guest2@demo.glen.invalid','Does anyone know where the bike pump is kept?',interval '31 minutes'),
 ('079ea208-71e7-49ee-8c02-828c92b37c30','guest4@demo.glen.invalid','On the wall by the bike racks, just inside the courtyard gate.',interval '25 minutes')) AS seed(id,email,body,age)
 JOIN users u ON u.email=seed.email AND u.password_hash='!demo'
 JOIN neighbor_aliases a ON a.resident=u.user_id JOIN complexes c ON c.id=a.room
 JOIN users h ON h.user_id=c.host_id AND h.email='demo@demo.glen.invalid' AND h.password_hash='!demo'
 WHERE c.building='Cypress Court' ON CONFLICT DO NOTHING;
COMMIT;
