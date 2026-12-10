-- KSOps migration 0026: place scheduled holds in the passenger booking ledger and inventory.
BEGIN;

ALTER TABLE public.passenger_booking_orders
  ALTER COLUMN auth_user_id DROP NOT NULL,
  ADD COLUMN automatic_slot varchar(16),
  ADD COLUMN hold_expires_at timestamptz,
  ADD COLUMN hold_expired_at timestamptz,
  ADD CONSTRAINT passenger_orders_owner_or_scheduler CHECK (
    (auth_user_id IS NOT NULL AND automatic_slot IS NULL AND hold_expires_at IS NULL AND hold_expired_at IS NULL)
    OR (auth_user_id IS NULL AND automatic_slot IS NOT NULL AND hold_expires_at IS NOT NULL
        AND (hold_expired_at IS NULL OR hold_expired_at >= hold_expires_at))
  );
CREATE UNIQUE INDEX passenger_orders_automatic_slot_idx
  ON public.passenger_booking_orders (automatic_slot) WHERE automatic_slot IS NOT NULL;
CREATE INDEX passenger_orders_expiring_hold_idx
  ON public.passenger_booking_orders (hold_expires_at) WHERE automatic_slot IS NOT NULL AND status = 'Chờ thanh toán';

CREATE FUNCTION public.release_expired_automatic_bookings(as_of timestamptz) RETURNS integer
LANGUAGE sql SET search_path = public, pg_temp
AS $$
  WITH expired AS MATERIALIZED (
    SELECT orders.id
    FROM public.passenger_booking_orders orders
    WHERE orders.automatic_slot IS NOT NULL AND orders.status = 'Chờ thanh toán' AND orders.hold_expires_at <= as_of
    ORDER BY orders.hold_expires_at, orders.id
    FOR UPDATE SKIP LOCKED
  ), cancelled AS (
    UPDATE public.ticket_bookings booking SET status = 'Đã hủy', updated_at = as_of
    FROM expired WHERE booking.customer_order_id = expired.id
      AND booking.status = 'Đã giữ chỗ' AND booking.payment_status = 'Chưa thanh toán'
    RETURNING booking.id, booking.customer_order_id
  ), released AS (
    DELETE FROM public.trip_reserved_seats hold USING cancelled WHERE hold.booking_id = cancelled.id
  ), updated AS (
    UPDATE public.passenger_booking_orders orders
       SET status = 'Đã hủy', hold_expired_at = as_of, updated_at = as_of
     WHERE orders.id IN (SELECT customer_order_id FROM cancelled)
     RETURNING orders.id
  )
  SELECT count(*)::int FROM updated
$$;

CREATE FUNCTION public.refresh_automatic_web_bookings(as_of timestamptz DEFAULT statement_timestamp()) RETURNS integer
LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
DECLARE
  local_day date := (as_of AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  contact_count integer;
  customer public.customers%rowtype;
  trip record;
  slot_number integer;
  slot_key text;
  new_order_id varchar(32);
  new_booking_id varchar(32);
  chosen_seat varchar(8);
  inserted integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('ksops-automatic-web-bookings')) THEN RETURN 0; END IF;
  PERFORM public.release_expired_automatic_bookings(as_of);

  SELECT count(*)::int INTO contact_count FROM public.customers profile
  WHERE profile.organization_id = 'KSO-TRANSPORT' AND profile.auth_user_id IS NULL
    AND profile.id ~ '^KH-DEMO-[0-9]{4}$' AND profile.contact_phone ~ '^1(415|312|617)55501[0-9]{2}$'
    AND profile.contact_email ~ '^[a-z0-9.-]+@example\.(com|net|org)$';
  IF contact_count = 0 THEN RETURN 0; END IF;

  FOR slot_number IN 1..(8 + extract(dow FROM local_day)::int % 5) LOOP
    EXIT WHEN (local_day + time '07:10' + make_interval(mins => (slot_number - 1) * 67
      + extract(doy FROM local_day)::int % 29)) AT TIME ZONE 'Asia/Ho_Chi_Minh' > as_of;
    slot_key := to_char(local_day, 'YYYYMMDD') || '-' || lpad(slot_number::text, 2, '0');
    CONTINUE WHEN EXISTS (SELECT FROM public.passenger_booking_orders WHERE automatic_slot = slot_key);

    SELECT profile.* INTO customer FROM public.customers profile
    WHERE profile.organization_id = 'KSO-TRANSPORT' AND profile.auth_user_id IS NULL
      AND profile.id ~ '^KH-DEMO-[0-9]{4}$' AND profile.contact_phone ~ '^1(415|312|617)55501[0-9]{2}$'
      AND profile.contact_email ~ '^[a-z0-9.-]+@example\.(com|net|org)$'
    ORDER BY profile.id LIMIT 1 OFFSET mod((local_day - date '2000-01-01') * 13 + slot_number, contact_count);
    CONTINUE WHEN NOT FOUND;

    -- These positions exist on every supported layout with at least twelve seats.
    -- The checkout and this job lock the same trip row before reserving any seat.
    SELECT service.id, service.service_date, service.departure_time, service.ticket_price, service.seat_capacity,
           route.origin || ' → ' || route.destination AS label
      INTO trip
    FROM public.ticket_trips service
    JOIN public.ticket_routes route ON route.id = service.route_id AND route.status = 'active'
    CROSS JOIN LATERAL (
      SELECT positions.seat_code FROM unnest(ARRAY['A01','B01','A02','B02','A03','B03']) AS positions(seat_code)
      WHERE NOT EXISTS (SELECT FROM public.trip_reserved_seats hold
        WHERE hold.trip_id = service.id AND hold.seat_code = positions.seat_code)
      ORDER BY md5(positions.seat_code || slot_key) LIMIT 1
    ) chosen
    WHERE service.status = 'scheduled'
      AND service.service_date BETWEEN local_day + 1 AND local_day + 4
      AND (service.service_date + service.departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' > as_of + interval '2 hours'
      AND public.ticket_trip_crew_available(service)
      AND service.seat_capacity >= 12
      AND (SELECT count(*) FROM public.trip_reserved_seats hold WHERE hold.trip_id = service.id)
          < service.seat_capacity - greatest(4, ceil(service.seat_capacity / 4.0))
      AND NOT EXISTS (
        SELECT FROM public.ticket_bookings booking
        JOIN public.passenger_booking_orders orders ON orders.id = booking.customer_order_id
        WHERE booking.trip_id = service.id AND booking.status = 'Đã giữ chỗ' AND orders.automatic_slot IS NOT NULL
      )
    ORDER BY md5(service.id || slot_key)
    LIMIT 1 FOR UPDATE OF service SKIP LOCKED;
    CONTINUE WHEN NOT FOUND;

    -- Re-read inventory after acquiring the same lock used by customer checkout.
    SELECT positions.seat_code INTO chosen_seat
    FROM unnest(ARRAY['A01','B01','A02','B02','A03','B03']) AS positions(seat_code)
    WHERE NOT EXISTS (SELECT FROM public.trip_reserved_seats hold WHERE hold.trip_id = trip.id AND hold.seat_code = positions.seat_code)
      AND (SELECT count(*) FROM public.trip_reserved_seats hold WHERE hold.trip_id = trip.id)
        < trip.seat_capacity - greatest(4, ceil(trip.seat_capacity / 4.0))
    ORDER BY md5(positions.seat_code || slot_key) LIMIT 1;
    CONTINUE WHEN NOT FOUND;

    new_order_id := 'KGO-' || to_char(local_day, 'YYMMDD') || '-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 10));
    new_booking_id := 'BK-' || substring(new_order_id FROM 5) || '-1';
    INSERT INTO public.passenger_booking_orders
      (id, customer_name, customer_phone, customer_email, payment_method, total_amount, automatic_slot, hold_expires_at, created_at, updated_at)
    VALUES (new_order_id, left(customer.display_name, 100), customer.contact_phone, customer.contact_email, 'Tiền mặt',
      trip.ticket_price, slot_key, as_of + interval '30 minutes', as_of, as_of);
    INSERT INTO public.passenger_booking_order_items
      (order_id, trip_id, route_label, service_date, departure_time, seat_codes, unit_price, line_total, created_at)
    VALUES (new_order_id, trip.id, trip.label, trip.service_date, trip.departure_time, ARRAY[chosen_seat], trip.ticket_price, trip.ticket_price, as_of);
    INSERT INTO public.ticket_bookings
      (id, trip_id, route_label, service_date, departure_time, total_amount, status, customer_name, customer_phone,
       customer_email, booking_channel, payment_status, payment_method, customer_order_id, customer_profile_id, created_at, updated_at)
    VALUES (new_booking_id, trip.id, trip.label, trip.service_date, trip.departure_time, trip.ticket_price, 'Đã giữ chỗ',
      left(customer.display_name, 100), customer.contact_phone, customer.contact_email, 'Website', 'Chưa thanh toán', 'Tiền mặt',
      new_order_id, customer.id, as_of, as_of);
    INSERT INTO public.booking_seats (booking_id, seat_code, unit_price)
    VALUES (new_booking_id, chosen_seat, trip.ticket_price);
    INSERT INTO public.trip_reserved_seats (trip_id, seat_code, reservation_type, booking_id)
    VALUES (trip.id, chosen_seat, 'booking', new_booking_id);
    inserted := inserted + 1;
  END LOOP;
  RETURN inserted;
END
$$;

REVOKE ALL ON FUNCTION public.release_expired_automatic_bookings(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_automatic_web_bookings(timestamptz) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.configure_automatic_booking_catalog(catalog_url text) RETURNS bigint
LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
  IF catalog_url IS NULL OR catalog_url NOT IN (
    'https://kumho-smartops.vercel.app/dat-ve',
    'https://kumhogo-booking-runtime.vercel.app/dat-ve-online/dat-ve'
  ) THEN RAISE EXCEPTION 'Expected a KumhoGo booking URL'; END IF;
  IF NOT EXISTS (SELECT FROM pg_extension WHERE extname = 'pg_net') THEN
    CREATE EXTENSION pg_net WITH SCHEMA extensions;
    REVOKE USAGE ON SCHEMA net FROM PUBLIC, anon, authenticated;
  END IF;
  -- Refresh the rolling catalogue at 06:05 local time, before the first booking.
  RETURN cron.schedule('ksops-automatic-booking-catalog', '5 23 * * *',
    format('SELECT net.http_get(url := %L, timeout_milliseconds := 20000)', catalog_url));
END
$$;
REVOKE ALL ON FUNCTION public.configure_automatic_booking_catalog(text) FROM PUBLIC, anon, authenticated;

DO $job$
BEGIN
  IF EXISTS (SELECT FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'ksops-demo-web-bookings';
    PERFORM cron.schedule('ksops-automatic-web-bookings', '* * * * *', 'SELECT public.refresh_automatic_web_bookings()');
  END IF;
END
$job$;

COMMIT;
