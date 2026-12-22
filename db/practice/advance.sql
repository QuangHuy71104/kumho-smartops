-- Advance the isolated scenario on entry. No scheduler or external API is involved.
create or replace function ksops_practice.advance_clock() returns void
language plpgsql security invoker set search_path=ksops_practice,pg_catalog set timezone='Asia/Ho_Chi_Minh'
as $clock$
begin
 if not pg_try_advisory_xact_lock(672142) then return; end if;
 update driver_shifts s set attendance='present',checked_in_at=starts_at,
   checked_out_at=case when ends_at<=now() then ends_at end,
   attendance_updated_at=least(now(),ends_at),attendance_by=m.user_id,attendance_note='Chấm công tại điểm nhận xe'
 from staff_members m where m.driver_id=s.driver_id and s.starts_at<=now()
 and (s.attendance='pending' or (s.attendance='present' and s.checked_out_at is null and s.ends_at<=now()));

 update drivers d set availability=case when exists(select from driver_shifts s where s.driver_id=d.id
   and s.attendance='present' and now() between s.starts_at and s.ends_at) then 'Đang làm việc' else 'Sẵn sàng' end,
   hours_this_week=coalesce((select round(sum(extract(epoch from least(s.ends_at,now())-s.starts_at))/3600,1)
   from driver_shifts s where s.driver_id=d.id and s.attendance='present' and s.starts_at between date_trunc('week',now()) and now()),0)
 where d.availability in ('Đang làm việc','Sẵn sàng');

 with times as (
   select t.id,s.starts_at as opened,s.starts_at+interval '40 minutes' as dep,s.ends_at-interval '25 minutes' as arrival
   from ticket_trips t join driver_shifts s on t.crew_shift_id=s.id
   where t.status in ('scheduled','boarding','departed') and s.attendance not in ('leave','absent') and s.starts_at<=now()
   and (t.status='departed' or (ticket_trip_crew_available(t)
    and exists(select from staff_members m where m.driver_id=s.driver_id and m.enabled)))
 )
 update ticket_trips t set accepted_at=x.opened,departed_at=case when x.dep<=now() then x.dep end,
   finished_at=case when x.arrival<=now() then x.arrival end,
   status=case when x.arrival<=now() then 'completed' when x.dep<=now() then 'departed' else 'boarding' end
 from times x where x.id=t.id;
 with expired as (
   update ticket_bookings b set status='Đã hủy',updated_at=now() from ticket_trips t
   where t.id=b.trip_id and t.departed_at is not null and b.payment_status='Chưa thanh toán'
   and b.status='Đã giữ chỗ' returning b.id,b.customer_order_id
 ), released as (
   delete from trip_reserved_seats s using expired e where s.booking_id=e.id
 )
 update passenger_booking_orders o set status='Đã hủy' from expired e where o.id=e.customer_order_id;
 update dispatch_tasks a set used_capacity=(select count(*) from trip_reserved_seats where trip_id=t.id),status=case when t.status='departed' then 'Đang chạy'
   when t.status='completed' then 'Hoàn tất' else 'Sẵn sàng' end
 from ticket_trips t where a.id='DP-'||t.id and a.status<>'Hoàn tất' and t.status<>'cancelled';
 update vehicles v set operational_status=case when exists(select from ticket_trips t where t.crew_vehicle_id=v.id
   and t.status='departed') then 'Đang chạy' else 'Sẵn sàng' end where v.operational_status<>'Bảo dưỡng';
 update ticket_bookings set shuttle_status='Đã đón' where pickup_at<=now() and shuttle_status='Đã liên hệ';
 update booking_seats s set checked_in_at=t.departed_at-interval '12 minutes',checked_in_by=m.user_id
 from ticket_bookings b join ticket_trips t on t.id=b.trip_id join driver_shifts d on d.id=t.crew_shift_id
 join staff_members m on m.driver_id=d.driver_id where b.id=s.booking_id and s.checked_in_at is null
 and t.departed_at is not null and b.status='Đã giữ chỗ' and b.payment_status='Đã thanh toán';
end $clock$;
revoke all on function ksops_practice.advance_clock() from public,anon,authenticated;
