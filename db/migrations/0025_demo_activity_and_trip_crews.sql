-- KSOps migration 0025: scheduled demo activity and crew-backed departures.
BEGIN;

ALTER TABLE public.ticket_trips
  ADD COLUMN crew_shift_id varchar(32) REFERENCES public.driver_shifts(id),
  ADD COLUMN crew_vehicle_id varchar(20) REFERENCES public.vehicles(id),
  ADD CONSTRAINT ticket_trips_crew_pair CHECK ((crew_shift_id IS NULL) = (crew_vehicle_id IS NULL));

CREATE FUNCTION public.ticket_trip_crew_available(trip public.ticket_trips) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$
  SELECT trip.crew_shift_id IS NULL OR EXISTS (
    SELECT FROM public.driver_shifts shift
    JOIN public.drivers driver ON driver.id = shift.driver_id AND driver.organization_id = 'KSO-TRANSPORT'
    JOIN public.vehicles vehicle ON vehicle.id = trip.crew_vehicle_id AND vehicle.organization_id = driver.organization_id
    WHERE shift.id = trip.crew_shift_id
      AND shift.attendance NOT IN ('leave', 'absent')
      AND driver.availability IN ('Sẵn sàng', 'Đang làm việc')
      AND driver.license_expiry >= trip.service_date + (trip.arrival_time < trip.departure_time)::int
      AND vehicle.operational_status <> 'Bảo dưỡng'
      AND shift.starts_at <= (trip.service_date + trip.departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'
      AND shift.ends_at >= (trip.service_date + trip.arrival_time
        + CASE WHEN trip.arrival_time < trip.departure_time THEN interval '1 day' ELSE interval '0' END)
        AT TIME ZONE 'Asia/Ho_Chi_Minh'
  )
$$;
REVOKE ALL ON FUNCTION public.ticket_trip_crew_available(public.ticket_trips) FROM PUBLIC, anon, authenticated;

CREATE TABLE public.demo_web_bookings (
  id varchar(24) PRIMARY KEY,
  customer_id varchar(24) NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  route_id varchar(24) NOT NULL REFERENCES public.ticket_routes(id),
  trip_date date NOT NULL,
  departure time NOT NULL,
  passenger_count smallint NOT NULL CHECK (passenger_count BETWEEN 1 AND 4),
  sample_total bigint NOT NULL CHECK (sample_total >= 0),
  status varchar(24) NOT NULL CHECK (status IN ('Chờ thanh toán', 'Đã xác nhận', 'Đã hủy')),
  created_at timestamptz NOT NULL
);
CREATE INDEX demo_web_bookings_created_idx ON public.demo_web_bookings (created_at DESC);
CREATE INDEX demo_web_bookings_customer_idx ON public.demo_web_bookings (customer_id);
ALTER TABLE public.demo_web_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_web_bookings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.demo_web_bookings FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.refresh_demo_web_bookings(as_of timestamptz DEFAULT statement_timestamp()) RETURNS integer
LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
DECLARE
  local_now timestamp := as_of AT TIME ZONE 'Asia/Ho_Chi_Minh';
  inserted integer;
BEGIN
  WITH profiles AS (
    SELECT id, row_number() OVER (ORDER BY id) - 1 AS position, count(*) OVER () AS roster_size
    FROM public.customers
    WHERE organization_id = 'KSO-TRANSPORT' AND auth_user_id IS NULL AND id ~ '^KH-DEMO-[0-9]{4}$'
  ), days AS (
    SELECT (local_now::date - offset_days) AS day
    FROM generate_series(0, 6) offset_days
  ), slots AS (
    SELECT day, slot,
      day + time '07:10' + make_interval(mins => (slot - 1) * 67 + (extract(doy FROM day)::int % 29)) AS placed_at
    FROM days CROSS JOIN LATERAL generate_series(1, 8 + extract(dow FROM day)::int % 5) slot
  ), trip_samples AS MATERIALIZED (
    -- The sample activity uses the timetable as a reference, including when no one has opened the site recently.
    SELECT DISTINCT ON (trip.route_id, trip.departure_time) trip.route_id, trip.departure_time, trip.ticket_price
    FROM public.ticket_trips trip JOIN public.ticket_routes route ON route.id = trip.route_id
    WHERE route.status = 'active' AND trip.status <> 'cancelled'
      AND trip.service_date BETWEEN local_now::date - 21 AND local_now::date + 6
    ORDER BY trip.route_id, trip.departure_time, trip.service_date DESC
  ), route_fallbacks AS (
    SELECT route.id AS route_id, time '09:00' AS departure_time, 200000::bigint AS ticket_price
    FROM public.ticket_routes route WHERE route.status = 'active'
      AND NOT EXISTS (SELECT FROM trip_samples trip WHERE trip.route_id = route.id)
  ), candidates AS MATERIALIZED (
    SELECT * FROM trip_samples UNION ALL SELECT * FROM route_fallbacks
  )
  INSERT INTO public.demo_web_bookings
    (id, customer_id, route_id, trip_date, departure, passenger_count, sample_total, status, created_at)
  SELECT 'WEB-' || to_char(slot.day, 'YYMMDD') || '-' || lpad(slot.slot::text, 2, '0'), profile.id,
    sample.route_id, slot.day + 1 + slot.slot % 3, sample.departure_time,
    1 + slot.slot % 4, sample.ticket_price * (1 + slot.slot % 4),
    CASE WHEN slot.slot % 9 = 0 THEN 'Đã hủy' WHEN slot.slot % 3 = 0 THEN 'Chờ thanh toán' ELSE 'Đã xác nhận' END,
    slot.placed_at AT TIME ZONE 'Asia/Ho_Chi_Minh'
  FROM slots slot
  JOIN profiles profile ON profile.position = mod(((slot.day - date '2000-01-01')::bigint * 13 + slot.slot), profile.roster_size)
  CROSS JOIN LATERAL (
    SELECT route_id, departure_time, ticket_price FROM candidates
    ORDER BY md5(route_id || departure_time::text || slot.placed_at::text) LIMIT 1
  ) sample
  WHERE slot.placed_at <= local_now
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END
$$;
REVOKE ALL ON FUNCTION public.refresh_demo_web_bookings(timestamptz) FROM PUBLIC, anon, authenticated;

DO $cron_setup$
BEGIN
  IF EXISTS (SELECT FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('ksops-demo-web-bookings', '*/15 * * * *', 'SELECT public.refresh_demo_web_bookings()');
  END IF;
EXCEPTION WHEN insufficient_privilege OR undefined_function OR invalid_schema_name THEN
  RAISE NOTICE 'Database cron unavailable for demo website activity.';
END
$cron_setup$;

COMMIT;
