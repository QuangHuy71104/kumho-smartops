-- KSOps migration 0028: keep archived trips outside the public timetable's unique schedule.
BEGIN;

ALTER TABLE public.ticket_trips DROP CONSTRAINT ticket_trips_route_id_service_date_departure_time_key;

CREATE UNIQUE INDEX ticket_trips_published_schedule_idx
  ON public.ticket_trips (route_id, service_date, departure_time)
  WHERE published_at IS NOT NULL AND status <> 'cancelled';

COMMIT;
