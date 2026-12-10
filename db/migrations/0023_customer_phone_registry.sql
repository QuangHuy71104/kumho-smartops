-- KSOps migration 0023: stable customer identities and searchable phone history.
BEGIN;

ALTER TABLE public.customers ADD COLUMN auth_user_id uuid REFERENCES public.app_user_profiles(auth_user_id) ON DELETE SET NULL;
CREATE UNIQUE INDEX customers_auth_user_id_idx ON public.customers (auth_user_id) WHERE auth_user_id IS NOT NULL;
DROP INDEX public.customers_organization_contact_email_idx;

CREATE TABLE public.customer_phone_numbers (
  phone varchar(32) PRIMARY KEY CHECK (phone ~ '^[0-9]{7,15}$'),
  customer_id varchar(24) NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_phone_numbers_customer_idx ON public.customer_phone_numbers (customer_id);
ALTER TABLE public.customer_phone_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_phone_numbers FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_phone_numbers FROM PUBLIC, anon, authenticated;

ALTER TABLE public.ticket_bookings
  ADD COLUMN customer_profile_id varchar(24) REFERENCES public.customers(id) ON DELETE SET NULL;
CREATE INDEX ticket_bookings_customer_profile_idx ON public.ticket_bookings (customer_profile_id);

CREATE FUNCTION public.normalized_customer_phone(value text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN btrim(value) ~ '^\+?[0-9 ().-]{7,32}$' AND phone ~ '^[0-9]{7,15}$' AND phone !~ '^([0-9])\1+$'
      THEN phone
  END
  FROM (SELECT regexp_replace(regexp_replace(value, '[^0-9]', '', 'g'), '^(0084|84)([0-9]{9,10})$', '0\2') AS phone) AS normalized
$$;

-- Preserve the pre-existing association of website orders with an exact CRM email match.
WITH matches AS (
  SELECT DISTINCT ON (account.auth_user_id) account.auth_user_id, customer.id
    FROM public.app_user_profiles account
    JOIN public.customers customer ON customer.organization_id = 'KSO-TRANSPORT'
      AND customer.customer_type = 'Cá nhân' AND customer.contact_email <> ''
      AND lower(customer.contact_email) = lower(account.email)
   WHERE account.role = 'customer' AND account.identity_provider = 'google'
   ORDER BY account.auth_user_id, customer.created_at, customer.id
)
UPDATE public.customers customer SET auth_user_id = matches.auth_user_id
  FROM matches WHERE customer.id = matches.id;

INSERT INTO public.customers
  (id, organization_id, auth_user_id, display_name, customer_type, contact_email, contact_phone,
   contact_address, segment, risk_level, satisfaction, last_interaction, account_owner, service_preference)
SELECT 'KH-G' || upper(left(replace(account.auth_user_id::text, '-', ''), 20)), 'KSO-TRANSPORT', account.auth_user_id,
       coalesce(account.preferred_name, account.display_name), 'Cá nhân', left(account.email, 254),
       coalesce(public.normalized_customer_phone(account.phone), ''), coalesce(account.address, ''),
       'Mới', 'Thấp', 0, '', '', ''
  FROM public.app_user_profiles account
 WHERE account.role = 'customer' AND account.identity_provider = 'google'
   AND (public.normalized_customer_phone(account.phone) IS NOT NULL OR EXISTS (
     SELECT 1 FROM public.passenger_booking_orders WHERE auth_user_id = account.auth_user_id))
   AND NOT EXISTS (SELECT 1 FROM public.customers WHERE auth_user_id = account.auth_user_id)
   AND EXISTS (SELECT 1 FROM public.organizations WHERE id = 'KSO-TRANSPORT');

UPDATE public.customers customer SET contact_phone = coalesce(public.normalized_customer_phone(account.phone), public.normalized_customer_phone(customer.contact_phone), '')
  FROM public.app_user_profiles account WHERE account.auth_user_id = customer.auth_user_id;
UPDATE public.customers SET contact_phone = coalesce(public.normalized_customer_phone(contact_phone), '') WHERE auth_user_id IS NULL AND contact_phone <> '';

-- Older counter tickets keep their transaction data and gain a stable contact where the number is known.
WITH counter AS (
  SELECT DISTINCT ON (phone) phone, booking.customer_name, booking.customer_email
    FROM public.ticket_bookings booking
    CROSS JOIN LATERAL (SELECT public.normalized_customer_phone(booking.customer_phone) AS phone) AS contact
   WHERE booking.booking_channel <> 'Website' AND booking.customer_auth_user_id IS NULL AND phone IS NOT NULL
   ORDER BY phone, booking.created_at DESC, booking.id
)
INSERT INTO public.customers
  (id, organization_id, display_name, customer_type, contact_email, contact_phone, segment, risk_level,
   satisfaction, last_interaction, account_owner, service_preference)
SELECT 'KH-P' || upper(left(replace(gen_random_uuid()::text, '-', ''), 20)), 'KSO-TRANSPORT', counter.customer_name, 'Cá nhân',
       left(coalesce(counter.customer_email, ''), 254), counter.phone, 'Mới', 'Thấp', 0, '', '', ''
  FROM counter
 WHERE NOT EXISTS (SELECT 1 FROM public.customers WHERE contact_phone = counter.phone)
   AND EXISTS (SELECT 1 FROM public.organizations WHERE id = 'KSO-TRANSPORT');

INSERT INTO public.customer_phone_numbers (phone, customer_id)
SELECT contact_phone, min(id) FROM public.customers
 WHERE contact_phone <> '' GROUP BY contact_phone HAVING count(*) = 1;

UPDATE public.ticket_bookings AS booking SET customer_profile_id = customer.id
  FROM public.customers customer
 WHERE booking.customer_auth_user_id = customer.auth_user_id;

UPDATE public.ticket_bookings AS booking SET customer_profile_id = number.customer_id
  FROM public.customer_phone_numbers number
 WHERE booking.customer_profile_id IS NULL AND booking.customer_auth_user_id IS NULL
   AND booking.booking_channel <> 'Website' AND number.phone = public.normalized_customer_phone(booking.customer_phone);

COMMIT;
