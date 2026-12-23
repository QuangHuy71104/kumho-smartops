import "server-only";

import type { CustomerOrder } from "../../customer-orders.ts";
import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { readBoardingPasses } from "./boarding-passes.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

export async function readCustomerOrders(
  filter: { userId: string; code?: string; exact?: boolean; orderIds?: string[] } | { code: string; phone: string },
) {
  const byAccount = "userId" in filter;
  const where = byAccount
    ? filter.orderIds ? "orders.auth_user_id = $1 AND orders.id = ANY($2::text[])"
      : filter.exact ? "orders.auth_user_id = $1 AND orders.id = $2"
      : "orders.auth_user_id = $1 AND ($2::text IS NULL OR strpos(orders.id, $2) > 0)"
    : `orders.id = $1 AND ($2 = regexp_replace(
         regexp_replace(orders.customer_phone, '[^0-9]', '', 'g'),
         '^(0084|84)([0-9]{9,10})$', '0\\2')
      OR EXISTS (SELECT 1 FROM public.customers customer JOIN public.customer_phone_numbers number ON number.customer_id = customer.id
        WHERE customer.auth_user_id = orders.auth_user_id AND number.phone = $2))`;
  const contact = byAccount && filter.exact
    ? "json_build_object('name', orders.customer_name, 'phone', orders.customer_phone, 'email', orders.customer_email) AS contact,"
    : "";
  const transferAddress = contact ? "booking.transfer_address" : "NULL";
  const transferPoint = contact ? "booking.transfer_point" : "NULL";
  const { rows } = await getWorkspacePool().query<CustomerOrder>(
    `SELECT orders.id, orders.status, orders.payment_method, ${contact}
            payment.status AS online_status, payment.mode AS online_mode,
            orders.created_at, orders.total_amount,
            (extract(epoch FROM statement_timestamp()) * 1000)::float8 AS "serverTime",
            coalesce(sum(items.line_total) FILTER (
              WHERE booking.status = 'Đã giữ chỗ' AND booking.payment_status = 'Chưa thanh toán'), 0)::text AS balance,
            (orders.hold_expired_at IS NOT NULL OR (orders.status = 'Chờ thanh toán' AND (
              coalesce(orders.hold_expires_at <= statement_timestamp(), false) OR coalesce(
                min(items.service_date + items.departure_time) FILTER (
                  WHERE booking.status = 'Đã giữ chỗ' AND booking.payment_status = 'Chưa thanh toán'
                ) <= statement_timestamp() AT TIME ZONE $3, true)))) AS expired,
            CASE
              WHEN count(*) FILTER (WHERE booking.payment_status = 'Đã thanh toán') = 0 THEN 'Chưa thanh toán'
              WHEN count(*) FILTER (WHERE booking.status = 'Đã giữ chỗ' AND booking.payment_status <> 'Đã thanh toán') > 0 THEN 'Thanh toán một phần'
              ELSE 'Đã thanh toán'
            END AS payment_status,
            COALESCE(json_agg(json_build_object(
              'bookingId', booking.id, 'tripId', items.trip_id, 'routeId', routes.id,
              'routeLabel', items.route_label, 'lineTotal', items.line_total,
              'date', items.service_date, 'departure', items.departure_time,
              'departureAt', (extract(epoch FROM ((items.service_date + items.departure_time) AT TIME ZONE $3)) * 1000)::float8,
              'seats', items.seat_codes, 'status', booking.status,
              'pickupPoint', trips.pickup_point, 'dropoffPoint', trips.dropoff_point,
              'transferAddress', ${transferAddress}, 'transferPoint', ${transferPoint}, 'transferFee', booking.transfer_fee,
              'paymentStatus', booking.payment_status, 'paymentMethod', booking.payment_method,
              'holdExpiresAt', (extract(epoch FROM orders.hold_expires_at) * 1000)::float8,
              'holdExpired', orders.hold_expired_at IS NOT NULL,
              'refundedAt', booking.refunded_at, 'refundStatus', booking.refund_status, 'refundAmount', booking.refund_amount
            ) ORDER BY items.id) FILTER (WHERE items.id IS NOT NULL), '[]') AS items
       FROM public.passenger_booking_orders AS orders
       LEFT JOIN LATERAL (
         SELECT mode, CASE WHEN mode = 'demo' AND status = 'pending' AND expires_at <= statement_timestamp()
           THEN 'failed' ELSE status END AS status
         FROM public.passenger_order_payments WHERE order_id = orders.id
         ORDER BY (passenger_order_payments.status = 'review') DESC, created_at DESC LIMIT 1
       ) AS payment ON true
       LEFT JOIN public.passenger_booking_order_items AS items ON items.order_id = orders.id
       LEFT JOIN public.ticket_bookings AS booking ON booking.customer_order_id = orders.id AND booking.trip_id = items.trip_id
       LEFT JOIN public.ticket_trips AS trips ON trips.id = items.trip_id
       LEFT JOIN public.ticket_routes AS routes ON routes.id = trips.route_id AND routes.status = 'active'
      WHERE ${where}
      GROUP BY orders.id, payment.status, payment.mode
      ORDER BY orders.created_at DESC
      ${byAccount && !filter.exact ? "" : "LIMIT 1"}`,
    byAccount ? [filter.userId, filter.orderIds ?? filter.code ?? null, OPERATING_TIME_ZONE] : [filter.code, filter.phone, OPERATING_TIME_ZONE],
  );
  return rows;
}

export async function readMyTicketData(userId: string) {
  const [orders, passes] = await Promise.all([readCustomerOrders({ userId }), readBoardingPasses(userId)]);
  return { orders, passes };
}

export async function readCounterOrders(userId: string, id?: string) {
  const { rows } = await getWorkspacePool().query<CustomerOrder>(`
    SELECT b.id, b.booking_channel AS "counterChannel", b.payment_status, b.payment_method, b.created_at,
      b.total_amount, CASE WHEN b.status='Đã hủy' THEN 'Đã hủy'
        WHEN b.payment_status='Đã thanh toán' THEN 'Đã xác nhận' ELSE 'Chờ thanh toán' END AS status,
      CASE WHEN b.status='Đã giữ chỗ' AND b.payment_status='Chưa thanh toán'
        THEN b.total_amount ELSE 0 END::text AS balance,
      (extract(epoch FROM statement_timestamp()) * 1000)::float8 AS "serverTime",
      (b.status='Đã giữ chỗ' AND b.payment_status='Chưa thanh toán' AND
        b.service_date + b.departure_time <= statement_timestamp() AT TIME ZONE $2) AS expired,
      json_build_array(json_build_object(
        'bookingId', b.id, 'tripId', b.trip_id, 'routeId', t.route_id, 'routeLabel', b.route_label,
        'date', b.service_date, 'departure', b.departure_time,
        'departureAt', (extract(epoch FROM ((b.service_date+b.departure_time) AT TIME ZONE $2))*1000)::float8,
        'lineTotal', b.total_amount, 'status', b.status, 'paymentStatus', b.payment_status,
        'paymentMethod', b.payment_method, 'refundedAt', b.refunded_at, 'refundStatus', b.refund_status, 'refundAmount', b.refund_amount,
        'pickupPoint', t.pickup_point, 'dropoffPoint', t.dropoff_point, 'transferFee', b.transfer_fee,
        'seats', ARRAY(SELECT seat_code FROM public.booking_seats WHERE booking_id=b.id ORDER BY seat_code)
      )) AS items
    FROM public.ticket_bookings b JOIN public.customers c ON c.id=b.customer_profile_id
    JOIN public.ticket_trips t ON t.id=b.trip_id
    WHERE c.auth_user_id=$1 AND b.customer_order_id IS NULL AND b.booking_channel<>'Website'
      AND ($3::text IS NULL OR b.id=$3) ORDER BY b.created_at DESC`, [userId, OPERATING_TIME_ZONE, id ?? null]);
  return rows;
}
