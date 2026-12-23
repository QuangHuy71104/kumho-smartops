import type { BoardingPass } from "./boarding-pass.ts";
import type { MapPoint } from "./passenger-contact.ts";

export const ORDER_CODE = /^KGO-[0-9]{6}-[A-F0-9]{10}$/u;
export const BOOKING_CODE = /^BK-[A-Z0-9-]{1,29}$/u;
export const UNPAID_CANCELLATION_HOURS = 2;
export const PAID_CANCELLATION_HOURS = 2;

export const TICKET_STATUSES = [
  "Chưa xác định", "Đã hủy", "Giao dịch đang xử lý", "Thành công",
  "Hết hạn", "Chờ thanh toán", "Vé đã hoàn tiền", "Đang hoàn tiền",
] as const;

export function cancellationHours(paymentStatus: string | null) {
  return paymentStatus === "Đã thanh toán" ? PAID_CANCELLATION_HOURS : UNPAID_CANCELLATION_HOURS;
}

export function cancellationDeadline(departureAt: number, paymentStatus: string | null) {
  return departureAt - cancellationHours(paymentStatus) * 3_600_000;
}

export function changeDeadline(departureAt: number, paymentStatus: string | null) {
  return departureAt - (paymentStatus === "Đã thanh toán" ? 24 : UNPAID_CANCELLATION_HOURS) * 3_600_000;
}

export function ticketStatus(ticket: Pick<CustomerTicket, "refundStatus" | "holdExpired" | "status" | "paymentStatus" | "departureAt" | "holdExpiresAt">, onlineStatus: CustomerOrder["online_status"], now: number): typeof TICKET_STATUSES[number] {
  if (ticket.refundStatus === "refunded") return "Vé đã hoàn tiền";
  if (ticket.refundStatus === "pending") return "Đang hoàn tiền";
  if (ticket.holdExpired) return "Hết hạn";
  if (ticket.status === "Đã hủy") return "Đã hủy";
  if (ticket.status !== "Đã giữ chỗ") return "Chưa xác định";
  if (ticket.paymentStatus === "Đã thanh toán") return "Thành công";
  if (onlineStatus === "review") return "Giao dịch đang xử lý";
  if (ticket.holdExpiresAt != null && ticket.holdExpiresAt <= now) return "Hết hạn";
  if (onlineStatus === "pending") return "Giao dịch đang xử lý";
  if (ticket.paymentStatus !== "Chưa thanh toán" || !Number.isFinite(ticket.departureAt)) return "Chưa xác định";
  return ticket.departureAt <= now ? "Hết hạn" : "Chờ thanh toán";
}

export function ticketDetailHref(orderId: string, bookingId?: string | null) {
  return `/lich-su-mua-ve/${encodeURIComponent(orderId)}${bookingId ? `?ve=${encodeURIComponent(bookingId)}` : ""}`;
}

export type CustomerTicket = {
  bookingId: string | null;
  tripId: string;
  routeId: string | null;
  routeLabel: string;
  date: string;
  departure: string;
  departureAt: number;
  seats: string[];
  lineTotal: number | string;
  status: string | null;
  paymentStatus: string | null;
  paymentMethod: string | null;
  holdExpiresAt?: number | null;
  holdExpired?: boolean;
  pickupPoint: string | null;
  dropoffPoint: string | null;
  transferFee?: number | string | null;
  transferAddress?: string | null;
  transferPoint?: MapPoint | null;
  refundedAt?: string | null;
  refundStatus: "pending" | "refunded" | null;
  refundAmount: number | string | null;
};

export function normalizeBookingPhone(value: string) {
  const digits = value.replace(/[^0-9]/gu, "");
  return digits.replace(/^(?:0084|84)([0-9]{9,10})$/u, "0$1");
}

export type CustomerOrder = {
  viaVNPaySession?: boolean;
  counterChannel?: string;
  id: string;
  status: "Chờ thanh toán" | "Đã xác nhận" | "Đã hủy";
  payment_status: "Chưa thanh toán" | "Thanh toán một phần" | "Đã thanh toán";
  payment_method: string;
  total_amount: number | string;
  balance: string;
  created_at: string;
  serverTime: number;
  expired: boolean;
  online_status?: "pending" | "failed" | "paid" | "review" | null;
  online_mode?: "live" | "sandbox" | "demo" | "vnpay_sandbox" | null;
  contact?: { name: string; phone: string; email: string };
  items: CustomerTicket[];
};
export type MyTicketData = { orders: CustomerOrder[]; passes: BoardingPass[] };
export type MyTicketSource = MyTicketData & { viaVNPaySession: boolean };
export type MyTicketGroup = "paid" | "unpaid" | "refund" | "other";

export function paymentMethod(ticket: CustomerTicket, order: CustomerOrder) {
  const method = ticket.paymentMethod ?? order.payment_method;
  if (method !== "Ví điện tử") return method;
  if (order.viaVNPaySession || order.online_mode === "vnpay_sandbox") return "VNPay";
  return order.online_mode === "live" || order.online_mode === "sandbox" ? "OnePay" : method;
}

export function mayCancelTicket(order: CustomerOrder, ticket: CustomerTicket) {
  const status = ticketStatus(ticket, order.online_status, order.serverTime);
  return !!ticket.bookingId && !order.counterChannel && (status === "Thành công" || status === "Chờ thanh toán")
    && order.online_status !== "review" && order.online_status !== "pending"
    && order.serverTime <= cancellationDeadline(ticket.departureAt, ticket.paymentStatus);
}

export function listMyTickets(sources: MyTicketSource[]) {
  return sources.flatMap(({ orders, passes, viaVNPaySession }) => {
    const boardingPasses = Map.groupBy(passes, ({ bookingId }) => bookingId);
    return orders.flatMap((order) => order.items.map((ticket) => {
      const status = ticketStatus(ticket, order.online_status, order.serverTime);
      const group: MyTicketGroup = ticket.refundStatus ? "refund" : status === "Thành công" ? "paid"
        : status === "Chờ thanh toán" || status === "Giao dịch đang xử lý" ? "unpaid" : "other";
      const canPay = group === "unpaid" && order.status === "Chờ thanh toán";
      return {
        orderId: order.id, ticket, status, group, viaVNPaySession,
        method: paymentMethod(ticket, order),
        canCancel: mayCancelTicket(order, ticket),
        upcoming: ticket.departureAt > order.serverTime,
        detailHref: ticketDetailHref(order.id, ticket.bookingId),
        paymentHref: canPay ? `/thanh-toan?don=${encodeURIComponent(order.id)}` : null,
        passes: group === "paid" && ticket.bookingId ? boardingPasses.get(ticket.bookingId) ?? [] : [],
      };
    }));
  }).sort((left, right) => {
    if (left.upcoming !== right.upcoming) return left.upcoming ? -1 : 1;
    return left.upcoming ? left.ticket.departureAt - right.ticket.departureAt : right.ticket.departureAt - left.ticket.departureAt;
  });
}

export function purchaseHistory(local: CustomerOrder[], online: CustomerOrder[], code = "") {
  const orders = new Map<string, CustomerOrder>();
  for (const order of online) orders.set(order.id, { ...order, viaVNPaySession: true });
  for (const order of local) orders.set(order.id, order);
  return [...orders.values()].flatMap(order => {
    if (!code || order.id.includes(code)) return [order];
    const items = order.items.filter(item => item.bookingId?.includes(code));
    return items.length ? [{ ...order, items }] : [];
  }).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
}
