-- KSOps migration 0020: release prefilled seat holds and require a passenger booking.
BEGIN;

-- The old seed used a three-digit booking suffix, one seat, and generated phone numbers.
-- Bookings issued by customers or at the counter use a different identifier.
WITH retired_fixtures AS (
  UPDATE public.ticket_bookings AS booking
     SET status = 'Đã hủy', updated_at = now()
   WHERE booking.status = 'Đã giữ chỗ'
     AND booking.customer_order_id IS NULL AND booking.customer_auth_user_id IS NULL
     AND booking.id ~ ('^BK-' || to_char(booking.service_date, 'YYMMDD') || '-[0-9]{3}(-F)?$')
     AND booking.trip_id ~ ('^TRP-' || to_char(booking.service_date, 'YYMMDD') || '-(SV0630|SV1400|SB2000|VS1000|SC0800)$')
     AND booking.customer_phone ~ '^09[1-8]12[0-9]{5}$'
     AND (SELECT count(*) FROM public.booking_seats AS seat WHERE seat.booking_id = booking.id) = 1
     AND NOT EXISTS (SELECT 1 FROM public.booking_seats AS seat WHERE seat.booking_id = booking.id AND seat.checked_in_at IS NOT NULL)
  RETURNING booking.id
)
DELETE FROM public.trip_reserved_seats AS hold
 WHERE hold.booking_id IS NULL OR hold.booking_id IN (SELECT id FROM retired_fixtures);

UPDATE public.trip_reserved_seats SET reservation_type = 'booking' WHERE reservation_type = 'operational';

ALTER TABLE public.trip_reserved_seats
  ALTER COLUMN reservation_type DROP DEFAULT,
  ALTER COLUMN booking_id SET NOT NULL,
  ADD CONSTRAINT trip_reserved_seats_requires_booking CHECK (reservation_type = 'booking'),
  ADD CONSTRAINT trip_reserved_seats_booking_seat_fk FOREIGN KEY (booking_id, seat_code)
    REFERENCES public.booking_seats(booking_id, seat_code) DEFERRABLE INITIALLY DEFERRED;

COMMIT;
