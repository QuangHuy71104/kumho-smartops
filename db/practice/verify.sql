select ksops_practice.advance_clock();
-- Abort before committing on any missing assignment, inconsistent fare or duplicated resource.
do $verify$
declare resource text; missing boolean;
begin
 if current_schema <> 'ksops_practice' then raise exception 'Unexpected schema'; end if;
 foreach resource in array array['drivers','vehicles','customers','invoices','customer_support_requests','transport_orders',
  'contract_requests','maintenance_schedule','dispatch_tasks','ticket_trips','staff_members','cash_sessions'] loop
   execute format('select exists (select from %I x left join branches b on b.id=x.branch_id where b.id is null)',resource) into missing;
   if missing then raise exception 'Unassigned branch %',resource; end if;
 end loop;
 if exists (select from generate_series(current_date,date_trunc('month',current_date)+interval '2 months - 1 day','1 day') d
   left join ticket_trips t on t.service_date=d::date group by d having count(t.id)<>36 or count(distinct route_id)<>18)
 then raise exception 'Incomplete service day'; end if;
 if exists (select from ticket_trips t left join driver_shifts s on s.id=t.crew_shift_id
  left join drivers d on d.id=s.driver_id left join vehicles v on v.id=t.crew_vehicle_id
  left join dispatch_tasks a on a.id='DP-'||t.id
  where s.id is null or a.id is null or not ticket_trip_crew_available(t)
  or t.branch_id<>d.branch_id or t.branch_id<>v.branch_id or d.id<>a.driver_id or v.id<>a.vehicle_id
  or a.used_capacity<>(select count(*) from trip_reserved_seats where trip_id=t.id))
 then raise exception 'Missing or inconsistent crew'; end if;
 if exists (select from (select starts_at,lag(ends_at) over(partition by driver_id order by starts_at) prev from driver_shifts) x
  where starts_at<prev+interval '10 hours') then raise exception 'Insufficient rest'; end if;
 if exists (select from (select s.starts_at,lag(s.ends_at) over w prev,t.pickup_point,lag(t.dropoff_point) over w depot
  from ticket_trips t join driver_shifts s on s.id=t.crew_shift_id window w as(partition by t.crew_vehicle_id order by s.starts_at)) x
  where starts_at<prev or depot<>pickup_point) then raise exception 'Vehicle continuity error'; end if;
 if exists(select from dispatch_tasks where driver_id is null or vehicle_id is null)
  or exists(select from dispatch_tasks group by service_date,vehicle_id having count(*)>1)
  or exists(select from dispatch_tasks group by service_date,driver_id having count(*)>1)
 then raise exception 'Duplicate or incomplete dispatch'; end if;
 if exists(select from ticket_bookings b left join booking_seats s on b.id=s.booking_id
  left join trip_reserved_seats r on r.booking_id=b.id and r.seat_code=s.seat_code and r.trip_id=b.trip_id
  group by b.id having count(s.seat_code)=0 or b.total_amount<>sum(s.unit_price)+b.transfer_fee
  or count(r.seat_code)<>case when b.status='Đã hủy' then 0 else count(s.seat_code) end)
 then raise exception 'Seat or price mismatch'; end if;
 if exists(select from ticket_bookings b where b.transfer_fee>0 and not exists
  (select from driver_shifts s join drivers d on d.id=s.driver_id where s.driver_id=b.shuttle_driver and d.vehicle_id=b.shuttle_vehicle
   and b.pickup_at between s.starts_at and s.ends_at)) then raise exception 'Missing pickup crew'; end if;
 if exists(select from cash_sessions c where closed_at is not null and counted is distinct from
  opening+(select sum(amount) from cash_movements where session_id=c.id)) then raise exception 'Cash mismatch'; end if;
end $verify$;
select (select count(*) from ticket_trips where service_date>current_date) as upcoming,
 (select count(*) from drivers) as drivers,(select count(*) from vehicles) as vehicles,
 (select count(*) from driver_shifts) as shifts,(select count(*) from customers) as customers,
 (select count(*) from ticket_bookings) as bookings,(select count(*) from ticket_bookings where transfer_fee>0) as pickups,
 (select count(*) from transport_orders) as cargo,(select count(*) from contract_requests) as contracts,
 (select count(*) from staff_members) as staff,(select count(*) from invoices) as invoices,
 (select count(*) from customer_support_requests) as support,(select count(*) from parcel_waybills) as parcels,
 (select count(*) from dispatch_tasks) as tasks,(select count(*) from ticket_trips where service_date>=current_date and status='scheduled') as scheduled;
