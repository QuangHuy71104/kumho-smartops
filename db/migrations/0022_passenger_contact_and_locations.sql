-- KSOps migration 0022: support intake privacy, verified profiles, and map locations.
BEGIN;

ALTER TABLE public.app_user_profiles
  ADD COLUMN address_point jsonb,
  ADD COLUMN checkout_profile_confirmed boolean NOT NULL DEFAULT false;
ALTER TABLE public.ticket_bookings ADD COLUMN transfer_point jsonb;

ALTER TABLE public.customer_support_requests
  ALTER COLUMN auth_user_id DROP NOT NULL,
  ADD COLUMN contact_mode varchar(12) NOT NULL DEFAULT 'account',
  ADD COLUMN topic varchar(16) NOT NULL DEFAULT 'other',
  ADD COLUMN contact_name varchar(100),
  ADD COLUMN contact_email varchar(254),
  ADD COLUMN contact_phone varchar(32),
  ADD COLUMN order_reference varchar(32),
  ADD COLUMN travel_date date,
  ADD CONSTRAINT customer_support_contact_mode_check CHECK (
    (contact_mode = 'account' AND auth_user_id IS NOT NULL) OR
    (contact_mode = 'guest' AND auth_user_id IS NULL AND contact_name IS NOT NULL AND contact_email IS NOT NULL AND contact_phone IS NOT NULL) OR
    (contact_mode = 'anonymous' AND auth_user_id IS NULL AND contact_name IS NULL AND contact_email IS NULL AND contact_phone IS NULL AND order_reference IS NULL)
  );

COMMIT;
