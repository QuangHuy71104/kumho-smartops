import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { normalizeBookingPhone } from "../lib/customer-orders.ts";
import { confirmedOnePayResult, onePayCheckoutUrl, onePayConfig, onePayHash, onePayVerified } from "../lib/server/payments/onepay.ts";

const config = {
  mode: "sandbox",
  origin: "https://booking.example.test",
  merchant: "TEST-MERCHANT",
  accessCode: "00000000",
  secret: "1a".repeat(16),
  queryUser: "test-user",
  queryPassword: "test-password",
};
const orderId = "KGO-261205-123ABC456D";
const reference = "A".repeat(32);

test("ticket lookup normalizes the same Vietnamese phone number across formats", () => {
  for (const phone of ["0912 345 678", "+84 912-345-678", "0084 (912) 345 678", "84912345678"]) {
    assert.equal(normalizeBookingPhone(phone), "0912345678");
  }
  assert.equal(normalizeBookingPhone("0841234567"), "0841234567");
});

test("OnePay checkout binds the booking code, amount and expiry to the signed QR request", () => {
  const expiresAt = new Date("2026-12-05T12:34:56.000Z");
  const url = new URL(onePayCheckoutUrl(config, { reference, orderId, amount: "180000", ip: "192.0.2.8", locale: "vn", expiresAt }));
  const params = url.searchParams;
  assert.equal(url.origin, "https://mtf.onepay.vn");
  assert.equal(params.get("vpc_CardList"), "QR");
  assert.equal(params.get("vpc_Amount"), "18000000");
  assert.equal(params.get("vpc_ExpiryTime"), "20261205T123456Z");
  assert.equal(params.get("vpc_OrderInfo"), orderId);
  assert.equal(params.get("vpc_MerchTxnRef"), reference);
  assert.equal(params.get("vpc_CallbackURL"), "https://booking.example.test/api/customer/payments/onepay/ipn");
  assert.equal(onePayVerified(params, config), true);
  assert.equal(params.has("vpc_Password"), false);
  const knownData = new URLSearchParams({ vpc_B: "two fish", Other: "skip", vpc_A: "one" });
  const digest = createHmac("sha256", Buffer.from(config.secret, "hex")).update("vpc_A=one&vpc_B=two fish").digest("hex");
  assert.equal(onePayHash(knownData, config.secret), digest.toUpperCase());
});

test("payment callbacks reject altered values, duplicate keys and unrelated merchants", () => {
  const params = new URLSearchParams({
    vpc_Merchant: config.merchant,
    vpc_MerchTxnRef: reference,
    vpc_OrderInfo: orderId,
    vpc_Amount: "18000000",
    vpc_TxnResponseCode: "0",
    vpc_TransactionNo: "10123",
    vpc_CurrencyCode: "VND",
  });
  params.set("vpc_SecureHash", onePayHash(params, config.secret));
  assert.equal(confirmedOnePayResult(params, config)?.transaction, "10123");
  params.set("vpc_Amount", "10000");
  assert.equal(confirmedOnePayResult(params, config), null);
  params.append("vpc_Amount", "18000000");
  assert.equal(onePayVerified(params, config), false);
  params.set("vpc_Amount", "18000000");
  params.set("vpc_Merchant", "OTHER");
  params.set("vpc_SecureHash", onePayHash(params, config.secret));
  assert.equal(confirmedOnePayResult(params, config), null);
});

test("Vercel production will not activate a sandbox payment account", () => {
  const env = {
    VERCEL_ENV: "production",
    ONEPAY_MODE: "sandbox",
    ONEPAY_ORIGIN: config.origin,
    ONEPAY_MERCHANT: config.merchant,
    ONEPAY_ACCESS_CODE: config.accessCode,
    ONEPAY_HASH_KEY: config.secret,
    ONEPAY_QUERY_USER: config.queryUser,
    ONEPAY_QUERY_PASSWORD: config.queryPassword,
  };
  assert.equal(onePayConfig(env), null);
  assert.equal(onePayConfig({ ...env, ONEPAY_MODE: "live" })?.mode, "live");
  assert.equal(onePayConfig({ ...env, ONEPAY_MODE: "live", ONEPAY_HASH_KEY: "bad" }), null);
});
