-- KSOps migration 0018: keep VNPay Sandbox references separate from other payment providers.
BEGIN;

ALTER TABLE public.passenger_order_payments
  DROP CONSTRAINT passenger_order_payments_mode_check,
  ADD CONSTRAINT passenger_order_payments_mode_check CHECK (mode IN ('live', 'sandbox', 'demo', 'vnpay_sandbox'));

COMMIT;
