create or replace function ksops_practice.relief_drivers(trip_key text)
returns table(id varchar, name varchar)
language sql stable security invoker set search_path=ksops_practice,pg_catalog as $$
 select d.id,d.full_name from ticket_trips t join driver_shifts duty on duty.id=t.crew_shift_id
 join drivers d on d.branch_id=t.branch_id
 join staff_members m on m.driver_id=d.id and m.enabled
 where t.id=trip_key and t.status='scheduled' and duty.starts_at>now()
 and (d.id<>duty.driver_id or duty.attendance='leave')
 and d.availability in ('Sẵn sàng','Đang làm việc') and d.license_class='E'
 and d.license_expiry>=(duty.ends_at at time zone 'Asia/Ho_Chi_Minh')::date
 and not exists(select from driver_shifts s where s.driver_id=d.id and s.id<>duty.id
  and s.attendance not in ('absent','leave') and s.starts_at<duty.ends_at+interval '12 hours'
  and s.ends_at>duty.starts_at-interval '12 hours')
 -- A late change at the end of the visible horizon must leave room for tomorrow's rotation.
 and not exists(select from roster_cycle c
  where mod(t.service_date+1-c.start_day,12)=c.phase
  and (d.id=c.driver or (d.id='NVTX-TR'||right(c.driver,4) and c.slot in(1,2,5,6,9,10,13,14)))
  and not exists(select from ticket_trips planned where planned.service_date=t.service_date+1)
  and ((t.service_date+1+c.departure_time+
    case when d.id=c.driver then interval '0' else interval '5 hours' end) at time zone 'Asia/Ho_Chi_Minh')
    -interval '40 minutes'<duty.ends_at+interval '12 hours')
 order by d.full_name,d.id
$$;

create or replace function ksops_practice.change_roster(trip_key text,expected_driver text,expected_attendance text,replacement text)
returns boolean language plpgsql security invoker set search_path=ksops_practice,pg_catalog as $$
declare duty driver_shifts%rowtype; display_name text;
begin
 perform pg_advisory_xact_lock(672142);
 select s.* into duty from ticket_trips t join driver_shifts s on s.id=t.crew_shift_id
 where t.id=trip_key and t.status='scheduled' and s.starts_at>now() for update of t,s;
 if not found or duty.driver_id<>expected_driver or duty.attendance<>expected_attendance
  or duty.attendance not in ('pending','leave') then return false; end if;
 if replacement is null then
  if duty.attendance='leave' then return false; end if;
  update driver_shifts set attendance='leave',attendance_note='Điều phối đã gỡ phân công',attendance_updated_at=now(),updated_at=now() where id=duty.id;
 else
  select name into display_name from relief_drivers(trip_key) where id=replacement;
  if not found then return false; end if;
  update driver_shifts set driver_id=replacement,attendance='pending',attendance_note='',attendance_updated_at=now(),updated_at=now() where id=duty.id;
 end if;
 update dispatch_tasks set driver_id=replacement,driver_display=coalesce(display_name,'Chờ bố trí tài xế'),updated_at=now() where id='DP-'||trip_key;
 return true;
end $$;
revoke all on function ksops_practice.relief_drivers(text),ksops_practice.change_roster(text,text,text,text) from public,anon,authenticated;
