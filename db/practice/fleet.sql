-- Runs only in the isolated practice schema. Use the application's local business day.
insert into organizations select * from public.organizations where id='KSO-TRANSPORT';
insert into branches(id,organization_id,code,name,branch_type,city,contact_phone,address)
select id,organization_id,code,name,branch_type,city,'0008'||lpad(row_number() over(order by id)::text,6,'0'),
       coalesce(address,name||', '||city)
from public.branches where organization_id='KSO-TRANSPORT' and status='active';
insert into ticket_routes select * from public.ticket_routes where status='active';

create temporary table people on commit drop as
select i, (array['Nguyễn','Lê','Hoàng','Trần','Đặng','Võ','Phạm','Vũ','Bùi','Dương','Đinh','Huỳnh','Đỗ','Lý','Phan','Hồ','Cao','Đoàn','Trịnh','Hà','Ngô','Mai','Tạ','Lâm','Đào','Tô','Trương','Quách','Lưu','Đàm','Lương'])[1+i%31]
||' '||(array['Minh','Thanh','Bảo','Ngọc','Quốc','Khánh','Gia','Thiên','Hải','Nhật','Hoài','Anh','Tường'])[1+i%13]
||' '||(array['An','Huy','Linh','Bình','Trung','Thu','Khang','Hà','Tâm','Như','Phúc','Sơn','Việt','Ngân','Phong','Vy','Nam','Duy','Châu','Long','Quân','Hiền','Trí','Thảo','Trang','Thành','Hưng','Tú','Thư'])[1+i%29] as name,
'000'||lpad((i*701%10000000)::text,7,'0') as phone,
'lh.'||(i*731+1031)||'@example.com' as email,
(10+i%184)||' '||(array['Võ Văn Ngân, Thủ Đức','Kinh Dương Vương, Bình Tân','Nguyễn Thái Học, Quận 1','Lê Văn Việt, Thủ Đức','Hồng Bàng, Quận 5'])[1+i%5]||', TP.HCM' as address,
('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid as uid
from generate_series(1,2400) i;

-- Each vehicle works one direction a day. Two drivers alternate after a round trip.
create temporary table plan on commit drop as
with lines(a,b,mins,back,price,km,slot) as (values
 ('SG','VT',150,155,140000,110,1),('SG','CT',225,230,180000,170,2),
 ('SG','PT',225,240,190000,195,3),('SG','DL',405,420,320000,310,4),
 ('SG','BMT',375,380,320000,350,5),('SG','RG',345,360,240000,250,6),
 ('SG','HT',450,465,300000,340,7),('SG','KL',420,435,280000,315,8),
 ('MDC','LD',460,465,335000,350,9)),
base as (
 select g, current_date+g as day,slot,km,period,side,4*(slot-1)+period*2+side+1 as bus,
 (g+32+side)%2=0 as outward, (slot+period)%5 as style,
 (case when period=0 then 320 else 1090 end +slot*25 + case when period=1 and slot>=7 then 65 else 0 end + (g+32)%3*5 + ((g+32+side)%2)*10) as dep,
 a,b,mins,back,price
 from lines cross join generate_series(-30, (date_trunc('month',current_date)+interval '2 months - 1 day')::date-current_date) g
 cross join generate_series(0,1) period cross join generate_series(0,1) side),
timed as (
 select *, (day+time '00:00'+dep*interval '1 minute')::timestamptz as start_at,
 'RT-'||case when outward then a||'-'||b else b||'-'||a end as route,
 case when slot in (2,6,7,8) then 'CN-BINH-TAN' else 'CN-THU-DUC' end as branch,
 '51B-'||(450+bus)||'.'||(10+bus) as plate,
 'NVTX-'||(1000+bus+36*((g+32)/2%2)) as driver,
 'TRP-'||to_char(day,'YYYYMMDD')||'-'||lpad(bus::text,2,'0') as code,
 (array['seated','limousine','sleeper','bunk','cabin'])[style+1] as layout,
 (array[4,3,3,3,2])[style+1] as cols,
 (array[  28,18,36,30,20])[style+1] as cap,
 (array['Ghế ngồi 28 chỗ','Limousine 18 ghế','Giường nằm 36 chỗ','Giường tầng 30 chỗ','Giường phòng 20 chỗ'])[style+1] as class
 from base)
select t.*,r.origin,r.destination,start_at+(case when outward then mins else back end)*interval '1 minute' as finish,
 (start_at-interval '40 min') as begin_shift,case when period=0 then 'Ca sáng' else 'Ca đêm' end as shift
from timed t join ticket_routes r on r.id=t.route;

create temporary table fleet on commit drop as
select bus as n,plate,branch,class,case when style<=1 then 'Xe 29 chỗ' else 'Xe giường nằm' end as kind,
 cap||' chỗ' as capacity,origin||' → '||destination as task, driver,km
from plan where g=0
union all
select i,'50F-'||(421+i)||'.'||(20+i),case when i<=40 then 'CN-BINH-TAN' when i<=44 then 'CN-THU-DUC'
 when i<=48 then 'KHO-SONG-THAN' when i<=52 then 'BX-MIEN-DONG' else 'XUONG-THU-DUC' end,
 case when i<=44 then 'Ford Transit' when i<=48 then 'Isuzu QKR' else 'Thaco Town' end,
 case when i<=44 then 'Xe 16 chỗ' when i<=48 then 'Xe hàng' else 'Xe 29 chỗ' end,
 case when i<=44 then '16 chỗ' when i<=48 then '2.500 kg' else '29 chỗ' end,
 case when i<=44 then 'Đón khách tại điểm hẹn' when i<=48 then 'Giao nhận hàng' when i<=52 then 'Phục vụ đoàn' else 'Kiểm tra định kỳ' end,
 'NVTX-'||(1036+i),80 from generate_series(37,56) i;

create temporary table crew on commit drop as
select f.*,p.*, 'NVTX-'||(1000+i) as driver_key,b.name as depot
from fleet f join people p on (n<=36 and i in(n,n+36)) or (n>36 and i=n+36)
join branches b on b.id=f.branch;

insert into vehicles(id,organization_id,name,vehicle_type,operational_status,depot,current_driver_name,current_assignment,
 next_milestone,odometer_km,service_remaining_km,readiness_percent,capacity_label,last_inspection,branch_id)
select plate,'KSO-TRANSPORT',class||' · '||plate,kind,
 case when n>52 then 'Bảo dưỡng' when exists(select from plan where bus=n and now() between start_at and finish)
 then 'Đang chạy' else 'Sẵn sàng' end,depot,name,task,
 case when n>52 then 'Nghiệm thu tại xưởng' else 'Kiểm tra dầu và lốp' end,53000+n*1947,
 case when n>52 then 0 else 900+n*135 end,case when n>52 then 70 else 93+n%8 end,capacity,
 to_char(current_date-2-n%14,'DD/MM/YYYY'),branch from crew where driver=driver_key;

insert into drivers(id,organization_id,full_name,availability,shift,shift_window,license_class,license_expiry,compliance_percent,
 hours_this_week,current_assignment,vehicle_id,home_base,phone,email,birth_date,address,license_number,branch_id)
select driver_key,'KSO-TRANSPORT',name,'Sẵn sàng','Linh hoạt','Theo lịch phân công',case when kind='Xe hàng' then 'C' else 'E' end,
 current_date+400+i*7,100,0,task,plate,depot,phone,email,date '1975-01-01'+(i*239%8400),address,'000000'||(410000+i),branch from crew;
insert into driver_documents(driver_id,document_name,verification_state,note,sort_order)
select id,label,'Hợp lệ',case when j=1 then license_class||' · '||license_number else 'Kỳ kiểm tra '||to_char(current_date-30,'MM/YYYY') end,j
from drivers cross join (values(1,'Giấy phép lái xe'),(2,'Giấy khám sức khỏe'),(3,'Tập huấn nghiệp vụ'),(4,'Hồ sơ nhân sự')) d(j,label);

create temporary table personnel on commit drop as
select uid,name,phone,email,branch,driver_key,'driver' as role,'Lái xe' as job,i from crew
union all
select uid,name,phone,email,(array['CN-THU-DUC','CN-BINH-TAN','BX-MIEN-DONG','KHO-SONG-THAN','XUONG-THU-DUC'])[1+i%5],null,
 (array['ticket_agent','dispatcher','accountant'])[1+i%3],
 (array['Nhân viên bán vé','Điều phối viên','Kế toán'])[1+i%3],i from people where i between 101 and 130;
insert into app_user_profiles(auth_user_id,email,display_name,phone,role,identity_provider)
select uid,email,name,phone,role,'email' from personnel;
insert into staff_members(user_id,branch_id,driver_id,job,phone,hired,enabled)
select uid,branch,driver_key,job,phone,current_date-400-i*6,true from personnel;

insert into driver_shifts(id,driver_id,shift,starts_at,ends_at,location,duties,note)
select 'CL-'||to_char(day,'YYYYMMDD')||lpad(bus::text,8,'0'),driver,shift,begin_shift,finish+interval '25 minutes',origin,origin||' → '||destination,
 'Nhận xe '||plate||case when km>=250 then ' · Nghỉ giữa chặng, kiểm tra hành lý tại bến' else ' · Đối chiếu danh sách khách' end
from plan;
insert into driver_shifts(id,driver_id,shift,starts_at,ends_at,location,duties,note)
select 'CL-'||to_char(day,'YYYYMMDD')||lpad(n::text,8,'0'),driver_key,case when n in(38,40,42,44) then 'Ca chiều' else 'Ca sáng' end,
 day+start_time,day+start_time+interval '8 hours',depot,task,'Nhận xe '||plate||' tại '||depot
from crew cross join (select distinct day from plan) days
cross join lateral (select case when n in(38,40,42,44) then time '15:00' when n<=44 then time '04:00' else time '07:00' end start_time) s
where n>36 and (day-current_date+35+n)%7<>0;
update driver_shifts set attendance='present',checked_in_at=starts_at,
 checked_out_at=case when ends_at<=now() then ends_at end,attendance_by=p.uid,attendance_updated_at=least(ends_at,now()),
 attendance_note='Chấm công tại điểm nhận xe' from personnel p where p.driver_key=driver_id and starts_at<=now();
update drivers d set hours_this_week=coalesce((select round(sum(extract(epoch from least(s.ends_at,now())-s.starts_at))/3600,1)
 from driver_shifts s where s.driver_id=d.id and s.starts_at between date_trunc('week',now()) and now()),0),
 availability=case when exists(select from driver_shifts s where s.driver_id=d.id and now() between starts_at and ends_at)
 then 'Đang làm việc' else 'Sẵn sàng' end;
insert into driver_schedules(driver_id,time_label,task,note,sort_order)
select driver_id,to_char(starts_at,'DD/MM HH24:MI'),duties,note,pos from
(select *,row_number() over(partition by driver_id order by starts_at) pos from driver_shifts where ends_at>now()) t where pos<=5;

insert into ticket_trips(id,route_id,service_date,departure_time,arrival_time,vehicle_display,service_class,pickup_point,
 dropoff_point,seat_capacity,ticket_price,status,seat_layout,crew_shift_id,crew_vehicle_id,published_at,branch_id,
 accepted_at,departed_at,finished_at,settled_at,final_km,created_at)
select code,route,day,start_at::time,finish::time,plate,class,origin,destination,cap,price+style*10000,
 case when finish<=now() then 'completed' when start_at<=now() then 'departed'
 when begin_shift<=now() then 'boarding' else 'scheduled' end,layout,'CL-'||to_char(day,'YYYYMMDD')||lpad(bus::text,8,'0'),plate,start_at-interval '60 days',branch,
 case when begin_shift<=now() then begin_shift end,case when start_at<=now() then start_at end,
 case when finish<=now() then finish end,case when finish+interval '20 min'<=now() then finish+interval '20 min' end,
 case when finish<=now() then km end,start_at-interval '61 days' from plan;
insert into service_calendar(route_id,service_date,departure,source_url,trip_id)
select route,day,start_at::time,'/quan-tri/van-hanh?chuyen='||code,code from plan;
