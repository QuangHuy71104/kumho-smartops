import assert from "node:assert/strict";
import test from "node:test";
import { attendanceLabel, dateTimeField, localTimestamp, monthWindow, workedMinutes } from "../app/tai-xe/_lib/workforce.ts";
import { operationsContactInput } from "../lib/server/http/operations-input.ts";

test("workforce calendar has all local days for leap months and year transitions", () => {
  assert.equal(monthWindow("2028-02").days.length, 29);
  const december = monthWindow("2026-12");
  assert.equal(december.days.at(-1), "2026-12-31");
  assert.equal(december.following, "2027-01");
  assert.equal(december.previous, "2026-11");
});

test("overnight attendance duration and lateness use recorded times in Vietnam", () => {
  const startsAt = localTimestamp("2026-12-10T22:00");
  const checkedInAt = localTimestamp("2026-12-10T22:05");
  const checkedOutAt = localTimestamp("2026-12-11T06:10");
  const attendance = { attendance: "present", startsAt, checkedInAt, checkedOutAt };
  assert.equal(startsAt, "2026-12-10T15:00:00.000Z");
  assert.equal(dateTimeField(checkedOutAt), "2026-12-11T06:10");
  assert.equal(workedMinutes(attendance), 485);
  assert.equal(attendanceLabel(attendance), "Đã chấm · vào muộn");
  assert.equal(attendanceLabel({ ...attendance, attendance: "pending" }), "Chưa chấm công");
});

test("operations require a named phone contact for new records and allow optional email", () => {
  assert.equal(operationsContactInput.safeParse({ name: "Thiếu điện thoại" }).success, false);
  assert.equal(operationsContactInput.safeParse({ name: "Nguyễn Minh", phone: "0900112233", email: "bad@" }).success, false);
  assert.deepEqual(operationsContactInput.parse({ name: "Nguyễn Minh", phone: "+84 900 112 233" }), { name: "Nguyễn Minh", phone: "0900112233" });
});
