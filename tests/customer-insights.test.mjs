import assert from "node:assert/strict";
import test from "node:test";
import { addOperatingDays } from "../app/_lib/operating-time.ts";
import { measureCustomer } from "../app/khach-hang/_lib/customer-insights.ts";

const today = "2026-12-08";
const ago = (days) => addOperatingDays(today, -days);
const order = (days, value, status = "Hoàn tất") => ({ date: ago(days), value, status });

test("customer segments use completed orders and value inside the 365-day window", () => {
  assert.equal(measureCustomer([], [], [], today).segment, "Mới");
  assert.equal(measureCustomer([order(365, 60_000_000)], [], [], today).segment, "Tiềm năng");
  const completed = [order(0, 10_000_000), order(364, 10_000_000), ...Array.from({ length: 3 }, () => order(20, 10_000_000))];
  const result = measureCustomer([...completed, order(5, 1_000_000, "Đã hủy"), order(-1, 5_000_000)], [], [], today);
  assert.equal(result.segment, "Chiến lược");
  assert.equal(result.completedCount, 5);
  assert.equal(result.completedValue, 50_000_000);
  assert.equal(measureCustomer([...completed.slice(1), order(10, 9_999_999)], [], [], today).segment, "Thường xuyên");
  assert.equal(measureCustomer(completed.slice(0, 2), [], [], today).segment, "Tiềm năng");
});

test("customer risk distinguishes missing evidence, watch and high thresholds", () => {
  assert.equal(measureCustomer([], [], [], today).risk, "Chưa đủ dữ liệu");
  const paid = { dueDate: ago(20), paid: true };
  assert.equal(measureCustomer([], [paid], [], today).risk, "Thấp");
  assert.equal(measureCustomer([], [{ dueDate: ago(6), paid: false }], [], today).risk, "Theo dõi");
  assert.equal(measureCustomer([], [{ dueDate: ago(7), paid: false }], [], today).risk, "Cao");
  const cancelled = [order(89, 0, "Đã hủy"), order(10, 0, "Đã hủy")];
  const completed = Array.from({ length: 4 }, () => order(2, 1));
  assert.equal(measureCustomer([...cancelled, ...completed], [], [], today).risk, "Cao");
  assert.equal(measureCustomer([...cancelled, ...completed, order(2, 1)], [], [], today).risk, "Theo dõi");
});

test("satisfaction averages actual responses and requires two low responses for high risk", () => {
  assert.equal(measureCustomer([order(1, 9)], [], [], today).satisfaction, null);
  const one = [{ date: ago(2), rating: 1 }, { date: ago(90), rating: 5 }, { date: ago(-1), rating: 5 }];
  assert.equal(measureCustomer([], [], one, today).risk, "Theo dõi");
  const two = measureCustomer([], [], [...one, { date: ago(89), rating: 4 }], today);
  assert.equal(two.satisfaction, 2.5);
  assert.equal(two.feedbackCount, 2);
  assert.equal(two.risk, "Cao");
});
