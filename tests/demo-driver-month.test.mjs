import assert from "node:assert/strict";
import test from "node:test";
import { demoMonthBounds, planDemoDriverMonth } from "../scripts/plan-demo-driver-month.mjs";

const driver = {
  id: "NVTX-0013", availability: "Sẵn sàng", shift: "Ca đêm", shift_window: "21:30–05:30",
  home_base: "Bến xe Miền Đông Mới", license_expiry: "2028-07-01",
};

test("the December plan keeps overnight times and rotates two rest days", () => {
  const plan = planDemoDriverMonth("2026-12", [driver], []);
  assert.deepEqual(demoMonthBounds("2026-12"), { first: "2026-12-01", until: "2027-01-01" });
  assert.throws(() => demoMonthBounds("2026-13"));
  assert.equal(plan[0].starts_at, "2026-12-01T21:30:00+07:00");
  assert.equal(plan[0].ends_at, "2026-12-02T05:30:00+07:00");
  assert.ok(plan.at(-1).starts_at.startsWith("2026-12-31"));
  assert.equal(plan.length, 23);
  for (let day = 1; day <= 25; day++) {
    const inWeek = plan.filter((shift) => {
      const date = Number(shift.starts_at.slice(8, 10));
      return date >= day && date < day + 7;
    });
    assert.equal(inWeek.length, 5);
  }
  assert.deepEqual(planDemoDriverMonth("2026-12", [driver], plan), []);
});

test("existing work, time off and expired licenses are respected", () => {
  const work = { driver_id: driver.id, starts_at: "2026-12-03T05:00:00+07:00", ends_at: "2026-12-03T14:00:00+07:00" };
  const plan = planDemoDriverMonth("2026-12", [
    { ...driver, license_expiry: "2026-11-30" },
    { ...driver, id: "NVTX-0014", availability: "Nghỉ phép" },
  ], [work]);
  assert.ok(plan.length > 0);
  assert.ok(plan.every((shift) => shift.driver_id === driver.id && shift.duties.includes("không lái xe")));
  assert.ok(plan.every((shift) => !/^2026-12-0[23]/u.test(shift.starts_at)));
  assert.ok(plan.some((shift) => shift.starts_at.startsWith("2026-12-04")));
});
