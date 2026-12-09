import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { queryVNPay, vnPayCallback, vnPayCheckoutUrl, vnPayConfig } from "../lib/server/payments/vnpay.ts";
import {
  issueOnlineGoogleGrant, issueVNPayTicketGrant, readOnlineGoogleGrant, readVNPayTicketGrant,
} from "../lib/server/payments/vnpay-google-session.ts";

const config = { terminal: "SANDBOX1", secret: "vnpay_test_fixture_only", origin: "https://booking.example.test" };
const reference = "A".repeat(32);
const orderId = "KGO-261207-D4E3C2B1A0";
const orderInfo = `Thanh toan ve ${orderId}`;
const createDate = "2026-12-07T07:00:00Z";
const expireDate = "2026-12-07T07:10:00Z";
const hash = (text) => createHmac("sha512", config.secret).update(text).digest("hex");

test("VNPay ticket grants only authorize reading the signed account for a short time", () => {
  const now = Date.parse("2026-12-09T10:00:00+07:00");
  const identity = { id: "12345678-1234-1234-1234-123456789abc", name: "Tester", email: "tester@example.test" };
  const key = "ab".repeat(32);
  const token = issueVNPayTicketGrant(identity.id, key, now);
  assert.equal(readVNPayTicketGrant(token, key, now + 1000), identity.id);
  assert.equal(readVNPayTicketGrant(token.replace(/^1/u, "2"), key, now), null);
  assert.equal(readVNPayTicketGrant(token, "cd".repeat(32), now), null);
  assert.equal(readVNPayTicketGrant(token, key, now + 30_001), null);
  assert.equal(readVNPayTicketGrant(token, key, now - 30_001), null);
  assert.equal(readVNPayTicketGrant(issueOnlineGoogleGrant(identity, key, now), key, now), null);
  assert.equal(readOnlineGoogleGrant(token, key, now), null);
});

function callback(fields = {}) {
  const params = new URLSearchParams({
    vnp_Amount: "18000000",
    vnp_OrderInfo: orderInfo,
    vnp_PayDate: "20261207140400",
    vnp_ResponseCode: "00",
    vnp_TmnCode: config.terminal,
    vnp_TransactionNo: "14226112",
    vnp_TransactionStatus: "00",
    vnp_TxnRef: reference,
    ...fields,
  });
  params.sort();
  params.append("vnp_SecureHash", hash(params.toString()));
  return params;
}

test("VNPay only activates in the mounted sandbox with the isolated database", () => {
  const ref = "a".repeat(20);
  const env = {
    VERCEL_ENV: "preview", NEXT_PUBLIC_KUMHOGO_MOUNT_DEMO: "1", KUMHOGO_DEMO_PROJECT_REF: ref,
    DATABASE_URL: `postgres://driver@db.${ref}.supabase.co/postgres`,
    NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`, VNPAY_TMN_CODE: config.terminal,
    VNPAY_HASH_SECRET: config.secret, VNPAY_ORIGIN: config.origin,
  };
  assert.deepEqual(vnPayConfig(env), config);
  assert.equal(vnPayConfig({ ...env, VERCEL_ENV: "production" }), null);
  assert.equal(vnPayConfig({ ...env, DATABASE_URL: "postgres://driver@db.example.test/postgres" }), null);
  assert.equal(vnPayConfig({ ...env, VNPAY_HASH_SECRET: undefined }), null);
});

test("VNPay checkout signs the URL-encoded amount, reference, Vietnam dates, and return URL", () => {
  const url = new URL(vnPayCheckoutUrl(config, {
    reference, orderId, amount: "180000", ip: "192.0.2.10", locale: "vn",
    createdAt: new Date(createDate), expiresAt: new Date(expireDate),
  }));
  assert.equal(url.origin + url.pathname, "https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html");
  const params = url.searchParams;
  assert.equal(params.get("vnp_Amount"), "18000000");
  assert.equal(params.get("vnp_TxnRef"), reference);
  assert.equal(params.get("vnp_CreateDate"), "20261207140000");
  assert.equal(params.get("vnp_ExpireDate"), "20261207141000");
  assert.equal(params.get("vnp_ReturnUrl"), config.origin + "/api/customer/payments/vnpay/return");
  const signature = params.get("vnp_SecureHash");
  params.delete("vnp_SecureHash");
  assert.match(params.toString(), /vnp_OrderInfo=Thanh\+toan\+ve\+/u);
  assert.equal(signature, hash(params.toString()));
});

test("VNPay callback requires the merchant and signature, and separates success, failure and review", () => {
  assert.equal(vnPayCallback(callback(), config)?.status, "paid");
  assert.equal(vnPayCallback(callback({ vnp_TransactionStatus: "01" }), config)?.status, "pending");
  assert.equal(vnPayCallback(callback({ vnp_TransactionStatus: "02", vnp_ResponseCode: "24" }), config)?.status, "failed");
  assert.equal(vnPayCallback(callback({ vnp_TransactionStatus: "07" }), config)?.status, "review");
  assert.equal(vnPayCallback(callback({ vnp_TmnCode: "SANDBOX2" }), config), null);
  const tampered = callback();
  tampered.set("vnp_Amount", "100");
  assert.equal(vnPayCallback(tampered, config), null);
  const duplicate = callback();
  duplicate.append("vnp_Amount", "18000000");
  assert.equal(vnPayCallback(duplicate, config), null);
});

test("VNPay QueryDr signs the request in protocol order and accepts only a matching signed checkout result", async (t) => {
  let altered = false;
  const response = {
    vnp_ResponseId: "RES1", vnp_Command: "querydr", vnp_ResponseCode: "00", vnp_Message: "OK",
    vnp_TmnCode: config.terminal, vnp_TxnRef: reference, vnp_Amount: 18000000, vnp_BankCode: "NCB",
    vnp_PayDate: "20261207140400", vnp_TransactionNo: "14226112", vnp_TransactionType: "01",
    vnp_TransactionStatus: "00", vnp_OrderInfo: orderInfo, vnp_PromotionCode: "", vnp_PromotionAmount: "",
  };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://sandbox.vnpaytest.vn/merchant_webapi/api/transaction");
    const body = JSON.parse(options.body);
    assert.equal(body.vnp_SecureHash, hash([
      body.vnp_RequestId, "2.1.0", "querydr", config.terminal, reference, "20261207140000",
      body.vnp_CreateDate, "192.0.2.10", orderInfo,
    ].join("|")));
    const signature = hash(Object.values(response).join("|"));
    return Response.json({ ...response, vnp_Amount: altered ? 300000 : response.vnp_Amount, vnp_SecureHash: signature });
  });
  const details = { reference, orderId, createdAt: new Date(createDate), ip: "192.0.2.10" };
  assert.equal((await queryVNPay(config, details))?.status, "paid");
  altered = true;
  assert.equal(await queryVNPay(config, details), null);
});
