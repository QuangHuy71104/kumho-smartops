-- KSOps migration 0015: record refund requests and confirmed payments back to passengers.

BEGIN;

ALTER TABLE public.ticket_bookings
  ADD COLUMN refund_status text CHECK (refund_status IN ('pending', 'refunded')),
  ADD COLUMN refund_amount bigint,
  ADD COLUMN refund_reference varchar(100),
  ADD COLUMN refunded_at timestamptz,
  ADD COLUMN refunded_by uuid REFERENCES public.app_user_profiles(auth_user_id),
  ADD CONSTRAINT ticket_booking_refund_check CHECK (
    (refund_status IS NULL AND refund_amount IS NULL AND refund_reference IS NULL AND refunded_at IS NULL AND refunded_by IS NULL)
    OR
    (refund_status IS NOT NULL AND status = 'Đã hủy' AND payment_status = 'Đã thanh toán' AND customer_order_id IS NOT NULL
      AND ((refund_status = 'pending' AND refund_amount IS NULL AND refund_reference IS NULL AND refunded_at IS NULL AND refunded_by IS NULL)
        OR (refund_status = 'refunded' AND refund_amount IS NOT NULL AND refund_amount > 0 AND refund_amount <= total_amount
          AND nullif(btrim(refund_reference), '') IS NOT NULL AND refunded_at IS NOT NULL AND refunded_by IS NOT NULL)))
  );

COMMIT;
