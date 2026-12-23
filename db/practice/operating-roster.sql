-- Install on the presentation database after schedule-roster.sql.
-- The private rotation supplies templates only. All staff read and edit the same operational records.
begin;
set local timezone='Asia/Ho_Chi_Minh';
select pg_advisory_xact_lock(672142);

insert into public.vehicles(id,organization_id,name,vehicle_type,operational_status,depot,current_driver_name,
 current_assignment,next_milestone,odometer_km,service_remaining_km,readiness_percent,capacity_label,last_inspection,branch_id)
select id,organization_id,name,vehicle_type,'Sẵn sàng',depot,'Theo lịch phân công',
 current_assignment,next_milestone,odometer_km,service_remaining_km,readiness_percent,capacity_label,last_inspection,branch_id
from ksops_practice.vehicles v
where exists(select from ksops_practice.ticket_trips t where t.crew_vehicle_id=v.id and t.service_date>=current_date)
on conflict(id) do nothing;

insert into public.drivers(id,organization_id,full_name,availability,shift,shift_window,license_class,license_expiry,
 compliance_percent,hours_this_week,current_assignment,vehicle_id,home_base,phone,email,birth_date,address,license_number,branch_id)
select id,organization_id,full_name,'Sẵn sàng',shift,shift_window,license_class,license_expiry,
 compliance_percent,hours_this_week,current_assignment,vehicle_id,home_base,phone,email,birth_date,address,license_number,branch_id
from ksops_practice.drivers d
where exists(select from ksops_practice.driver_shifts s join ksops_practice.ticket_trips t on t.crew_shift_id=s.id
 where s.driver_id=d.id and t.service_date>=current_date)
on conflict(id) do nothing;

insert into public.driver_documents(driver_id,document_name,verification_state,note,sort_order)
select x.driver_id,x.document_name,x.verification_state,x.note,x.sort_order
from ksops_practice.driver_documents x join public.drivers d on d.id=x.driver_id
on conflict(driver_id,document_name) do nothing;

create or replace function ksops_practice.sync_operating_roster() returns integer
language plpgsql security invoker set search_path=pg_catalog,public set timezone='Asia/Ho_Chi_Minh' as $$
declare added integer;
begin
 perform pg_advisory_xact_lock(672142);
 -- Never refresh an existing trip, even after cancellation, suspension or a manual time change.
 with plan as materialized (
  select t.*, 'TRP-TH-'||substr(t.id,5) as trip_key
  from ksops_practice.ticket_trips t
  join public.ticket_routes r on r.id=t.route_id and r.status='active'
  join public.vehicles v on v.id=t.crew_vehicle_id and v.retired_at is null and v.operational_status<>'Bảo dưỡng'
  where t.service_date between current_date and current_date+59 and t.status='scheduled'
   and t.service_date+t.departure_time>localtimestamp
   and t.id ~ '^TRP-[0-9]{8}-[0-9]{2}$'
   and not exists(select from ticket_trips a where a.id='TRP-TH-'||substr(t.id,5))
   and not exists(select from ticket_trips a where a.route_id=t.route_id and a.service_date=t.service_date
    and a.departure_time=t.departure_time and a.published_at is not null)
   and not exists(select from ticket_trips a where a.crew_vehicle_id=t.crew_vehicle_id
    and a.status in ('scheduled','boarding','departed') and a.service_date between t.service_date-1 and t.service_date+1
    and (a.service_date+a.departure_time,a.service_date+(a.arrival_time<a.departure_time)::int+a.arrival_time)
    overlaps (t.service_date+t.departure_time,t.service_date+(t.arrival_time<t.departure_time)::int+t.arrival_time))
 ), duties as (
  insert into driver_shifts(id,driver_id,shift,starts_at,ends_at,location,duties,note)
  select s.id,s.driver_id,s.shift,s.starts_at,s.ends_at,s.location,s.duties,s.note
  from plan p join ksops_practice.driver_shifts s on s.id=p.crew_shift_id
  join drivers d on d.id=s.driver_id and d.branch_id=p.branch_id
  where not exists(select from driver_shifts other where other.driver_id=s.driver_id
    and other.attendance not in ('leave','absent') and other.starts_at<s.ends_at and other.ends_at>s.starts_at)
  on conflict(id) do nothing returning id,driver_id
 ), trips as (
  insert into ticket_trips(id,route_id,service_date,departure_time,arrival_time,vehicle_display,service_class,pickup_point,
    dropoff_point,seat_capacity,ticket_price,seat_layout,crew_shift_id,crew_vehicle_id,published_at,branch_id,status)
  select trip_key,route_id,service_date,departure_time,arrival_time,vehicle_display,service_class,pickup_point,
    dropoff_point,seat_capacity,ticket_price,seat_layout,crew_shift_id,crew_vehicle_id,now(),branch_id,'scheduled'
  from plan p join duties s on s.id=p.crew_shift_id
  returning *
 ), calendar as (
  update service_calendar c set trip_id=t.id from trips t where c.trip_id is null and c.route_id=t.route_id
   and c.service_date=t.service_date and c.departure=t.departure_time
 )
 insert into dispatch_tasks(id,organization_id,service_date,shift,time_range,dispatch_type,route_code,origin,destination,
  vehicle_id,driver_id,vehicle_display,driver_display,capacity_label,used_capacity,total_capacity,capacity_unit,status,risk_level,note,branch_id)
 select 'DP-'||t.id,d.organization_id,t.service_date,a.shift,a.time_range,a.dispatch_type,t.route_id,t.pickup_point,t.dropoff_point,
   t.crew_vehicle_id,d.id,t.crew_vehicle_id,d.full_name,t.seat_capacity||' chỗ',0,t.seat_capacity,'ghế','Sẵn sàng','Ổn định',
   'Nhận xe trước 40 phút · '||t.id,t.branch_id
 from trips t join duties s on s.id=t.crew_shift_id join drivers d on d.id=s.driver_id
 join ksops_practice.dispatch_tasks a on a.id='DP-TRP-'||substr(t.id,8);
 get diagnostics added=row_count;
 return added;
end $$;

create or replace function ksops_practice.operating_relief_drivers(trip_key text)
returns table(id varchar,name varchar) language sql stable security invoker set search_path=pg_catalog,public as $$
 select d.id,d.full_name from ticket_trips t join driver_shifts duty on duty.id=t.crew_shift_id
 join drivers d on d.branch_id=t.branch_id
 where t.id=trip_key and t.status='scheduled' and duty.starts_at>now() and d.id<>duty.driver_id
 and duty.attendance in ('pending','leave','absent')
 and d.availability in ('Sẵn sàng','Đang làm việc') and d.license_class='E'
 and d.license_expiry>=(duty.ends_at at time zone 'Asia/Ho_Chi_Minh')::date
 and not exists(select from driver_shifts s where s.driver_id=d.id and s.attendance not in ('absent','leave')
  and s.starts_at<duty.ends_at+interval '12 hours' and s.ends_at>duty.starts_at-interval '12 hours')
 order by d.full_name,d.id
$$;

create or replace function ksops_practice.change_operating_driver(trip_key text,expected_driver text,expected_attendance text,replacement text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
declare duty driver_shifts%rowtype;
begin
 perform pg_advisory_xact_lock(672142);
 select s.* into duty from ticket_trips t join driver_shifts s on s.id=t.crew_shift_id
 where t.id=trip_key and t.status='scheduled' and s.starts_at>now() for update of t,s;
 if not found or duty.driver_id is distinct from expected_driver or duty.attendance is distinct from expected_attendance
   or exists(select from ticket_trips other where other.crew_shift_id=duty.id and other.id<>trip_key and other.status<>'cancelled')
 then return false; end if;
 if replacement is null then
  select r.id into replacement from ksops_practice.operating_relief_drivers(trip_key) r join drivers d on d.id=r.id
  join ticket_trips t on t.id=trip_key order by (d.vehicle_id=t.crew_vehicle_id) desc nulls last,d.hours_this_week,d.id limit 1;
 end if;
 perform from drivers where id=replacement for update;
 if not exists(select from ksops_practice.operating_relief_drivers(trip_key) where id=replacement) then return false; end if;
 update driver_shifts set driver_id=replacement,attendance='pending',attendance_note='',attendance_by=null,
   attendance_updated_at=now(),updated_at=now() where id=duty.id;
 update ticket_trips set accepted_at=null,updated_at=now() where id=trip_key;
 update dispatch_tasks a set driver_id=d.id,driver_display=d.full_name,updated_at=now()
 from drivers d where d.id=replacement and a.id='DP-'||trip_key;
 return true;
end $$;

create or replace function ksops_practice.cover_operating_absences() returns integer
language plpgsql security invoker set search_path=pg_catalog,public set timezone='Asia/Ho_Chi_Minh' as $$
declare duty record; covered integer:=0;
begin
 perform pg_advisory_xact_lock(672142);
 for duty in select t.id,s.driver_id,s.attendance from ticket_trips t
  join driver_shifts s on s.id=t.crew_shift_id join drivers d on d.id=s.driver_id
  where t.id like 'TRP-TH-%' and t.status='scheduled' and s.starts_at>now() and
    (s.attendance in ('leave','absent') or d.availability not in ('Sẵn sàng','Đang làm việc') or d.license_expiry<s.ends_at::date)
  order by s.starts_at,t.id
 loop
  if ksops_practice.change_operating_driver(duty.id,duty.driver_id,duty.attendance,null) then covered:=covered+1; end if;
 end loop;
 return covered;
end $$;

revoke all on function ksops_practice.sync_operating_roster(),ksops_practice.operating_relief_drivers(text),
 ksops_practice.change_operating_driver(text,text,text,text),ksops_practice.cover_operating_absences() from public,anon,authenticated;
select ksops_practice.sync_operating_roster();
select ksops_practice.cover_operating_absences();
select cron.schedule('ksops-operating-roster','10 17 * * *','select ksops_practice.sync_operating_roster()');
select cron.schedule('ksops-operating-relief','*/15 * * * *','select ksops_practice.cover_operating_absences()');
commit;
