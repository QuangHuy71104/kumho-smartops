import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { customerReturn } from "../lib/supabase/customer-return.ts";
import { bookingSearchHref, nearbyTravelDates, resolveBookingSearch } from "../app/dat-ve/_lib/booking-search.ts";
import { BOOKING_CUTOFF_MS, tripDepartureAt, tripSaleState } from "../app/_lib/ticket-sale.ts";
import { buildTicketTrips, seatsFor, ticketRoutes } from "../app/ve-xe/_lib/ticket-data.ts";
import { SEAT_CODE, SEAT_LAYOUTS } from "../app/ve-xe/_lib/seat-layout.ts";
import { translator } from "../app/(public)/_lib/language.ts";
import { listMyTickets } from "../lib/customer-orders.ts";

const read = (path) => readFile(path, "utf8");

test("My Tickets combines the account's sources by payment status and keeps their boarding passes separate", () => {
  const serverTime = Date.parse("2026-12-09T10:00:00+07:00");
  const ticket = (tripId, overrides = {}) => ({
    tripId, bookingId: tripId, departureAt: serverTime + 3_600_000, status: "Đã giữ chỗ",
    paymentStatus: "Chưa thanh toán", paymentMethod: null, ...overrides,
  });
  const order = (items, overrides = {}) => ({
    id: "KGO-261209-AA00000000", serverTime, status: "Chờ thanh toán", payment_method: "Tiền mặt", items, ...overrides,
  });
  const cashPass = { bookingId: "shared", code: "CASH" };
  const onlinePass = { bookingId: "shared", code: "ONLINE" };
  const paid = { paymentStatus: "Đã thanh toán" };
  const entries = listMyTickets([
    {
      orders: [
        order([ticket("shared", paid), ticket("cash-waiting")]),
        order([ticket("expired", { departureAt: serverTime - 1 })]),
      ],
      passes: [cashPass], viaVNPaySession: false,
    },
    {
      orders: [
        order([ticket("shared", paid), ticket("refunded", { ...paid, refundStatus: "refunded" })],
          { status: "Đã xác nhận", payment_method: "Ví điện tử", online_mode: "vnpay_sandbox" }),
        order([ticket("online-waiting"), ticket("cash-after-online", { paymentMethod: "Tiền mặt" })],
          { payment_method: "Ví điện tử", online_mode: "vnpay_sandbox", online_status: "pending" }),
      ],
      passes: [onlinePass, { bookingId: "refunded", code: "OLD" }], viaVNPaySession: true,
    },
  ]);
  assert.deepEqual(entries.map(({ group, method, status }) => [group, method, status]), [
    ["paid", "Tiền mặt", "Thành công"],
    ["unpaid", "Tiền mặt", "Chờ thanh toán"],
    ["paid", "VNPay", "Thành công"],
    ["refund", "VNPay", "Vé đã hoàn tiền"],
    ["unpaid", "VNPay", "Giao dịch đang xử lý"],
    ["unpaid", "Tiền mặt", "Giao dịch đang xử lý"],
    ["other", "Tiền mặt", "Hết hạn"],
  ]);
  assert.deepEqual(entries.map(({ passes }) => passes.map(({ code }) => code)), [["CASH"], [], ["ONLINE"], [], [], [], []]);
  assert.equal(entries[2].detailHref, "/lich-su-mua-ve/KGO-261209-AA00000000?ve=shared");
  assert.equal(entries[4].paymentHref, "/thanh-toan?don=KGO-261209-AA00000000");
  assert.equal(entries[6].paymentHref, null);
});

test("passenger localization preserves itinerary separators and interpolates known messages", () => {
  const pickup = "Quầy đón số 3 · Bến xe Miền Đông Mới";
  assert.equal(translator("vi")(pickup), pickup);
  assert.equal(translator("en")(pickup), "Boarding counter 3 · New Miền Đông Bus Station");
  assert.equal(translator("en")("Bến xe Miền Đông Mới → Bến xe Vũng Tàu"), "New Miền Đông Bus Station → Vũng Tàu Bus Station");
  assert.equal(translator("en")("Tài khoản của {name}", { name: "Minh Anh" }), "Account for Minh Anh");
});

test("KumhoGo customer website exposes trip search, seat selection and a persistent cart", async () => {
  const [page, client, cart] = await Promise.all([
    read("app/(public)/dat-ve/page.tsx"),
    read("app/dat-ve/CustomerBookingSite.tsx"),
    read("app/dat-ve/_lib/use-ticket-cart.ts"),
  ]);
  assert.match(page, /KumhoGo/);
  assert.match(cart, /kumhogo:cart:v1/);
  assert.match(client, /Tìm chuyến xe/);
  assert.match(client, /Thêm vào giỏ vé/);
  assert.match(client, /Đăng nhập Google để đặt vé/);
  assert.match(client, /\/api\/customer\/orders/);
});

test("booking search accepts catalog routes and real dates from shareable URLs", () => {
  const today = "2026-11-29";
  const catalog = {
    routes: [{ id: "RT-SG-BMT" }, { id: "RT-SG-VT" }],
    trips: [{ routeId: "RT-SG-BMT", date: "2026-12-02" }],
  };
  const selected = resolveBookingSearch(catalog, "RT-SG-VT", "2026-12-01", today);
  assert.deepEqual(selected, { routeId: "RT-SG-VT", date: "2026-12-01" });
  assert.equal(bookingSearchHref(selected), "/dat-ve?tuyen=RT-SG-VT&ngay=2026-12-01");
  for (const date of ["2026-02-30", "2026-13-01", "2026-11-28", ["2026-12-01"]]) {
    assert.deepEqual(resolveBookingSearch(catalog, "unknown", date, today), { routeId: "RT-SG-BMT", date: today });
  }
  assert.deepEqual(nearbyTravelDates("2026-12-01", today).map(({ date }) => date), [today, "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"]);
});

test("the evening timetable still has a trip for today's search at 20:17", () => {
  const today = "2026-11-29";
  const time = Date.parse(`${today}T20:17:00+07:00`);
  const trips = buildTicketTrips(today).filter((trip) => tripSaleState(trip, time) !== "departed");
  const search = resolveBookingSearch({ routes: [{ id: "RT-SG-VT" }, { id: "RT-SG-BMT" }], trips }, undefined, undefined, today);
  assert.deepEqual(search, { routeId: "RT-SG-BMT", date: today });
  const remaining = trips.filter((trip) => trip.date === today && trip.routeId === search.routeId);
  assert.deepEqual(remaining.map((trip) => trip.departure), ["22:30"]);
  assert.equal(tripSaleState(remaining[0], Date.parse(`${today}T22:00:00+07:00`)), "closed");
});

test("daily trips roll forward and close exactly 30 minutes before departure in Vietnam", () => {
  const trips = buildTicketTrips("2026-12-01");
  const followingDays = buildTicketTrips("2026-12-02");
  assert.equal(new Set(trips.map((trip) => trip.date)).size, 7);
  assert.equal(new Set(trips.map((trip) => trip.id)).size, trips.length);
  assert.equal(followingDays[0].id, trips.find((trip) => trip.date === "2026-12-02").id);
  const afterMidnight = { date: "2026-12-01", departure: "00:10" };
  const departure = tripDepartureAt(afterMidnight);
  assert.equal(new Date(departure).toISOString(), "2026-11-30T17:10:00.000Z");
  assert.equal(tripSaleState(afterMidnight, departure - BOOKING_CUTOFF_MS - 1), "open");
  assert.equal(tripSaleState(afterMidnight, departure - BOOKING_CUTOFF_MS), "closed");
  assert.equal(tripSaleState(afterMidnight, departure - 1), "closed");
  assert.equal(tripSaleState(afterMidnight, departure), "departed");
});

test("each route has distinct daily timetables and more departures on peak days", () => {
  const trips = buildTicketTrips("2026-11-30");
  const dates = [...new Set(trips.map(({ date }) => date))];
  for (const route of ticketRoutes) {
    const departures = dates.map((date) => trips.filter((trip) => trip.routeId === route.id && trip.date === date)
      .map(({ departure }) => departure).sort());
    assert.ok(departures.every((times) => times.length > 1 && new Set(times).size === times.length));
    assert.equal(new Set(departures.map((times) => times.join(","))).size, 7);
    assert.ok(departures[5].length > departures[1].length);
  }
  const sundayBmt = trips.filter((trip) => trip.routeId === "RT-SG-BMT" && trip.date === "2026-12-06");
  assert.deepEqual(sundayBmt.find(({ departure }) => departure === "17:00")?.arrival, "23:15");
  assert.deepEqual(sundayBmt.find(({ departure }) => departure === "22:30")?.arrival, "04:45");
});

test("the expanded catalog serves eight round-trip corridors with bookable seats", () => {
  assert.equal(ticketRoutes.length, 16);
  const trips = buildTicketTrips("2026-12-10");
  for (const route of ticketRoutes) {
    assert.ok(ticketRoutes.some(({ origin, destination }) => origin === route.destination && destination === route.origin));
    const departures = trips.filter(({ routeId }) => routeId === route.id);
    assert.ok(new Set(departures.map(({ seatLayout }) => seatLayout)).size >= 2);
    assert.ok(departures.every((trip) => trip.id.length <= 24 && trip.price > 0 && seatsFor(trip).length === trip.capacity));
  }
  const dlNightTrip = trips.find(({ routeId, date, departure }) => routeId === "RT-SG-DL" && date === "2026-12-10" && departure === "22:15");
  assert.equal(dlNightTrip.arrival, "05:00");
  assert.equal(dlNightTrip.dropoffPoint, "Bến xe Liên tỉnh Đà Lạt");
  assert.equal(translator("en")(dlNightTrip.dropoffPoint), "Đà Lạt Intercity Bus Station");
});

test("vehicle layouts use distinct seat codes on each deck and preserve legacy seats", () => {
  const trips = buildTicketTrips("2026-12-04");
  for (const [layout, config] of Object.entries(SEAT_LAYOUTS)) {
    const trip = trips.find((entry) => entry.seatLayout === layout);
    assert.ok(trip, `${layout} has a bookable trip`);
    const seats = seatsFor(trip);
    assert.equal(seats.length, trip.capacity);
    assert.equal(new Set(seats.map((seat) => seat.code)).size, trip.capacity);
    assert.equal(new Set(seats.map((seat) => seat.deck)).size, config.decks);
    assert.ok(seats.every((seat) => SEAT_CODE.test(seat.code) && seat.position.charCodeAt(0) - 64 <= config.columns));
    assert.deepEqual(seats.filter((seat) => seat.reserved).map((seat) => seat.code), trip.reservedSeats);
  }
  const cabin = trips.find((trip) => trip.seatLayout === "cabin" && trip.capacity === 22);
  const cabinSeats = seatsFor(cabin);
  assert.equal(cabinSeats.filter((seat) => seat.deck === 0).length, 11);
  assert.equal(cabinSeats.filter((seat) => seat.deck === 1).length, 11);
  assert.equal(cabinSeats.some((seat) => seat.code === "B06"), false);
  const legacy = seatsFor({ ...trips[0], seatLayout: undefined, capacity: 4 });
  assert.deepEqual(legacy.map((seat) => seat.code), ["A01", "B01", "C01", "D01"]);
});

test("customer checkout authenticates server-side and revalidates seats in one transaction", async () => {
  const [route, storage, counter, query] = await Promise.all([
    read("app/api/customer/orders/route.ts"),
    read("lib/server/db/passenger-bookings.ts"),
    read("app/api/manager/bookings/route.ts"),
    read("lib/server/db/customer-orders.ts"),
  ]);
  assert.match(route, /getCurrentAppUser/);
  assert.match(route, /requireSameHostMutation\(request\)/);
  assert.match(route, /readCustomerOrders\(\{ userId: user.id/);
  assert.match(query, /orders.auth_user_id = \$1/);
  for (const handler of [route, counter]) {
    assert.match(handler, /bookingTransaction/);
    assert.match(handler, /insertBooking/);
  }
  assert.match(storage, /BEGIN/);
  assert.match(storage, /FOR UPDATE OF trips/);
  assert.match(storage, /DELETE FROM public\.trip_reserved_seats WHERE booking_id = \$1/);
  assert.match(storage, /ticket_price/);
  assert.match(storage, /ROLLBACK/);
  assert.match(counter, /await requireManager\("booking:read"\)/);
  assert.match(counter, /await requireManager\("booking:create"\)/);
  assert.match(counter, /await requireManager\(bookingCommandPermission\[command.action\]\)/);
  assert.doesNotMatch(route, /totalAmount:\s*z\./);
});

test("Google customers and issued manager credentials use separate sign-in routes", async () => {
  const [google, admin, signout, shell] = await Promise.all([
    read("app/auth/customer/google/route.ts"),
    read("app/auth/admin/login/route.ts"),
    read("app/auth/admin/signout/route.ts"),
    read("app/_components/PortalShell.tsx"),
  ]);
  assert.match(google, /provider: "google"/);
  assert.match(admin, /signInWithPassword/);
  assert.match(admin, /!isStaffRole\(await profileRole\(data\.user\)\)/);
  assert.match(admin, /location: bookingPath\(`\/quan-tri\/dang-nhap\?error=\$\{reason\}`\)/);
  assert.match(admin, /location: bookingPath\("\/quan-tri"\)/);
  assert.match(signout, /location: bookingPath\("\/"\)/);
  assert.match(shell, /!isStaffRole\(appUser\.role\)/);
  assert.match(shell, /quan-tri\/dang-nhap/);
  assert.equal(customerReturn("/#gio-ve"), "/dat-ve#gio-ve");
  assert.equal(customerReturn("/#ho-tro"), "/ho-tro");
  assert.equal(customerReturn("/ho-tro"), "/ho-tro");
  assert.equal(customerReturn("/ve-cua-toi"), "/ve-cua-toi");
  const itinerary = "/dat-ve?tuyen=RT-SG-BMT&ngay=2026-12-01#gio-ve";
  assert.equal(customerReturn(itinerary), itinerary);
  assert.equal(customerReturn(itinerary.replace("#gio-ve", "&next=//invalid.test#gio-ve")), "/");
  assert.equal(customerReturn("//invalid.test"), "/");
  assert.equal(customerReturn("/quan-tri"), "/");
});
