import assert from "node:assert/strict";
import test from "node:test";
import { listMyTickets, changeDeadline, cancellationDeadline, ticketDetailHref, ticketStatus, TICKET_STATUSES } from "../lib/customer-orders.ts";
import { customerReturn } from "../lib/supabase/customer-return.ts";

const departureAt = Date.parse("2026-12-09T17:00:00+07:00");
const ticket = { departureAt, status: "Đã giữ chỗ", paymentStatus: "Chưa thanh toán", refundStatus: null };

test("ticket cancellation is available until two hours before departure for both paid and unpaid tickets", () => {
  assert.equal(cancellationDeadline(departureAt, "Chưa thanh toán"), Date.parse("2026-12-09T15:00:00+07:00"));
  assert.equal(cancellationDeadline(departureAt, "Đã thanh toán"), Date.parse("2026-12-09T15:00:00+07:00"));
});

test("ticket history displays distinct booking, transaction and refund states", () => {
  const cases = [
    [{ status: null }, null, "Chưa xác định"],
    [{ status: "Đã hủy" }, null, "Đã hủy"],
    [{}, "pending", "Giao dịch đang xử lý"],
    [{ paymentStatus: "Đã thanh toán" }, "paid", "Thành công"],
    [{ departureAt: departureAt - 1 }, null, "Hết hạn"],
    [{ departureAt: departureAt + 1 }, null, "Chờ thanh toán"],
    [{ status: "Đã hủy", refundStatus: "refunded" }, "paid", "Vé đã hoàn tiền"],
    [{ status: "Đã hủy", refundStatus: "pending" }, "paid", "Đang hoàn tiền"],
  ];
  assert.deepEqual(cases.map(([fields, onlineStatus, expected]) => {
    const status = ticketStatus({ ...ticket, ...fields }, onlineStatus, departureAt);
    assert.equal(status, expected);
    return status;
  }), [...TICKET_STATUSES]);
});

test("ticket details survive Google sign-in only through canonical account URLs", () => {
  const url = ticketDetailHref("KGO-261205-AAAAAAAAAA", "BK-261205-AAAAAAAAAA-1");
  assert.equal(customerReturn(url), url);
  assert.equal(customerReturn(url.replace("BK-", "BAD-")), "/");
  assert.equal(customerReturn(url + "&next=//external.test"), "/");
});

test("a timed website hold expires independently of its departure", () => {
  const holdExpiresAt = departureAt - 3_600_000;
  const reservation = { ...ticket, holdExpiresAt };
  assert.equal(ticketStatus(reservation, null, holdExpiresAt - 1), "Chờ thanh toán");
  assert.equal(ticketStatus(reservation, null, holdExpiresAt), "Hết hạn");
  assert.equal(ticketStatus({ ...reservation, status: "Đã hủy", holdExpired: true }, null, holdExpiresAt), "Hết hạn");
  assert.equal(ticketStatus({ ...reservation, status: "Đã hủy" }, null, holdExpiresAt), "Đã hủy");
  assert.equal(ticketStatus({ ...reservation, paymentStatus: "Đã thanh toán" }, null, holdExpiresAt), "Thành công");
});

test("My Tickets uses the server clock for online cancellations and hides obsolete passes", () => {
  const paid = { ...ticket, bookingId: "BK-1", paymentStatus: "Đã thanh toán" };
  const deadline = cancellationDeadline(departureAt, paid.paymentStatus);
  assert.equal(changeDeadline(departureAt, paid.paymentStatus), departureAt - 24 * 3600000);
  const entry = (item, overrides = {}) => listMyTickets([{
    viaVNPaySession: true, passes: [{ bookingId: "BK-1" }],
    orders: [{ id: "KGO-261209-AA00000000", items: [item], serverTime: deadline, ...overrides }],
  }])[0];
  assert.equal(entry(paid).canCancel, true);
  assert.equal(entry(paid, { serverTime: deadline + 1 }).canCancel, false);
  assert.equal(entry(paid, { counterChannel: "Tại quầy" }).canCancel, false);
  assert.equal(entry({ ...ticket, bookingId: "BK-1" }, { online_status: "review" }).canCancel, false);
  for (const refundStatus of ["pending", "refunded"]) {
    const cancelled = entry({ ...paid, status: "Đã hủy", refundStatus });
    assert.equal(cancelled.canCancel, false);
    assert.deepEqual(cancelled.passes, []);
  }
});
