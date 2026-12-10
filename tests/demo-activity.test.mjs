import assert from "node:assert/strict";
import test from "node:test";
import { addOperatingDays } from "../app/_lib/operating-time.ts";
import { extraCrewDuties, extraTripKey, isExtraTripId } from "../app/ve-xe/_lib/extra-service.ts";
import { buildTicketTrips } from "../app/ve-xe/_lib/ticket-data.ts";
import { findNews, localizeNews, recentNews } from "../app/(public)/tin-tuc/articles.ts";
import { formatContactPhone } from "../lib/passenger-contact.ts";
import { demoCustomerNames } from "../scripts/demo-customer-names.mjs";

test("ten additional departures use seven shifts and fourteen drivers across the rotation", () => {
  const first = "2026-12-10";
  const dates = Array.from({ length: 7 }, (_, index) => addOperatingDays(first, index));
  const trips = buildTicketTrips(first);
  const drivers = new Map();
  const previousTerminals = new Map();
  for (const date of dates) {
    const duties = extraCrewDuties(date);
    assert.equal(duties.length, 7);
    assert.equal(new Set(duties.map(({ driverId }) => driverId)).size, 7);
    assert.equal(new Set(duties.map(({ vehicleId }) => vehicleId)).size, 7);
    const dayTrips = trips.filter((trip) => trip.date === date);
    assert.equal(dayTrips.filter(({ id }) => isExtraTripId(id)).length, 10);
    assert.equal(new Set(dayTrips.map(({ routeId, departure }) => routeId + departure)).size, dayTrips.length);
    for (const duty of duties) {
      assert.ok(duty.legs.reduce((total, leg) => total + leg.minutes, 0) <= 480);
      const start = Date.parse(duty.startsAt);
      const end = Date.parse(duty.endsAt);
      assert.ok(end - start <= 10 * 3_600_000);
      if (drivers.has(duty.driverId)) assert.ok(start - drivers.get(duty.driverId) >= 12 * 3_600_000);
      drivers.set(duty.driverId, end);
      const departure = dayTrips.find(({ id }) => id.endsWith(extraTripKey(duty.legs[0])));
      const arrival = dayTrips.find(({ id }) => id.endsWith(extraTripKey(duty.legs.at(-1))));
      for (const resource of [duty.driverId, duty.vehicleId]) {
        if (previousTerminals.has(resource)) assert.equal(previousTerminals.get(resource), departure.pickupPoint);
        previousTerminals.set(resource, arrival.dropoffPoint);
      }
    }
  }
  assert.equal(drivers.size, 14);
});

test("each Vietnam calendar day publishes a stable and bilingual travel guide", () => {
  const today = "2026-12-12";
  const [lead, previous] = recentNews(today);
  assert.equal(lead.publishedAt, today);
  assert.equal(previous.publishedAt, "2026-12-11");
  assert.notEqual(lead.title, previous.title);
  assert.equal(findNews(previous.slug, today).title, previous.title);
  assert.match(localizeNews(lead, "en").title, /Travel to/);
  assert.match(lead.action.href, /^\/lich-trinh\?tuyen=RT-/u);
  assert.equal(findNews("cam-nang-2027-02-30", "2027-03-02"), undefined);
  assert.equal(findNews("cam-nang-2026-12-13", today), undefined);
  assert.equal(formatContactPhone("14155550101"), "+1 (415) 555-0101");
  assert.equal(formatContactPhone("0909001234"), "0909001234");
});

test("demo customer names span distinct names and lengths", () => {
  const names = demoCustomerNames.map((name) => name.split(" "));
  assert.equal(demoCustomerNames.length, 180);
  assert.equal(new Set(demoCustomerNames).size, 180);
  assert.ok(new Set(names.map(([first]) => first)).size >= 40);
  assert.ok(new Set(names.map((name) => name.at(-1))).size >= 95);
  assert.deepEqual([...new Set(names.map((name) => name.length))].sort(), [2, 3, 4]);
});
