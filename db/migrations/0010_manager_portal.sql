-- KSOps migration 0010: two application roles and shared passenger seat ownership.

BEGIN;

ALTER TABLE public.app_user_profiles DROP CONSTRAINT app_user_profiles_role_check;
UPDATE public.app_user_profiles SET role = 'manager', updated_at = now() WHERE role = 'admin';
ALTER TABLE public.app_user_profiles ADD CHECK (role IN ('customer', 'manager'));

DROP FUNCTION public.promote_user_to_admin(text);
CREATE FUNCTION public.promote_user_to_manager(target_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  UPDATE public.app_user_profiles
  SET role = 'manager', updated_at = now()
  WHERE lower(email) = lower(target_email) AND identity_provider = 'email';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No email/password Supabase Auth user exists for the supplied email';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.promote_user_to_manager(text) FROM PUBLIC;

ALTER TABLE public.trip_reserved_seats ADD COLUMN booking_id varchar(32)
  REFERENCES public.ticket_bookings(id);
CREATE INDEX trip_reserved_seats_booking_idx ON public.trip_reserved_seats (booking_id) WHERE booking_id IS NOT NULL;

INSERT INTO public.trip_reserved_seats (trip_id, seat_code, reservation_type, booking_id)
SELECT DISTINCT ON (booking.trip_id, seat.seat_code) booking.trip_id, seat.seat_code, 'booking', booking.id
FROM public.ticket_bookings AS booking
JOIN public.booking_seats AS seat ON seat.booking_id = booking.id
WHERE booking.status = 'Đã giữ chỗ'
ORDER BY booking.trip_id, seat.seat_code, (booking.customer_order_id IS NOT NULL) DESC, booking.created_at DESC, booking.id
ON CONFLICT (trip_id, seat_code) DO UPDATE SET booking_id = EXCLUDED.booking_id, reservation_type = 'booking';

CREATE TABLE public.customer_support_requests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  auth_user_id uuid NOT NULL REFERENCES public.app_user_profiles(auth_user_id),
  subject varchar(120) NOT NULL,
  message varchar(2000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES public.app_user_profiles(auth_user_id)
);
ALTER TABLE public.customer_support_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_support_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_support_requests FROM PUBLIC;
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.customer_support_requests FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.customer_support_requests FROM authenticated;
  END IF;
END;
$roles$;

COMMIT;
