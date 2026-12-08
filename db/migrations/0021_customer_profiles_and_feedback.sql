-- KSOps migration 0021: store CRM contact information and transaction-linked feedback.
BEGIN;

ALTER TABLE public.customers
  ADD COLUMN contact_email varchar(254) NOT NULL DEFAULT '',
  ADD COLUMN contact_phone varchar(32) NOT NULL DEFAULT '',
  ADD COLUMN contact_address varchar(300) NOT NULL DEFAULT '';

CREATE UNIQUE INDEX customers_organization_contact_email_idx
  ON public.customers (organization_id, lower(contact_email)) WHERE contact_email <> '';

CREATE TABLE public.customer_service_feedback (
  transaction_key varchar(48) PRIMARY KEY,
  customer_id varchar(24) NOT NULL REFERENCES public.customers(id),
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  issued_by uuid NOT NULL REFERENCES public.app_user_profiles(auth_user_id),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  rated_at timestamptz,
  CHECK ((rating IS NULL) = (rated_at IS NULL))
);

CREATE INDEX customer_service_feedback_customer_rated_idx
  ON public.customer_service_feedback(customer_id, rated_at DESC) WHERE rating IS NOT NULL;

ALTER TABLE public.customer_service_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_service_feedback FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_service_feedback FROM PUBLIC, anon, authenticated;

COMMIT;
