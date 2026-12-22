-- Pair the two directions by departure window. Every coach returns the following day;
-- two drivers alternate round trips. Generate duties only on dates in the source calendar.
create unique index if not exists roster_cycle_phase_slot on ksops_practice.roster_cycle(phase,slot);
with windows(n,outbound,inbound) as (values
 (0,time '09:00',time '09:00'),(1,time '14:00',time '12:30'),
 (2,time '21:30',time '21:00'),(3,time '22:00',time '22:15'),
 (4,time '22:15',time '22:30'),(5,time '22:30',time '22:45')
), shifts as (
 select c.*,81+n*2+(slot-33) as coach,
  case when c.route_id='RT-MDC-LD' then outbound else inbound end as dep
 from ksops_practice.roster_cycle c cross join windows where c.slot in(33,34)
)
insert into ksops_practice.roster_cycle(phase,start_day,slot,route_id,departure_time,arrival_time,service_class,
 pickup_point,dropoff_point,seat_capacity,ticket_price,seat_layout,branch_id,vehicle,driver,shift,note)
select phase,start_day,coach,route_id,dep,dep+(arrival_time-departure_time),service_class,
 pickup_point,dropoff_point,seat_capacity,ticket_price,seat_layout,branch_id,'51F-8'||coach||'.20',
 'NVTX-LD'||(2000+coach+case when right(driver,4)::int>1036 then 100 else 0 end),
 case when dep<time '12:00' then 'Ca sáng' when dep<time '18:00' then 'Ca chiều' else 'Ca đêm' end,
 'Nhận xe tại bến trước giờ chạy 40 phút' from shifts on conflict(phase,slot) do nothing;

insert into ksops_practice.vehicles(id,organization_id,name,vehicle_type,operational_status,depot,current_driver_name,
 current_assignment,next_milestone,odometer_km,service_remaining_km,readiness_percent,capacity_label,last_inspection,branch_id)
select distinct on(c.vehicle) c.vehicle,'KSO-TRANSPORT',c.service_class||' · '||c.vehicle,'Xe giường nằm','Sẵn sàng',
 b.name,'Theo lịch phân công','TP.HCM ↔ Buôn Ma Thuột','Kiểm tra định kỳ',52000+c.slot*123,2600+c.slot*8,
 98,c.seat_capacity||' chỗ',to_char(current_date-7,'DD/MM/YYYY'),c.branch_id
from ksops_practice.roster_cycle c join ksops_practice.branches b on b.id=c.branch_id where c.slot>=81
on conflict(id) do nothing;

with crew as (
 select distinct driver,vehicle,branch_id,right(driver,4)::integer as n from ksops_practice.roster_cycle where slot>=81
)
insert into ksops_practice.drivers(id,organization_id,full_name,availability,shift,shift_window,license_class,license_expiry,
 compliance_percent,hours_this_week,current_assignment,vehicle_id,home_base,phone,email,birth_date,address,license_number,branch_id)
select driver,'KSO-TRANSPORT',(array['Trần','Nguyễn','Phạm','Đỗ','Lê','Huỳnh','Bùi'])[1+n%7]||' '||
 (array['Hoàng Sơn','Minh Hải','Đức Minh','Quốc Duy','Nhật Hào','Thanh Phong','Gia Hưng','Anh Tuấn','Đăng Khoa'])[1+n%9],
 'Sẵn sàng','Linh hoạt','Theo lịch phân công','E',current_date+1000+n%500,100,0,'TP.HCM ↔ Buôn Ma Thuột',vehicle,b.name,
 '000950'||n,'tx.ld.'||n||'@example.com',date '1977-01-01'+n*2,(15+n%90)||' Đường số 4, TP. Thủ Đức',
 '00000095'||n,c.branch_id from crew c join ksops_practice.branches b on b.id=c.branch_id on conflict(id) do nothing;

insert into ksops_practice.app_user_profiles(auth_user_id,email,display_name,phone,role,identity_provider)
select ('00000000-0000-4000-8002-'||lpad(right(id,4),12,'0'))::uuid,email,full_name,phone,'driver','email'
from ksops_practice.drivers where id like 'NVTX-LD%' on conflict(auth_user_id) do nothing;
insert into ksops_practice.staff_members(user_id,branch_id,driver_id,job,phone,hired,enabled)
select p.auth_user_id,d.branch_id,d.id,'Lái xe',d.phone,current_date-365,true from ksops_practice.drivers d
join ksops_practice.app_user_profiles p on p.email=d.email where d.id like 'NVTX-LD%' on conflict(user_id) do nothing;
insert into ksops_practice.driver_documents(driver_id,document_name,verification_state,note,sort_order)
select d.id,x.document_name,x.verification_state,case when x.sort_order=1 then d.license_class||' · '||d.license_number else x.note end,x.sort_order
from ksops_practice.drivers d cross join ksops_practice.driver_documents x where x.driver_id='NVTX-1033' and d.id like 'NVTX-LD%'
on conflict(driver_id,document_name) do nothing;
