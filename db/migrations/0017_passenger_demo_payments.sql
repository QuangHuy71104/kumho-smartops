-- KSOps migration 0017: allow Preview-only practice transactions in the payment ledger.

BEGIN;

ALTER TABLE public.passenger_order_payments
  DROP CONSTRAINT passenger_order_payments_mode_check,
  ADD CONSTRAINT passenger_order_payments_mode_check CHECK (mode IN ('live', 'sandbox', 'demo'));

COMMIT;
