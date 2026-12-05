-- KSOps migration 0014: OnePay transaction references and reconciliation.
BEGIN;

CREATE TABLE public.passenger_order_payments (
  reference varchar(40) PRIMARY KEY,
  order_id varchar(32) NOT NULL REFERENCES public.passenger_booking_orders(id),
  amount bigint NOT NULL CHECK (amount > 0),
  mode text NOT NULL CHECK (mode IN ('live', 'sandbox')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'failed', 'paid', 'review')),
  provider_transaction varchar(32),
  provider_code varchar(8),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  checked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mode, provider_transaction)
);

CREATE INDEX passenger_order_payments_order_idx
  ON public.passenger_order_payments (order_id, created_at DESC);
CREATE UNIQUE INDEX passenger_order_payments_pending_idx
  ON public.passenger_order_payments (order_id) WHERE status = 'pending';

ALTER TABLE public.passenger_order_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.passenger_order_payments FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.passenger_order_payments FROM PUBLIC;
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.passenger_order_payments FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.passenger_order_payments FROM authenticated;
  END IF;
END;
$roles$;

COMMIT;
