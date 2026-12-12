import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { timetableCsv, TIMETABLE_COLUMNS } from "../lib/timetable-csv.ts";
import { supportStatus } from "../lib/support-request.ts";

const header = TIMETABLE_COLUMNS.join(",");
const trip = 'RT-SG-VT,2026-12-20,08:00,10:00,"Xe 01, tầng dưới",Tiêu chuẩn,Bến A,Bến B,30,250000,seated';

test("CSV import supports Excel UTF-8 and validates every row before opening sales", () => {
  assert.equal(timetableCsv("\uFEFF" + header + "\r\n" + trip)[0].vehicle, "Xe 01, tầng dưới");
  assert.throws(() => timetableCsv(header + "\n" + trip + "\nRT-SG-VT,2026-12-20"), /Dòng 3/u);
  assert.throws(() => timetableCsv(header + '\nRT-SG-VT,"abc'), /sai định dạng/u);
  assert.throws(() => timetableCsv([header, ...Array(101).fill(trip)].join("\n")), /100 chuyến/u);
});

test("support progresses from received, to in progress, to resolved", () => {
  assert.equal(supportStatus(null, null), "Đã tiếp nhận");
  assert.equal(supportStatus(new Date(), null), "Đang xử lý");
  assert.equal(supportStatus(null, new Date()), "Đã giải quyết");
});

test("the managed sale refuses unpublished trips and preserves changes inside a booking transaction", async () => {
  const [bookings, catalog, handler] = await Promise.all([
    readFile(new URL("../lib/server/db/passenger-bookings.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/db/relational-workspace-state.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/customer/tickets/change/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(bookings, /published_at IS NOT NULL AND trips.sales_suspended_at IS NULL/);
  assert.match(catalog, /published_at IS NOT NULL AND sales_suspended_at IS NULL/);
  assert.doesNotMatch(catalog, /ensureDailyTicketTrips/);
  assert.match(bookings, /INSERT INTO public.passenger_ticket_changes/);
  assert.match(handler, /bookingTransaction\(\(client\) => changePassengerTrip/);
});
