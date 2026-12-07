import assert from "node:assert/strict";
import test from "node:test";
import {
  isOnlineGoogleEmail, issueOnlineGoogleGrant, issueVNPayTripPlan, onlineGoogleEmail, ONLINE_GOOGLE_GRANT_SECONDS,
  primaryVNPayCheckoutEnabled, readOnlineGoogleGrant, readVNPayTripPlan,
} from "../lib/server/payments/vnpay-google-session.ts";

const now = Date.UTC(2026, 11, 7, 12);
const key = "23".repeat(32);
const identity = {
  id: "856b99ca-4a2d-4187-8ac4-1fd743a1e8c7",
  name: "Nguyễn Minh An",
  email: "customer@example.test",
};

test("the Google checkout grant accepts its signed identity until expiry", () => {
  const grant = issueOnlineGoogleGrant(identity, key, now);
  assert.deepEqual(readOnlineGoogleGrant(grant, key, now + 1000), identity);
  assert.equal(readOnlineGoogleGrant(grant, key, now + ONLINE_GOOGLE_GRANT_SECONDS * 1000), null);
  assert.equal(readOnlineGoogleGrant(grant, key, now - 1000), null);
});

test("the Google checkout grant rejects a changed identity and a different signing key", () => {
  const grant = issueOnlineGoogleGrant(identity, key, now);
  const [payload, signature] = grant.split(".");
  const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  data.id = "da2eec19-be2d-4187-8ac4-1fd743a1e8c8";
  const changed = Buffer.from(JSON.stringify(data)).toString("base64url");
  assert.equal(readOnlineGoogleGrant(`${changed}.${signature}`, key, now), null);
  assert.equal(readOnlineGoogleGrant(grant, "56".repeat(32), now), null);
});

test("the account mapping is stable per Google account and the main checkout requires its key", () => {
  const email = onlineGoogleEmail(identity.id);
  assert.equal(onlineGoogleEmail(identity.id.toUpperCase()), email);
  assert.equal(isOnlineGoogleEmail(email), true);
  assert.equal(isOnlineGoogleEmail(identity.email), false);
  assert.equal(primaryVNPayCheckoutEnabled({ VERCEL_ENV: "production", KUMHOGO_VNPAY_SESSION_KEY: key }), true);
  assert.equal(primaryVNPayCheckoutEnabled({ VERCEL_ENV: "production", KUMHOGO_VNPAY_SESSION_KEY: "invalid" }), false);
  assert.equal(primaryVNPayCheckoutEnabled({ VERCEL_ENV: "preview", KUMHOGO_VNPAY_SESSION_KEY: key }), false);
});

test("a VNPay trip plan preserves the requested departure and fare and is bound to the Google account", () => {
  const trip = {
    id: "TRP-261209-01", routeId: "RT-SG-BMT", date: "2026-12-09", departure: "07:30", arrival: "13:45",
    vehicle: "Xe giường 24 chỗ", seatLayout: "sleeper", serviceClass: "Giường nằm",
    pickupPoint: "Bến xe Miền Đông Mới", dropoffPoint: "Bến xe phía Nam Buôn Ma Thuột", capacity: 24, price: 320000,
    route: { id: "RT-SG-BMT", origin: "Bến xe Miền Đông Mới", destination: "Bến xe phía Nam Buôn Ma Thuột", duration: "6 giờ 15 phút" },
  };
  const plan = issueVNPayTripPlan([trip], identity.id, key, now);
  assert.deepEqual(readVNPayTripPlan(plan, identity.id, key, now + 1000), [trip]);
  assert.equal(readVNPayTripPlan(plan, "da2eec19-be2d-4187-8ac4-1fd743a1e8c8", key, now), null);
  assert.equal(readVNPayTripPlan(plan, identity.id, key, now + ONLINE_GOOGLE_GRANT_SECONDS * 1000), null);
  assert.equal(readVNPayTripPlan(issueOnlineGoogleGrant(identity, key, now), identity.id, key, now), null);

  const [payload, signature] = plan.split(".");
  const changed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  changed.trips[0].price = 1000;
  const modified = Buffer.from(JSON.stringify(changed)).toString("base64url");
  assert.equal(readVNPayTripPlan(`${modified}.${signature}`, identity.id, key, now), null);
});
