import "server-only";

import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { OPERATING_TIME_ZONE } from "../../../app/_lib/operating-time.ts";
import { BOOKING_CUTOFF_MS } from "../../../app/_lib/ticket-sale.ts";
import { DEMO_PAYMENT_CODE, DEMO_PAYMENT_MINUTES, demoPaymentsEnabled, type DemoPayment } from "../../demo-payments.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { confirmedOnePayResult, onePayCheckoutUrl, onePayVerified, queryOnePay, type OnePayConfig } from "../payments/onepay.ts";
import { bookingTransaction } from "./passenger-bookings.ts";

type Payment = {
  reference: string;
  order_id: string;
  amount: string;
  mode: OnePayConfig["mode"];
  status: "pending" | "failed" | "paid" | "review";
};

async function lockPassengerOrder(client: PoolClient, id: string, userId: string) {
  const result = await client.query<{ status: string }>(
    "SELECT status FROM public.passenger_booking_orders WHERE id = $1 AND auth_user_id = $2 FOR UPDATE",
    [id, userId],
  );
  const order = result.rows[0];
  if (!order) throw new ApplicationError("NOT_FOUND", "Không tìm thấy đơn vé trong tài khoản này.");
  if (order.status !== "Chờ thanh toán") throw new ApplicationError("INVALID_TRANSITION", "Đơn vé này không còn chờ thanh toán.");
}

async function bookingBalances(client: PoolClient, id: string) {
  const { rows: [balances] } = await client.query<{ active: string; unpaid: string; due: string; departure_at: number | null }>(
    `SELECT count(*) FILTER (WHERE booking.status = 'Đã giữ chỗ') AS active,
            count(*) FILTER (WHERE booking.status = 'Đã giữ chỗ' AND booking.payment_status = 'Chưa thanh toán') AS unpaid,
            coalesce(sum(items.line_total) FILTER (WHERE booking.status = 'Đã giữ chỗ' AND booking.payment_status = 'Chưa thanh toán'), 0)::text AS due,
            (extract(epoch FROM (min(items.service_date + items.departure_time)
              FILTER (WHERE booking.status = 'Đã giữ chỗ' AND booking.payment_status = 'Chưa thanh toán') AT TIME ZONE $2)) * 1000)::float8 AS departure_at
       FROM public.passenger_booking_order_items AS items
       JOIN public.ticket_bookings AS booking ON booking.customer_order_id = items.order_id AND booking.trip_id = items.trip_id
      WHERE items.order_id = $1`, [id, OPERATING_TIME_ZONE],
  );
  return balances;
}

async function ensureNoOnlinePayment(client: PoolClient, id: string) {
  const result = await client.query(`SELECT 1 FROM public.passenger_order_payments
    WHERE order_id = $1 AND status IN ('pending', 'review')
      AND (mode <> 'demo' OR expires_at > clock_timestamp()) LIMIT 1`, [id]);
  if (result.rowCount) throw new ApplicationError("INVALID_TRANSITION", "Đơn đang chờ đối soát giao dịch QR.");
}

const demoPaymentFields = `order_id AS "orderId", amount::text, reference AS code,
  CASE WHEN status = 'pending' AND expires_at <= clock_timestamp() THEN 'expired' ELSE status END AS status`;

function requireDemoPayment() {
  if (!demoPaymentsEnabled()) throw new ApplicationError("NOT_FOUND", "Không tìm thấy phiên thanh toán thử.");
}

export async function startDemoPayment(id: string, userId: string): Promise<DemoPayment> {
  requireDemoPayment();
  return bookingTransaction(async (client) => {
    await lockPassengerOrder(client, id, userId);
    await client.query(`UPDATE public.passenger_order_payments SET status = 'failed', updated_at = now()
      WHERE order_id = $1 AND mode = 'demo' AND status = 'pending' AND expires_at <= clock_timestamp()`, [id]);
    const { rows: [pending] } = await client.query<DemoPayment>(`SELECT ${demoPaymentFields} FROM public.passenger_order_payments
      WHERE order_id = $1 AND mode = 'demo' AND status = 'pending'`, [id]);
    if (pending) return pending;
    await ensureNoOnlinePayment(client, id);
    const { active, unpaid, due, departure_at } = await bookingBalances(client, id);
    if (!departure_at || departure_at - Date.now() <= BOOKING_CUTOFF_MS || active !== unpaid || Number(due) <= 0) {
      throw new ApplicationError("INVALID_TRANSITION", "Đơn chưa đủ điều kiện thanh toán thử.");
    }
    const reference = randomBytes(16).toString("hex").toUpperCase();
    const { rows: [payment] } = await client.query<DemoPayment>(
      `INSERT INTO public.passenger_order_payments (reference, order_id, amount, mode, expires_at)
       VALUES ($1, $2, $3, 'demo', clock_timestamp() + $4 * interval '1 minute')
       RETURNING ${demoPaymentFields}`, [reference, id, due, DEMO_PAYMENT_MINUTES],
    );
    return payment;
  });
}

export async function resolveDemoPayment(code: string, outcome?: "paid" | "failed"): Promise<DemoPayment> {
  requireDemoPayment();
  if (!DEMO_PAYMENT_CODE.test(code)) throw new ApplicationError("NOT_FOUND", "Không tìm thấy phiên thanh toán thử.");
  return bookingTransaction(async (client) => {
    const { rows: [reference] } = await client.query<{ order_id: string }>(
      "SELECT order_id FROM public.passenger_order_payments WHERE reference = $1 AND mode = 'demo'", [code],
    );
    if (!reference) throw new ApplicationError("NOT_FOUND", "Không tìm thấy phiên thanh toán thử.");
    if (outcome) await client.query("SELECT id FROM public.passenger_booking_orders WHERE id = $1 FOR UPDATE", [reference.order_id]);
    const { rows: [payment] } = await client.query<DemoPayment>(
      `SELECT ${demoPaymentFields} FROM public.passenger_order_payments WHERE reference = $1 AND mode = 'demo'`, [code],
    );
    if (!outcome || payment.status !== "pending") return payment;
    if (outcome === "paid") {
      const { active, unpaid, due, departure_at } = await bookingBalances(client, payment.orderId);
      if (!departure_at || departure_at <= Date.now() || active !== unpaid || due !== payment.amount) {
        throw new ApplicationError("INVALID_TRANSITION", "Đơn đã thay đổi. Hãy mở lại mã thanh toán thử.");
      }
      await client.query(`UPDATE public.ticket_bookings SET payment_method = 'Ví điện tử', payment_status = 'Đã thanh toán', updated_at = now()
        WHERE customer_order_id = $1 AND status = 'Đã giữ chỗ'`, [payment.orderId]);
      await client.query(`UPDATE public.passenger_booking_orders SET payment_method = 'Ví điện tử', status = 'Đã xác nhận', updated_at = now()
        WHERE id = $1 AND status = 'Chờ thanh toán'`, [payment.orderId]);
    }
    await client.query("UPDATE public.passenger_order_payments SET status = $2, updated_at = now() WHERE reference = $1 AND mode = 'demo'", [code, outcome]);
    return { ...payment, status: outcome };
  });
}

export async function setCashPayment(id: string, userId: string) {
  await bookingTransaction(async (client) => {
    await lockPassengerOrder(client, id, userId);
    await ensureNoOnlinePayment(client, id);
    const { departure_at } = await bookingBalances(client, id);
    if (departure_at === null || departure_at <= Date.now()) {
      throw new ApplicationError("INVALID_TRANSITION", "Chuyến chưa thanh toán trong đơn đã khởi hành.");
    }
    await client.query("UPDATE public.passenger_booking_orders SET payment_method = 'Tiền mặt', updated_at = now() WHERE id = $1", [id]);
    await client.query(
      "UPDATE public.ticket_bookings SET payment_method = 'Tiền mặt', updated_at = now() WHERE customer_order_id = $1 AND status = 'Đã giữ chỗ' AND payment_status = 'Chưa thanh toán'",
      [id],
    );
  });
}

export async function startOnePay(id: string, userId: string, config: OnePayConfig, ip: string, locale: "vn" | "en") {
  return bookingTransaction(async (client) => {
    await lockPassengerOrder(client, id, userId);
    await ensureNoOnlinePayment(client, id);
    const { active, unpaid, due, departure_at } = await bookingBalances(client, id);
    const now = Date.now();
    if (departure_at === null || departure_at - now <= BOOKING_CUTOFF_MS) {
      throw new ApplicationError("INVALID_TRANSITION", "Thanh toán QR đóng 30 phút trước giờ khởi hành.");
    }
    if (active !== unpaid || !/^[1-9]\d{0,9}$/u.test(due)) {
      throw new ApplicationError("INVALID_TRANSITION", "Vui lòng liên hệ hỗ trợ để kiểm tra số tiền cần thanh toán.");
    }
    const reference = randomBytes(16).toString("hex").toUpperCase();
    const expiresAt = new Date(now + 10 * 60_000);
    await client.query(
      "INSERT INTO public.passenger_order_payments (reference, order_id, amount, mode, expires_at) VALUES ($1, $2, $3, $4, $5)",
      [reference, id, due, config.mode, expiresAt],
    );
    await client.query("UPDATE public.passenger_booking_orders SET payment_method = 'Ví điện tử', updated_at = now() WHERE id = $1", [id]);
    await client.query(`UPDATE public.ticket_bookings SET payment_method = 'Ví điện tử', updated_at = now()
      WHERE customer_order_id = $1 AND status = 'Đã giữ chỗ'`, [id]);
    return onePayCheckoutUrl(config, { reference, orderId: id, amount: due, expiresAt, ip, locale });
  });
}

export async function applyOnePayResult(result: NonNullable<ReturnType<typeof confirmedOnePayResult>>) {
  return bookingTransaction(async (client) => {
    const { rows: [payment] } = await client.query<Payment>(
      "SELECT reference, order_id, amount::text, status FROM public.passenger_order_payments WHERE reference = $1 AND mode = $2", [result.reference, result.mode],
    );
    if (!payment || payment.order_id !== result.orderId || `${payment.amount}00` !== result.amount) return false;
    const { rows: [order] } = await client.query<{ status: string }>(
      "SELECT status FROM public.passenger_booking_orders WHERE id = $1 FOR UPDATE", [payment.order_id],
    );
    const { rows: [current] } = await client.query<Payment>(
      "SELECT * FROM public.passenger_order_payments WHERE reference = $1 FOR UPDATE", [payment.reference],
    );
    if (current.status === "paid" || current.status === "review") return true;
    if (result.code !== "0") {
      if (result.code === "100" || result.code === "300") return true;
      await client.query(
        "UPDATE public.passenger_order_payments SET status = 'failed', provider_code = $2, updated_at = now() WHERE reference = $1",
        [payment.reference, result.code],
      );
      return true;
    }

    const { active, unpaid, due } = await bookingBalances(client, payment.order_id);
    const settled = current.status === "pending" && order?.status === "Chờ thanh toán" && active === unpaid && due === payment.amount;
    if (settled) {
      await client.query(`UPDATE public.ticket_bookings SET payment_method = 'Ví điện tử', payment_status = 'Đã thanh toán', updated_at = now()
        WHERE customer_order_id = $1 AND status = 'Đã giữ chỗ'`, [payment.order_id]);
      await client.query(`UPDATE public.passenger_booking_orders SET payment_method = 'Ví điện tử', status = 'Đã xác nhận', updated_at = now()
        WHERE id = $1`, [payment.order_id]);
    }
    await client.query(
      `UPDATE public.passenger_order_payments SET status = $2, provider_transaction = $3, provider_code = $4, updated_at = now()
        WHERE reference = $1`, [payment.reference, settled ? "paid" : "review", result.transaction, result.code],
    );
    return true;
  });
}

export async function refreshOnePay(id: string, userId: string, config: OnePayConfig) {
  const payment = await bookingTransaction(async (client) => {
    const { rows: [attempt] } = await client.query<Payment & { expires_at: Date }>(
      `UPDATE public.passenger_order_payments SET checked_at = now()
        WHERE order_id = $1 AND mode = $2 AND status = 'pending'
          AND (checked_at IS NULL OR checked_at < now() - interval '15 seconds')
          AND EXISTS (SELECT 1 FROM public.passenger_booking_orders WHERE id = $1 AND auth_user_id = $3)
      RETURNING reference, expires_at`, [id, config.mode, userId],
    );
    return attempt;
  });
  if (!payment) return;

  const response = await queryOnePay(config, payment.reference);
  const result = confirmedOnePayResult(response, config);
  if (response.get("vpc_DRExists") === "Y" && result && result.reference === payment.reference) {
    await applyOnePayResult(result);
  } else if (response.get("vpc_DRExists") === "N" && onePayVerified(response, config) &&
      response.get("vpc_MerchTxnRef") === payment.reference &&
      response.get("vpc_Merchant") === config.merchant && Date.now() - payment.expires_at.getTime() > 35 * 60_000) {
    await bookingTransaction(async (client) => {
      await client.query("SELECT 1 FROM public.passenger_booking_orders WHERE id = $1 FOR UPDATE", [id]);
      await client.query(
        "UPDATE public.passenger_order_payments SET status = 'failed', updated_at = now() WHERE reference = $1 AND status = 'pending'",
        [payment.reference],
      );
    });
  }
}
