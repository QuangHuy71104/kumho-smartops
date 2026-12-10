import assert from "node:assert/strict";
import test from "node:test";
import { attendanceLabel, dateTimeField, localTimestamp, monthWindow, workedMinutes } from "../app/tai-xe/_lib/workforce.ts";
import { operationsContactInput } from "../lib/server/http/operations-input.ts";
import { calculateDriverCompliance, COMPLIANCE_DOCUMENTS } from "../app/tai-xe/_lib/compliance.ts";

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

const complianceProfile = {
  hasLicenseDetails: true, licenseDate: "2027-12-15",
  documents: COMPLIANCE_DOCUMENTS.map(({ label }) => ({ label, state: "Hợp lệ", note: "" })),
};
const scoringTime = new Date("2026-12-10T09:00:00+07:00");

test("unconfirmed, future and approved leave shifts do not count as violations", () => {
  const ended = { startsAt: "2026-12-01T08:00:00+07:00", endsAt: "2026-12-01T16:00:00+07:00", checkedInAt: null, checkedOutAt: null };
  const report = calculateDriverCompliance(complianceProfile, [
    { ...ended, attendance: "pending" },
    { ...ended, attendance: "leave" },
    { ...ended, attendance: "pending", endsAt: "2026-12-10T16:00:00+07:00" },
    { ...ended, attendance: "absent", startsAt: "2026-11-30T22:00:00+07:00", endsAt: "2026-12-01T06:00:00+07:00" },
  ], scoringTime);
  assert.equal(report.month, "2026-12");
  assert.equal(report.total, null);
  assert.equal(report.documentPoints, 50);
  assert.deepEqual([report.marked, report.pending, report.leave], [0, 1, 1]);
});

test("the score reacts to lateness, missing check-out, absence and document status", () => {
  const shift = { startsAt: "2026-12-08T22:00:00+07:00", endsAt: "2026-12-09T06:00:00+07:00", attendance: "present",
    checkedInAt: "2026-12-08T22:05:00+07:00", checkedOutAt: "2026-12-09T05:55:00+07:00" };
  assert.equal(calculateDriverCompliance(complianceProfile, [shift], scoringTime).total, 100);
  const report = calculateDriverCompliance({
    ...complianceProfile, licenseDate: "2027-01-09",
    documents: complianceProfile.documents.map((document, i) => i === 1 ? { ...document, state: "Cần bổ sung" } : document),
  }, [
    shift, { ...shift, checkedInAt: "2026-12-08T22:06:00+07:00", checkedOutAt: null },
    { ...shift, attendance: "absent", checkedInAt: null, checkedOutAt: null },
  ], scoringTime);
  assert.deepEqual(report.criteria.map(({ points }) => points), [15, 0, 10, 17, 5, 3]);
  assert.equal(report.total, 50);
  const expired = calculateDriverCompliance({ ...complianceProfile, licenseDate: "2026-12-09" }, [shift], scoringTime);
  assert.equal(expired.criteria[0].points, 0);
  const unverified = calculateDriverCompliance({ ...complianceProfile, documents: complianceProfile.documents.slice(1) }, [shift], scoringTime);
  assert.equal(unverified.criteria[0].points, 0);
});
