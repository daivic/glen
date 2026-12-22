BEGIN;
-- One observation per managed unit and calendar month. Days before the first
-- known lease or property creation are unknown, never inferred to be vacant.
CREATE FUNCTION rental_performance(owner_id uuid, final_month date) RETURNS jsonb
LANGUAGE sql STABLE AS $$
WITH months AS (
 SELECT d::date m,least((d+interval '1 month - 1 day')::date,current_date) last_day,
 extract(day from d+interval '1 month - 1 day')::int days
 FROM generate_series(final_month::timestamp-interval '11 months',final_month::timestamp,interval '1 month') d
), units AS (
 SELECT p.property_id,coalesce(nullif(p.title,''),p.address_line1) name,p.rent_amount,
 least(p.created_at::date,(select min(l.start_date) from leases l where l.property_id=p.property_id)) since
 FROM properties p WHERE p.host_id=owner_id
), coverage AS (
 SELECT u.*,m.*,greatest(0,last_day-greatest(m,since)+1) observed,
 coalesce((select sum(least(l.end_date,last_day)-greatest(l.start_date,m)+1)
 from leases l where l.property_id=u.property_id and l.end_date>=m and l.start_date<=last_day),0) occupied
 FROM units u CROSS JOIN months m
), charges AS (
 SELECT date_trunc('month',p.payment_date)::date m,p.property_id,p.payment_id,a.tenant,p.authority,
 p.amount,p.payment_date,p.resident_paid+p.agency_paid collected,p.prepaid,p.resident_due,
 p.assistance-p.agency_paid agency_due,p.pending_check
 FROM payment_balances p JOIN agreements a using(lease_id)
 WHERE p.host_id=owner_id and p.payment_type='Rent' and p.payment_status<>'CANCELLED'
 AND p.payment_date>=final_month-interval '11 months' AND p.payment_date<final_month+interval '1 month'
), stats AS (
 SELECT c.*,greatest(0,c.observed-c.occupied) vacant,coalesce(j.billed,0) billed,
 coalesce(j.collected,0) collected,coalesce(j.prepaid,0) prepaid,coalesce(j.resident_due,0) resident_due,
 coalesce(j.agency_due,0) agency_due,coalesce(j.pending,0) pending
 FROM coverage c LEFT JOIN (
 SELECT m,property_id,sum(amount) billed,sum(collected) collected,sum(prepaid) prepaid,
 sum(resident_due) resident_due,sum(agency_due) agency_due,sum(pending_check) pending
 FROM charges GROUP BY m,property_id) j using(m,property_id)
), priced AS (
 SELECT *,least(greatest(0,rent_amount-billed),round(rent_amount*vacant/days,2)) loss FROM stats
), totals AS (
 SELECT m,grouping(m) AS rollup_flag,sum(observed) unit_days,sum(vacant) vacant_days,
 round(100.0*sum(vacant)/nullif(sum(observed),0),2) vacancy,
 sum(billed) billed,sum(collected) collected,sum(prepaid) prepaid,sum(resident_due) resident_due,
 sum(agency_due) agency_due,sum(pending) pending,sum(loss) vacancy_loss,sum(billed+loss) potential,
 count(*) filter(where occupied>0 and billed=0) missing_schedules
 FROM priced GROUP BY GROUPING SETS ((m),())
), details AS (
 SELECT c.m,c.property_id,c.name,c.vacant,c.loss,null::uuid payment_id,'' tenant,'' authority,
 0::numeric resident_due,0::numeric agency_due,0::numeric pending_check,null::date payment_date
 FROM priced c WHERE c.vacant>0
 UNION ALL
 SELECT j.m,j.property_id,u.name,0,0,j.payment_id,j.tenant,j.authority,j.resident_due,j.agency_due,j.pending_check,j.payment_date
 FROM charges j JOIN units u using(property_id) WHERE j.resident_due+j.agency_due>0
)
SELECT jsonb_build_object(
 'months',(select coalesce(jsonb_agg(t order by m),'[]') from totals t where rollup_flag=0),
 't12',(select to_jsonb(t) from totals t where rollup_flag=1),
 'gaps',(select coalesce(jsonb_agg(d order by name,payment_date),'[]') from details d))
$$;
COMMIT;
