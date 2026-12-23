import { operatingDate, addOperatingDays } from "../app/_lib/operating-time.ts";
import type { DemoBooking } from "../app/ve-xe/_lib/ticket-data.ts";
import { ticketStatus } from "./customer-orders.ts";

export type SaleBooking = Pick<DemoBooking, "id" | "customerOrderId" | "date" | "departure" | "createdAt" |
  "routeLabel" | "bookingChannel" | "paymentMethod" | "paymentStatus" | "status" | "total" | "seats" |
  "refundStatus" | "refundAmount" | "holdExpiresAt" | "holdExpired" | "onlineStatus" | "source" | "paymentProvider">;

export function salesPeriod(days: number, now: Date) {
  const end = operatingDate(now);
  return { start: addOperatingDays(end, 1 - days), end };
}

export function ticketSales(local: SaleBooking[], online: SaleBooking[], days: number, now = new Date()) {
  const { start, end } = salesPeriod(days, now);
  const seen = new Set<string>();
  return [...local, ...online.map(row => ({ ...row, source: "vnpay" as const }))].flatMap(booking => {
    const day = operatingDate(new Date(booking.createdAt));
    if (day < start || day > end || seen.has(booking.id)) return [];
    seen.add(booking.id);
    const sandbox = booking.source === "vnpay";
    const status = ticketStatus({
      status: booking.status, paymentStatus: booking.paymentStatus,
      refundStatus: booking.refundStatus ?? null, holdExpired: booking.holdExpired,
      departureAt: Date.parse(booking.date + "T" + booking.departure.slice(0, 5) + ":00+07:00"),
      holdExpiresAt: booking.holdExpiresAt ? Date.parse(booking.holdExpiresAt) : null,
    }, booking.onlineStatus, now.getTime());
    // Older cancelled tickets can still carry a paid flag without any recorded refund.
    const paid = booking.paymentStatus === "Đã thanh toán" && status !== "Đã hủy" && status !== "Hết hạn";
    const pending = status === "Chờ thanh toán" || status === "Giao dịch đang xử lý";
    return [{
      id: booking.id, order: booking.customerOrderId ?? booking.id, day, createdAt: booking.createdAt,
      travelDay: booking.date, route: booking.routeLabel, sandbox, status, amount: booking.total,
      method: sandbox ? "VNPay Sandbox" : booking.paymentProvider ?? booking.paymentMethod,
      channel: booking.bookingChannel, seats: booking.seats.length,
      sold: status === "Thành công" ? booking.seats.length : 0,
      waiting: pending ? booking.seats.length : 0,
      due: pending ? booking.total : 0,
      gross: paid ? booking.total : 0,
      refunded: paid && status === "Vé đã hoàn tiền" ? Number(booking.refundAmount ?? 0) : 0,
    }];
  }).sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id));
}

export type TicketSale = ReturnType<typeof ticketSales>[number];

export function summarizeSales(rows: TicketSale[]) {
  const orders = new Set<string>();
  let gross = 0, refunded = 0, due = 0, waiting = 0, sold = 0;
  for (const row of rows) {
    orders.add(row.order);
    gross += row.gross;
    refunded += row.refunded;
    due += row.due;
    waiting += row.waiting;
    sold += row.sold;
  }
  return { orders: orders.size, sold, waiting, gross, due, refunded, net: gross - refunded };
}
