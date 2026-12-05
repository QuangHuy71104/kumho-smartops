import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_PAYMENT_CODE, demoPaymentsEnabled } from "../lib/demo-payments.ts";
import { onePayConfig } from "../lib/server/payments/onepay.ts";

const ref = "aaaaaaaaaaaaaaaaaaaa";
const other = "bbbbbbbbbbbbbbbbbbbb";
const env = {
  VERCEL_ENV: "preview",
  KUMHOGO_DEMO_PROJECT_REF: ref,
  DATABASE_URL: `postgres://postgres.${ref}:fixture@aws-test.pooler.supabase.com:5432/postgres`,
  NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
};

test("demo payment requires a Preview deployment with matching dedicated database and auth project", () => {
  assert.equal(demoPaymentsEnabled(env), true);
  assert.equal(demoPaymentsEnabled({ ...env, VERCEL_ENV: "production" }), false);
  assert.equal(demoPaymentsEnabled({ ...env, KUMHOGO_DEMO_PROJECT_REF: undefined }), false);
  assert.equal(demoPaymentsEnabled({ ...env, DATABASE_URL: env.DATABASE_URL.replace(ref, other) }), false);
  assert.equal(demoPaymentsEnabled({ ...env, NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL.replace(ref, other) }), false);
  assert.equal(demoPaymentsEnabled({ ...env, DATABASE_URL: `postgres://fixture@db.${ref}.supabase.co/postgres` }), true);
});

test("OnePay is disabled in a configured demo even with its own complete settings", () => {
  const onePay = {
    ONEPAY_MODE: "live", ONEPAY_ORIGIN: "https://checkout.example.test", ONEPAY_MERCHANT: "TEST",
    ONEPAY_ACCESS_CODE: "12345678", ONEPAY_HASH_KEY: "12".repeat(24), ONEPAY_QUERY_USER: "fixture",
    ONEPAY_QUERY_PASSWORD: "example",
  };
  assert.equal(onePayConfig({ ...env, ...onePay }), null);
  assert.equal(onePayConfig({ ...env, ...onePay, KUMHOGO_DEMO_PROJECT_REF: undefined })?.mode, "live");
  assert.equal(DEMO_PAYMENT_CODE.test("A".repeat(32)), true);
  assert.equal(DEMO_PAYMENT_CODE.test("KGO-261205-AAAAAAAAAA"), false);
});
