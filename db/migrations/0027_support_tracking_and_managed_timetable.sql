-- KSOps migration 0027: managed departures, ticket changes, support and editorial publishing.
BEGIN;

ALTER TABLE public.customer_support_requests
  ADD COLUMN tracking_digest char(64),
  ADD COLUMN started_at timestamptz,
  ADD COLUMN reply varchar(2000),
  ADD COLUMN replied_at timestamptz;

CREATE UNIQUE INDEX customer_support_tracking_digest_idx
  ON public.customer_support_requests (tracking_digest) WHERE tracking_digest IS NOT NULL;

CREATE TABLE public.passenger_news_posts (
  slug varchar(40) PRIMARY KEY,
  title varchar(150) NOT NULL,
  summary varchar(300) NOT NULL,
  body varchar(9000) NOT NULL,
  topic varchar(16) NOT NULL CHECK (topic IN ('cam-nang', 'dich-vu')),
  author_id uuid NOT NULL REFERENCES public.app_user_profiles(auth_user_id),
  published_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz
);
ALTER TABLE public.passenger_news_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.passenger_news_posts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.passenger_news_posts FROM PUBLIC, anon, authenticated;

ALTER TABLE public.ticket_trips
  ADD COLUMN published_at timestamptz,
  ADD COLUMN changed_at timestamptz,
  ADD COLUMN sales_suspended_at timestamptz,
  ADD COLUMN change_note varchar(500);

CREATE TABLE public.passenger_ticket_changes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id varchar(32) NOT NULL REFERENCES public.ticket_bookings(id),
  old_trip_id varchar(24) NOT NULL REFERENCES public.ticket_trips(id),
  new_trip_id varchar(24) NOT NULL REFERENCES public.ticket_trips(id),
  old_seats varchar(8)[] NOT NULL,
  new_seats varchar(8)[] NOT NULL,
  old_total bigint NOT NULL,
  new_total bigint NOT NULL,
  changed_by uuid NOT NULL REFERENCES public.app_user_profiles(auth_user_id),
  changed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (old_trip_id <> new_trip_id)
);
CREATE INDEX passenger_ticket_changes_booking_idx ON public.passenger_ticket_changes (booking_id, id DESC);
ALTER TABLE public.passenger_ticket_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.passenger_ticket_changes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.passenger_ticket_changes FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job
      WHERE jobname IN ('ksops-automatic-booking-catalog', 'ksops-automatic-web-bookings', 'ksops-demo-web-bookings',
                        'ksops-live-transport-refresh');
    PERFORM cron.schedule('ksops-release-automatic-holds', '* * * * *',
      'SELECT public.release_expired_automatic_bookings(statement_timestamp())');
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.refresh_automatic_web_bookings(as_of timestamptz DEFAULT statement_timestamp())
RETURNS integer LANGUAGE sql AS $$
  SELECT public.release_expired_automatic_bookings(as_of);
$$;

COMMIT;
