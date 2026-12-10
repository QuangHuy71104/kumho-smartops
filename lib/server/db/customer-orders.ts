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
              'refundStatus', booking.refund_status, 'refundAmount', booking.refund_amount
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
      LIMIT ${byAccount && filter.orderIds ? 150 : 50}`,
    byAccount ? [filter.userId, filter.orderIds ?? filter.code ?? null, OPERATING_TIME_ZONE] : [filter.code, filter.phone, OPERATING_TIME_ZONE],
  );
  return rows;
}

export async function readMyTicketData(userId: string) {
  const [orders, passes] = await Promise.all([readCustomerOrders({ userId }), readBoardingPasses(userId)]);
  const orderIds = new Set(orders.map(({ id }) => id));
  const olderIds = [...new Set(passes.map(({ orderId }) => orderId).filter((id) => !orderIds.has(id)))];
  const olderOrders = olderIds.length ? await readCustomerOrders({ userId, orderIds: olderIds }) : [];
  return { orders: [...orders, ...olderOrders], passes };
}
