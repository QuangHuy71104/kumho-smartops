-- KSOps migration 0016: one boarding credential and check-in record per booked seat.

BEGIN;

ALTER TABLE public.booking_seats
  ADD COLUMN boarding_token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN checked_in_at timestamptz,
  ADD COLUMN checked_in_by uuid REFERENCES public.app_user_profiles(auth_user_id),
  ADD CONSTRAINT booking_seat_check_in_pair CHECK ((checked_in_at IS NULL) = (checked_in_by IS NULL));

CREATE UNIQUE INDEX booking_seats_boarding_token_uidx ON public.booking_seats (boarding_token);

COMMIT;
