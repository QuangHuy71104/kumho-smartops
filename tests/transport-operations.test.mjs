import assert from "node:assert/strict";
import test from "node:test";
import { demandEstimate, membership, saving } from "../lib/transport-rules.ts";
import { staffCan } from "../lib/staff-access.ts";

test("drivers have boarding and assigned trip access only", () => {
  for (const p of ["dashboard:read", "trip:operate", "trip:scan"]) assert.ok(staffCan("driver", p));
  for (const p of [
    "timetable:manage",
    "booking:read",
    "booking:refund",
    "invoice:read",
    "cash:operate",
    "staff:manage",
    "vehicle:manage",
  ])
    assert.equal(staffCan("driver", p), false);
  assert.equal(staffCan("customer", "trip:operate"), false);
  assert.equal(staffCan("dispatcher", "cash:operate"), false);
});
test("loyalty thresholds are inclusive", () => {
  assert.deepEqual(
    [0, 1999999, 2000000, 5000000, 10000000].map((n) => membership(n).name),
    ["Member", "Member", "Silver", "Gold", "Platinum"],
  );
});
test("savings respect the cap and whole VND across seats", () => {
  assert.equal(saving(900000, 3, { cap: 50000, percent: 10 }), 49998);
  assert.equal(saving(900000, 3, { cap: 100000, percent: 5 }), 45000);
  assert.equal(saving(0, 1, { cap: 5000, percent: 5 }), 0);
  assert.throws(() => saving(900000, 1, { cap: -1, percent: 30 }));
});
test("insufficient demand history does not create a forecast", () => {
  assert.equal(demandEstimate(6, 120, 120), null);
  assert.equal(demandEstimate(7, 0, 0), null);
  assert.deepEqual(demandEstimate(10, 180, 200), { seats: 18, occupancy: 90, suggestExtra: true });
  assert.equal(demandEstimate(10, 179, 200).suggestExtra, false);
});
