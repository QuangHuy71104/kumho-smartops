-- VNPay preview DB only (schema 0028). Staff UUIDs belong to the primary project.
-- Keep the local Auth FKs intact and record exactly one actor per completed action.
begin;
do $$
begin
 if to_regclass('public.staff_members') is not null then
  raise exception 'Do not apply this migration on the operational database';
 end if;
end $$;
alter table public.booking_seats
 add column if not exists primary_checked_in_by uuid,
 drop constraint booking_seat_check_in_pair,
 add constraint booking_seat_check_in_pair check (
   num_nonnulls(checked_in_by,primary_checked_in_by)=(checked_in_at is not null)::int);
alter table public.ticket_bookings
 add column if not exists primary_refunded_by uuid,
 add column if not exists primary_cancelled_by uuid,
 drop constraint ticket_booking_refund_check,
 add constraint ticket_booking_refund_check check (
  num_nonnulls(refunded_by,primary_refunded_by)=(refunded_at is not null)::int and
  (primary_cancelled_by is null or status='Đã hủy') and (
    (refund_status is null and refund_amount is null and refund_reference is null and refunded_at is null)
    or (refund_status is not null and status='Đã hủy' and payment_status='Đã thanh toán' and customer_order_id is not null
      and ((refund_status='pending' and refund_amount is null and refund_reference is null and refunded_at is null)
        or (refund_status='refunded' and refund_amount is not null and refund_amount>0 and refund_amount<=total_amount
          and nullif(btrim(refund_reference),'') is not null and refunded_at is not null)))
  ));
commit;
