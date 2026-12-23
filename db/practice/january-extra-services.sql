-- Presentation database only. Keep confirmed rosters, cancellations and manual substitutions intact.
begin;
set local timezone = 'Asia/Ho_Chi_Minh';
select pg_advisory_xact_lock(672142);

-- One extra departure in each direction for each of the nine corridors.
-- The 12-day cycle already alternates terminals, drivers and weekday departure times.
create temporary table january_plan on commit drop as
with services as (
 select r.*, date '2026-12-24'+i as day, 37+(r.slot/4)*2+(r.slot-1)%4 as n,
    case when slot<=14 then interval '8 hours' when slot>=33 then interval '6 hours'
         else interval '4 hours 30 minutes' end as delay
 from generate_series(0,date '2027-01-31'-date '2026-12-24') i
 join ksops_practice.roster_cycle r on r.phase=i%12 and r.slot<=34 and r.slot%4 in (1,2)
)
select *, '53B-'||substr(vehicle,5) as bus, 'NVTX-J'||right(driver,4) as operator_id,
 day+departure_time+delay as dep, day+(arrival_time<departure_time)::int+arrival_time+delay as arr,
 'TRP-TH-'||to_char(day,'YYYYMMDD')||'-'||n as trip_id,
 'CL-'||to_char(day,'YYYYMMDD')||lpad(n::text,8,'0') as shift_id
from services where day+departure_time+delay-interval '40 minutes'>localtimestamp;

insert into public.vehicles(id,organization_id,name,vehicle_type,operational_status,depot,current_driver_name,
 current_assignment,next_milestone,odometer_km,service_remaining_km,readiness_percent,capacity_label,last_inspection,branch_id)
select distinct p.bus,v.organization_id,replace(v.name,v.id,p.bus),v.vehicle_type,'Sẵn sàng',v.depot,
 'Theo lịch phân công',v.current_assignment,v.next_milestone,v.odometer_km+p.n,3800+p.n*17,
 v.readiness_percent,v.capacity_label,v.last_inspection,v.branch_id
from january_plan p join public.vehicles v on v.id=p.vehicle
on conflict(id) do nothing;

insert into public.drivers(id,organization_id,full_name,availability,shift,shift_window,license_class,license_expiry,
 compliance_percent,hours_this_week,current_assignment,vehicle_id,home_base,phone,email,birth_date,address,license_number,branch_id)
select distinct p.operator_id,d.organization_id,
 (array['Nguyễn','Trần','Lê','Phan','Võ','Lưu','Trịnh'])[1+right(d.id,4)::int%7]||' '||
 (array['Đức Tín','Minh Trí','Thành Đạt','Gia Bình','Trọng Phúc','Hữu Nghị','Đình Huy','Thanh Liêm','Tuấn Anh','Hải Sơn','Chí Hiếu'])[1+right(d.id,4)::int%11],
 'Sẵn sàng','Ca chiều','Theo lịch tháng','E',d.license_expiry,100,0,d.current_assignment,p.bus,d.home_base,
 '000940'||right(d.id,4),'tx.jan.'||right(d.id,4)||'@example.com',d.birth_date,d.address,
 '00000094'||right(d.id,4),p.branch_id
from january_plan p join public.drivers d on d.id=p.driver
on conflict(id) do nothing;

insert into public.driver_documents(driver_id,document_name,verification_state,note,sort_order)
select distinct p.operator_id,x.document_name,x.verification_state,
 case when x.document_name='Giấy phép lái xe' then 'E · '||d.license_number else x.note end,x.sort_order
from january_plan p join public.driver_documents x on x.driver_id=p.driver
join public.drivers d on d.id=p.operator_id
on conflict(driver_id,document_name) do nothing;

delete from january_plan p where exists(select from public.ticket_trips where id=p.trip_id);
insert into public.driver_shifts(id,driver_id,shift,starts_at,ends_at,location,duties,note)
select shift_id,operator_id,'Ca chiều',dep-interval '40 minutes',arr+interval '25 minutes',
 pickup_point,pickup_point||' → '||dropoff_point,'Nhận xe '||bus||' · Đối chiếu danh sách khách'
from january_plan;

insert into public.ticket_trips(id,route_id,service_date,departure_time,arrival_time,vehicle_display,service_class,pickup_point,
 dropoff_point,seat_capacity,ticket_price,seat_layout,crew_shift_id,crew_vehicle_id,published_at,branch_id,status)
select trip_id,route_id,day,dep::time,arr::time,bus,service_class,pickup_point,dropoff_point,
 seat_capacity,ticket_price,seat_layout,shift_id,bus,now(),branch_id,'scheduled' from january_plan;

insert into public.service_calendar(route_id,service_date,departure,source_url,trip_id)
select route_id,day,dep::time,'/ve-xe/chuyen/'||trip_id,trip_id from january_plan;

insert into public.dispatch_tasks(id,organization_id,service_date,shift,time_range,dispatch_type,route_code,origin,destination,
 vehicle_id,driver_id,vehicle_display,driver_display,capacity_label,used_capacity,total_capacity,capacity_unit,status,risk_level,note,branch_id)
select 'DP-'||trip_id,d.organization_id,day,'Ca chiều',to_char(dep,'HH24:MI')||' – '||to_char(arr,'HH24:MI'),
 'Chuyến cố định',route_id,pickup_point,dropoff_point,bus,d.id,bus,d.full_name,seat_capacity||' chỗ',0,seat_capacity,
 'ghế','Sẵn sàng','Ổn định','Nhận xe trước 40 phút · '||trip_id,p.branch_id
from january_plan p join public.drivers d on d.id=p.operator_id;

do $$
begin
 if exists (
  select from january_plan p join public.ticket_trips t on t.id=p.trip_id
  join public.drivers d on d.id=p.operator_id join public.vehicles v on v.id=p.bus
  where not public.ticket_trip_crew_available(t) or d.branch_id<>p.branch_id or v.branch_id<>p.branch_id
    or d.license_class<>'E' or not exists(select from public.ticket_routes r where r.id=t.route_id and r.status='active')
    or exists(select from public.driver_shifts s where s.driver_id=p.operator_id and s.id<>p.shift_id
      and s.starts_at<p.arr+interval '12 hours 25 minutes' and s.ends_at>p.dep-interval '12 hours 40 minutes')
    or exists(select from public.ticket_trips a where a.crew_vehicle_id=p.bus and a.id<>t.id and a.status<>'cancelled'
      and (a.service_date+a.departure_time,a.service_date+(a.arrival_time<a.departure_time)::int+a.arrival_time)
      overlaps (p.dep,p.arr))
 ) then raise exception 'January assignment conflict'; end if;
end $$;
commit;
