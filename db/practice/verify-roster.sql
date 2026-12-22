do $$ begin
 if exists(select from generate_series(0,59) n
  left join ksops_practice.ticket_trips t on t.service_date=current_date+n
  group by n having count(t.id)<44 or count(distinct t.route_id)<18)
 then raise exception 'Incomplete daily timetable'; end if;
 if exists(select from ksops_practice.ticket_trips t
  left join ksops_practice.dispatch_tasks a on a.id='DP-'||t.id
  left join ksops_practice.driver_shifts s on s.id=t.crew_shift_id
  left join ksops_practice.service_calendar c on c.trip_id=t.id
  where t.service_date between current_date and current_date+59
  and (s.id is null or c.id is null or a.id is null or a.vehicle_id is distinct from t.crew_vehicle_id
   or (t.status in ('scheduled','boarding','departed') and
     (not ksops_practice.ticket_trip_crew_available(t) or a.driver_id is distinct from s.driver_id
      or not exists(select from ksops_practice.staff_members m where m.driver_id=s.driver_id and m.enabled)))))
 then raise exception 'Inconsistent crew, calendar or dispatch'; end if;
 if exists(select from public.service_calendar c where c.trip_id is null
  and c.service_date between current_date and current_date+59
  and not exists(select from ksops_practice.ticket_trips t where (t.route_id,t.service_date,t.departure_time)
   =(c.route_id,c.service_date,c.departure)))
 then raise exception 'A reference departure has no corresponding practice trip'; end if;
 if exists(select from (
  select starts_at,lag(ends_at) over(partition by driver_id order by starts_at,id) as previous_end
  from ksops_practice.driver_shifts where attendance not in ('leave','absent') and ends_at>=current_date-1
 ) duties where starts_at<previous_end+interval '10 hours')
 then raise exception 'Overlapping or insufficiently separated duties'; end if;
 if exists(select from (
  select s.starts_at,lag(s.ends_at) over w as previous_end,t.pickup_point,lag(t.dropoff_point) over w as previous_stop
  from ksops_practice.ticket_trips t join ksops_practice.driver_shifts s on s.id=t.crew_shift_id
  where t.service_date>=current_date-1 window w as(partition by t.crew_vehicle_id order by s.starts_at,t.id)
 ) legs where starts_at<previous_end or pickup_point<>previous_stop)
 then raise exception 'Overlapping or disconnected coach assignments'; end if;
 if ksops_practice.extend_roster()<>0 then raise exception 'Roster creation was not idempotent'; end if;
end $$;
