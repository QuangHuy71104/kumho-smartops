// node --conditions=react-server --experimental-transform-types --experimental-test-module-mocks --test tests/vnpay-staff.integration.mjs
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mock, test } from "node:test";
import { ApplicationError } from "../modules/shared/application/errors.ts";
import { VNPayManagerRequest, isVNPayManagerRequest } from "../lib/server/payments/vnpay-manager-bookings.ts";

process.env.KUMHOGO_VNPAY_SESSION_KEY = randomBytes(32).toString("hex");
process.env.VERCEL_ENV = "production";
const user = { id: randomUUID(), role: "manager" };
let localError = "NOT_FOUND";
mock.module("../lib/supabase/server.ts", { namedExports: {
  requireManager: async () => user,
  getCurrentAppUser: async () => user,
} });
mock.module("../lib/server/db/boarding-passes.ts", { namedExports: {
  scanBoardingPass: async () => { throw new ApplicationError(localError, "local"); },
} });
const { POST: boarding } = await import("../app/api/manager/boarding/route.ts");
const { POST: cancel } = await import("../app/api/customer/tickets/cancel/route.ts");
const { PATCH: update } = await import("../app/api/manager/bookings/route.ts");
const makeRequest = body => new Request("https://example.org/api", {
  method: "POST", headers: { host: "example.org", origin: "https://example.org", "content-type": "application/json" },
  body: JSON.stringify(body),
});
const calls = [];
mock.method(globalThis, "fetch", async (url, init) => {
  const request = new Request(url, init);
  const body = JSON.parse(init.body);
  assert.ok(isVNPayManagerRequest(request, body));
  assert.ok(!isVNPayManagerRequest(request, { ...body, actor: randomUUID() }));
  calls.push(VNPayManagerRequest.parse(body));
  return body.action === "boarding" ? Response.json({ ticket: { result: "early" } }) : new Response(null, { status: 204 });
});

test("only a manager's missing local seat may fall back to the signed sandbox reader", async () => {
  const token = randomUUID();
  const scan = () => boarding(makeRequest({ action: "inspect", code: "KGO1:" + token }));
  const response = await scan();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ticket.result, "early");
  assert.deepEqual(calls.pop(), { action: "boarding", activate: false, actor: user.id, token });
  user.role = "driver";
  assert.equal((await scan()).status, 404);
  user.role = "manager";
  localError = "INVALID_TRANSITION";
  assert.equal((await scan()).status, 422);
  assert.equal(calls.length, 0);
});

test("cancellation and refunds use the authenticated identity, never a supplied actor", async () => {
  const id = "BK-261224-ABCD123456-1";
  const own = { bookingId: id, viaVNPaySession: true };
  assert.equal((await cancel(makeRequest({ ...own, owner: randomUUID() }))).status, 422);
  assert.equal((await cancel(makeRequest(own))).status, 204);
  assert.deepEqual(calls.pop(), { action: "cancel-own", owner: user.id, id });
  const refund = { id, source: "vnpay", action: "record-refund", amount: 160000, reference: "sandbox-test" };
  assert.equal((await update(makeRequest({ ...refund, actor: randomUUID() }))).status, 422);
  assert.equal((await update(makeRequest({ ...refund, amount: 0 }))).status, 422);
  user.role = "accountant";
  assert.equal((await update(makeRequest(refund))).status, 403);
  user.role = "manager";
  assert.equal((await update(makeRequest(refund))).status, 204);
  assert.deepEqual(calls.pop(), { ...refund, actor: user.id });
  assert.equal(calls.length, 0);
});
