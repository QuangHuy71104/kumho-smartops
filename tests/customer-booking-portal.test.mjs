import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { customerReturn } from "../lib/supabase/customer-return.ts";

const read = (path) => readFile(path, "utf8");

test("KumhoGo customer website exposes trip search, seat selection and a persistent cart", async () => {
  const [page, client] = await Promise.all([
    read("app/(public)/dat-ve/page.tsx"),
    read("app/dat-ve/CustomerBookingSite.tsx"),
  ]);
  assert.match(page, /KumhoGo/);
  assert.match(client, /kumhogo:cart:v1/);
  assert.match(client, /Tìm chuyến xe/);
  assert.match(client, /Thêm vào giỏ vé/);
  assert.match(client, /Đăng nhập Google để đặt vé/);
  assert.match(client, /\/api\/customer\/orders/);
});

test("customer checkout authenticates server-side and revalidates seats in one transaction", async () => {
  const [route, storage, counter] = await Promise.all([
    read("app/api/customer/orders/route.ts"),
    read("lib/server/db/passenger-bookings.ts"),
    read("app/api/manager/bookings/route.ts"),
  ]);
  assert.match(route, /getCurrentAppUser/);
  assert.match(route, /requireSameHostMutation\(request\)/);
  assert.match(route, /WHERE orders.auth_user_id = \$1/);
  for (const handler of [route, counter]) {
    assert.match(handler, /bookingTransaction/);
    assert.match(handler, /insertBooking/);
  }
  assert.match(storage, /BEGIN/);
  assert.match(storage, /FOR UPDATE OF trips/);
  assert.match(storage, /DELETE FROM public\.trip_reserved_seats WHERE booking_id = \$1/);
  assert.match(storage, /ticket_price/);
  assert.match(storage, /ROLLBACK/);
  assert.equal(counter.match(/await requireManager\(\)/g)?.length, 3);
  assert.doesNotMatch(route, /totalAmount:\s*z\./);
});

test("Google customers and issued manager credentials use separate sign-in routes", async () => {
  const [google, admin, shell] = await Promise.all([
    read("app/auth/customer/google/route.ts"),
    read("app/auth/admin/login/route.ts"),
    read("app/_components/PortalShell.tsx"),
  ]);
  assert.match(google, /provider: "google"/);
  assert.match(admin, /signInWithPassword/);
  assert.match(admin, /profileRole\(data\.user\) !== "manager"/);
  assert.match(shell, /appUser\?\.role !== "manager"/);
  assert.match(shell, /quan-tri\/dang-nhap/);
  assert.equal(customerReturn("/#gio-ve"), "/dat-ve#gio-ve");
  assert.equal(customerReturn("/#ho-tro"), "/ho-tro");
  assert.equal(customerReturn("/ho-tro"), "/ho-tro");
  assert.equal(customerReturn("/ve-cua-toi"), "/ve-cua-toi");
  assert.equal(customerReturn("//invalid.test"), "/");
  assert.equal(customerReturn("/quan-tri"), "/");
});
