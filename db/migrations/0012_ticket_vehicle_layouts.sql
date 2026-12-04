-- KSOps migration 0012: store the seating layout of each passenger trip.

BEGIN;

ALTER TABLE public.ticket_trips
  ADD COLUMN seat_layout varchar(16) NOT NULL DEFAULT 'seated',
  ADD CONSTRAINT ticket_trips_seat_layout_check
    CHECK (seat_layout IN ('seated', 'limousine', 'sleeper', 'bunk', 'cabin'));

COMMIT;
