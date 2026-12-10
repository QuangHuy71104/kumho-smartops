import assert from "node:assert/strict";
import test from "node:test";
import { cancellationDeadline, ticketDetailHref, ticketStatus, TICKET_STATUSES } from "../lib/customer-orders.ts";
import { customerReturn } from "../lib/supabase/customer-return.ts";

const departureAt = Date.parse("2026-12-09T17:00:00+07:00");
const ticket = { departureAt, status: "Đã giữ chỗ", paymentStatus: "Chưa thanh toán", refundStatus: null };

test("ticket cancellation has distinct deadlines for paid reservations and unpaid holds", () => {
  assert.equal(cancellationDeadline(departureAt, "Chưa thanh toán"), Date.parse("2026-12-09T15:00:00+07:00"));
  assert.equal(cancellationDeadline(departureAt, "Đã thanh toán"), Date.parse("2026-12-08T17:00:00+07:00"));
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
