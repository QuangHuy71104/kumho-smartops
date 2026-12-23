import assert from "node:assert/strict";
import test from "node:test";
import { purchaseHistory, paymentMethod } from "../lib/customer-orders.ts";
import { summarizeSales, ticketSales } from "../lib/ticket-sales.ts";

const now = new Date("2026-12-24T00:30:00+07:00");
const booking = {
  id: "BK-1", customerOrderId: "KGO-1", total: 320000, seats: ["A01", "A02"],
  createdAt: "2026-12-23T17:15:00Z", date: "2027-01-02", departure: "18:00",
  status: "Đã giữ chỗ", paymentStatus: "Đã thanh toán",
};

test("history combines both sources, sorts by purchase, and matches an individual ticket", () => {
  const local = { id: "KGO-1", created_at: "2026-12-22T00:00:00Z", items: [{ bookingId: "BK-1" }] };
  const online = { id: "KGO-2", created_at: booking.createdAt, payment_method: "Ví điện tử",
    items: [{ bookingId: "BK-2" }, { bookingId: "BK-3" }] };
  const all = purchaseHistory([local], [online, local]);
  assert.deepEqual(all.map(o => o.id), ["KGO-2", "KGO-1"]);
  assert.equal(all[0].viaVNPaySession, true);
  assert.equal(paymentMethod(all[0].items[0], all[0]), "VNPay");
  assert.deepEqual(purchaseHistory([local], [online], "BK-3")[0].items, [online.items[1]]);
  assert.equal(purchaseHistory([local], [online], "KGO-2")[0].items.length, 2);
});

test("advance purchases use the Vietnam booking day and count an order only once", () => {
  const rows = ticketSales([booking, { ...booking, id: "BK-2", paymentStatus: "Chưa thanh toán" },
    { ...booking, id: "BK-3", createdAt: "2026-12-17T16:59:59Z" }], [booking], 7, now);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].day, "2026-12-24");
  assert.deepEqual(summarizeSales(rows), { orders: 1, sold: 2, waiting: 2, gross: 320000,
    due: 320000, refunded: 0, net: 320000 });
});

test("cancelled and expired tickets have no balance and sandbox refunds use actual amounts", () => {
  const cancelled = { ...booking, status: "Đã hủy" };
  const expired = { ...booking, id: "BK-2", paymentStatus: "Chưa thanh toán",
    holdExpiresAt: "2026-12-24T00:25:00+07:00", onlineStatus: "pending" };
  const refund = { ...cancelled, id: "BK-3", refundStatus: "refunded", refundAmount: 250000 };
  const rows = ticketSales([cancelled, expired], [refund], 30, now);
  const local = summarizeSales(rows.filter(row => !row.sandbox));
  const online = summarizeSales(rows.filter(row => row.sandbox));
  assert.equal(local.net, 0);
  assert.equal(local.due, 0);
  assert.equal(online.net, 70000);
  assert.equal(online.sold, 0);
});
