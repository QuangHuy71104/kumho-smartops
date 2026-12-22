-- The caller rolls this scenario back before committing the actual timetable.
do $$
declare trip_key text; original text; relief text; duty_id text;
begin
 select t.id,s.driver_id,r.id,s.id into strict trip_key,original,relief,duty_id
 from ksops_practice.ticket_trips t join ksops_practice.driver_shifts s on s.id=t.crew_shift_id
 cross join lateral ksops_practice.relief_drivers(t.id) r where t.service_date=current_date+2 and s.attendance='pending'
 limit 1;
 if not ksops_practice.change_roster(trip_key,original,'pending',null) then raise exception 'Release failed'; end if;
 if ksops_practice.change_roster(trip_key,original,'pending',relief) then raise exception 'Accepted stale assignment'; end if;
 perform ksops_practice.extend_roster();
 perform ksops_practice.advance_clock();
 if exists(select from ksops_practice.ticket_trips t where t.id=trip_key and ksops_practice.ticket_trip_crew_available(t))
 then raise exception 'Released crew remained available'; end if;
 if not ksops_practice.change_roster(trip_key,original,'leave',relief) then raise exception 'Relief assignment failed'; end if;
 perform ksops_practice.extend_roster();
 if not exists(select from ksops_practice.driver_shifts s join ksops_practice.dispatch_tasks a on a.driver_id=s.driver_id
  where s.id=duty_id and s.driver_id=relief and s.attendance='pending' and a.id='DP-'||trip_key)
 then raise exception 'Relief assignment was lost'; end if;
end $$;
