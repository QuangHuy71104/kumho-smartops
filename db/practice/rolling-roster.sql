-- The 12-day cycle preserves vehicle direction, the two-driver rotation and departure times.
-- Freeze it from the original historical shifts so later edits affect only the selected duty.
create table if not exists ksops_practice.roster_cycle as
with anchor as (select min(service_date) as start_day from ksops_practice.ticket_trips)
select t.service_date-start_day as phase,start_day,right(t.id,2)::int as slot,t.route_id,
 t.departure_time,t.arrival_time,t.service_class,t.pickup_point,t.dropoff_point,t.seat_capacity,
 t.ticket_price,t.seat_layout,t.branch_id,t.crew_vehicle_id as vehicle,s.driver_id as driver,s.shift,s.note
from ksops_practice.ticket_trips t join ksops_practice.driver_shifts s on s.id=t.crew_shift_id
cross join anchor where t.service_date between start_day and start_day+11 and t.id ~ '^TRP-[0-9]{8}-[0-9]{2}$';

do $$ begin
 if (select count(*) from ksops_practice.roster_cycle where slot between 1 and 36)<>432 then raise exception 'Incomplete 12-day base roster'; end if;
end $$;
revoke all on ksops_practice.roster_cycle from public,anon,authenticated;

-- Eight dedicated midday coaches, each with two relief drivers.
insert into ksops_practice.vehicles(id,organization_id,name,vehicle_type,operational_status,depot,current_driver_name,
 current_assignment,next_milestone,odometer_km,service_remaining_km,readiness_percent,capacity_label,last_inspection,branch_id)
select '52B-'||substr(id,5),organization_id,replace(name,id,'52B-'||substr(id,5)),vehicle_type,'Sẵn sàng',depot,
 'Theo lịch phân công',current_assignment,next_milestone,odometer_km,service_remaining_km,readiness_percent,capacity_label,last_inspection,branch_id
from ksops_practice.vehicles where id in (select vehicle from ksops_practice.roster_cycle where slot in(1,2,5,6,9,10,13,14))
on conflict(id) do nothing;

insert into ksops_practice.drivers(id,organization_id,full_name,availability,shift,shift_window,license_class,license_expiry,
 compliance_percent,hours_this_week,current_assignment,vehicle_id,home_base,phone,email,birth_date,address,license_number,branch_id)
select 'NVTX-TR'||right(id,4),organization_id,split_part(full_name,' ',1)||' '||
 (array['Gia Bảo','Minh Quân','Đức Anh','Hoàng Duy','Thanh Tùng','Anh Tuấn','Bảo Long','Minh Hải'])[1+right(id,4)::int%8],
 'Sẵn sàng','Linh hoạt','Theo lịch phân công',license_class,license_expiry,100,0,current_assignment,
 '52B-'||substr(vehicle_id,5),home_base,'000930'||right(id,4),'tx.trua.'||right(id,4)||'@example.com',birth_date,address,
 '00000093'||right(id,4),branch_id from ksops_practice.drivers
where id in(select driver from ksops_practice.roster_cycle where slot in(1,2,5,6,9,10,13,14)) on conflict(id) do nothing;

insert into ksops_practice.app_user_profiles(auth_user_id,email,display_name,phone,role,identity_provider)
select ('00000000-0000-4000-8001-'||lpad(right(id,4),12,'0'))::uuid,email,full_name,phone,'driver','email'
from ksops_practice.drivers where id like 'NVTX-TR%' on conflict(auth_user_id) do nothing;
insert into ksops_practice.staff_members(user_id,branch_id,driver_id,job,phone,hired,enabled)
select p.auth_user_id,d.branch_id,d.id,'Lái xe',d.phone,current_date-365,true from ksops_practice.drivers d
join ksops_practice.app_user_profiles p on p.email=d.email where d.id like 'NVTX-TR%' on conflict(user_id) do nothing;
insert into ksops_practice.driver_documents(driver_id,document_name,verification_state,note,sort_order)
select d.id,x.document_name,x.verification_state,case when x.sort_order=1 then d.license_class||' · '||d.license_number else x.note end,x.sort_order
from ksops_practice.drivers d join ksops_practice.driver_documents x on x.driver_id='NVTX-'||right(d.id,4)
where d.id like 'NVTX-TR%' and not exists(select from ksops_practice.driver_documents y where y.driver_id=d.id and y.document_name=x.document_name);

create or replace function ksops_practice.extend_roster() returns integer
language plpgsql security invoker set search_path=ksops_practice,pg_catalog set timezone='Asia/Ho_Chi_Minh' as $$
declare added integer;
begin
 perform pg_advisory_xact_lock(672142);
 with slots as materialized (
  select c.*,current_date+n as day, case when midday then slot+60 else slot end as bus,
   case when midday then 'NVTX-TR'||right(driver,4) else driver end as driver_id,
   case when midday then '52B-'||substr(vehicle,5) else vehicle end as vehicle_id,
   case when midday then 'Ca chiều' else shift end as duty,
   (current_date+n+departure_time+offset_time)::timestamptz as dep,
   (current_date+n+(arrival_time<departure_time)::int+arrival_time+offset_time)::timestamptz as arr
  from roster_cycle c cross join generate_series(0,59) n cross join (values(false,interval '0'),(true,interval '5 hours')) p(midday,offset_time)
  where mod(current_date+n-start_day,12)=phase and (not midday or slot in(1,2,5,6,9,10,13,14))
  and (slot<81 or exists(select from public.service_calendar ref where ref.service_date=current_date+n
     and ref.route_id=c.route_id and ref.departure=c.departure_time))
 ), plan as materialized (
  select s.*,'TRP-'||to_char(day,'YYYYMMDD')||'-'||lpad(bus::text,2,'0') as trip_id,
   'CL-'||to_char(day,'YYYYMMDD')||lpad(bus::text,8,'0') as shift_id
  from slots s where not exists(select from ticket_trips t where t.id='TRP-'||to_char(day,'YYYYMMDD')||'-'||lpad(bus::text,2,'0'))
 ), shifts as (
  insert into driver_shifts(id,driver_id,shift,starts_at,ends_at,location,duties,note)
  select shift_id,driver_id,duty,dep-interval '40 min',arr+interval '25 min',pickup_point,pickup_point||' → '||dropoff_point,
   replace(note,vehicle,vehicle_id) from plan returning id
 ), trips as (
  insert into ticket_trips(id,route_id,service_date,departure_time,arrival_time,vehicle_display,service_class,pickup_point,
   dropoff_point,seat_capacity,ticket_price,seat_layout,crew_shift_id,crew_vehicle_id,published_at,branch_id,status)
  select trip_id,route_id,day,dep::time,arr::time,vehicle_id,service_class,pickup_point,dropoff_point,seat_capacity,ticket_price,
   seat_layout,shift_id,vehicle_id,now(),branch_id,'scheduled' from plan join shifts on shifts.id=shift_id returning id
 ), calendar as (
  insert into service_calendar(route_id,service_date,departure,source_url,trip_id)
  select route_id,day,dep::time,'/quan-tri/van-hanh?chuyen='||trip_id,trip_id from plan join trips on trips.id=trip_id
 )
 insert into dispatch_tasks(id,organization_id,service_date,shift,time_range,dispatch_type,route_code,origin,destination,
  vehicle_id,driver_id,vehicle_display,driver_display,capacity_label,used_capacity,total_capacity,capacity_unit,status,risk_level,note,branch_id)
 select 'DP-'||trip_id,'KSO-TRANSPORT',day,case duty when 'Ca đêm' then 'Ca tối' else duty end,
  to_char(dep,'HH24:MI')||' – '||to_char(arr,'HH24:MI'),'Chuyến cố định',route_id,pickup_point,dropoff_point,
  p.vehicle_id,p.driver_id,p.vehicle_id,d.full_name,seat_capacity||' chỗ',0,seat_capacity,'ghế','Sẵn sàng','Ổn định',
  'Nhận xe trước 40 phút · '||trip_id,p.branch_id from plan p join trips on trips.id=trip_id join drivers d on d.id=p.driver_id;
 get diagnostics added=row_count;
 return added;
end $$;
revoke all on function ksops_practice.extend_roster() from public,anon,authenticated;

create or replace view ksops_practice.upcoming_driver_duties as
select driver_id,to_char(starts_at at time zone 'Asia/Ho_Chi_Minh','DD/MM HH24:MI') as time_label,
 duties as task,note,sort_order from (
 select s.*,row_number() over(partition by driver_id order by starts_at,id) as sort_order
 from ksops_practice.driver_shifts s where ends_at>now() and attendance not in ('absent','leave')
) upcoming where sort_order<=5;
revoke all on ksops_practice.upcoming_driver_duties from public,anon,authenticated;
