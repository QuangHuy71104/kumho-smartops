import assert from "node:assert/strict";
import test from "node:test";
import {
  fleetSummary,
  filterVehicles,
  vehicles,
  vehicleStatuses,
  vehicleTypes,
} from "../app/doi-xe/_lib/fleet.ts";
import {
  driverSummary,
  drivers,
  filterDrivers,
} from "../app/tai-xe/_lib/drivers.ts";
import {
  decodeChecklistStore,
  filterWorkOrders,
  maintenanceSummary,
  mileageAlerts,
  workOrders,
} from "../app/bao-duong/_lib/maintenance.ts";
import { maintenanceParts, modelKind } from "../app/bao-duong/_lib/maintenance-parts.ts";

test("fleet fixtures cover every supported vehicle class and lifecycle state", () => {
  assert.deepEqual(new Set(vehicles.map((vehicle) => vehicle.type)), new Set(vehicleTypes));
  assert.deepEqual(new Set(vehicles.map((vehicle) => vehicle.status)), new Set(vehicleStatuses));
  assert.equal(new Set(vehicles.map((vehicle) => vehicle.id)).size, vehicles.length);
  assert.ok(vehicles.every((vehicle) => /^\d{2}[A-Z]-\d{3}\.\d{2}$/.test(vehicle.id)));
  assert.ok(vehicles.every((vehicle) => vehicle.name.length >= 8 && vehicle.depot.length >= 8));
});

test("fleet filters and summary remain internally consistent", () => {
  const readyCoaches = filterVehicles(vehicles, "Universe", "Xe 45 chỗ", "Sẵn sàng");
  assert.ok(readyCoaches.length > 0);
  assert.ok(readyCoaches.every((vehicle) => vehicle.type === "Xe 45 chỗ" && vehicle.status === "Sẵn sàng"));
  assert.equal(fleetSummary.ready + fleetSummary.running + fleetSummary.maintenance, vehicles.length);
});

test("driver search, availability and compliance aggregates are deterministic", () => {
  const available = filterDrivers(drivers, "Nguyễn", "Sẵn sàng", "Tất cả");
  assert.ok(available.length > 0);
  assert.ok(available.every((driver) => driver.availability === "Sẵn sàng"));
  assert.equal(driverSummary.total, drivers.length);
  assert.equal(driverSummary.ready, drivers.filter((driver) => driver.availability === "Sẵn sàng").length);
  assert.ok(drivers.every((driver) => /^NVTX-\d{4}$/.test(driver.id)));
});

test("maintenance priority filters and mileage alerts expose actionable records", () => {
  const urgent = filterWorkOrders(workOrders, "", "Tất cả", "Khẩn");
  assert.ok(urgent.length > 0);
  assert.ok(urgent.every((order) => order.priority === "Khẩn"));
  assert.equal(maintenanceSummary.open, workOrders.filter((order) => order.status !== "Hoàn tất").length);
  assert.ok(mileageAlerts.every((order) => order.remainingKm <= order.dailyKm * 2));
});

test("maintenance local state decoder rejects malformed and oversized data", () => {
  const valid = { "BD-2608-031": { oil: true, brake: false } };
  assert.deepEqual(decodeChecklistStore(valid), valid);
  assert.deepEqual(decodeChecklistStore({ "BD-2612-001": { oil: false } }), { "BD-2612-001": { oil: false } });
  assert.equal(decodeChecklistStore({ "WO-LEGACY-1": { oil: true } }), null);
  assert.equal(decodeChecklistStore({ "BD-2608-031": { oil: "yes" } }), null);
  assert.equal(decodeChecklistStore([]), null);
});

test("maintenance parts use related work orders and saved checks with neutral unknown states", () => {
  const urgent = workOrders.find((order) => order.priority === "Khẩn");
  const parts = maintenanceParts([urgent], {});
  assert.equal(parts[0].id, "brakes");
  assert.equal(parts[0].level, "urgent");
  assert.equal(parts[0].order.id, urgent.id);
  assert(parts[0].checks.some(({ id, done }) => id === "pressure" && !done));
  assert.equal(parts.find(({ id }) => id === "tires").level, "unknown");

  const periodic = workOrders[0];
  assert.equal(maintenanceParts([periodic], {}).find(({ id }) => id === "tires").level, "inProgress");
  const updated = maintenanceParts([periodic], { [periodic.id]: { tyre: true } });
  assert.equal(updated.find(({ id }) => id === "tires").level, "checked");
  assert.equal(updated.find(({ id }) => id === "electrical").level, "inProgress");
  const truck = workOrders.find(({ job }) => job.includes("truyền động"));
  assert.equal(maintenanceParts([truck], {})[0].id, "transmission");
  assert.equal(maintenanceParts([truck], {}).find(({ id }) => id === "engine").level, "unknown");
  assert.equal(modelKind(periodic.vehicle), "minibus");
  assert.equal(modelKind(urgent.vehicle), "coach");
  assert.equal(modelKind(truck.vehicle), "truck");
});

test("the inspector flags a passed calendar deadline even before the odometer limit", () => {
  const planned = workOrders.find(({ id }) => id === "BD-2608-043");
  const fixture = { ...planned, dueDate: "25/08/2026", remainingKm: 2000 };
  const levelAt = (date) => maintenanceParts([fixture], {}, date).find(({ id }) => id === "tires").level;
  assert.equal(levelAt("2026-08-21"), "planned");
  assert.equal(levelAt("2026-08-24"), "due");
  assert.equal(levelAt("2026-08-25"), "urgent");
  assert.equal(maintenanceParts([{ ...fixture, status: "Hoàn tất" }], {}, "2026-08-29")[0].level, "checked");
});
