import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { BOOKING_DEMO_PATH, BOOKING_RUNTIME_ORIGIN } from "../../booking-demo-path.ts";
import type { DemoBooking } from "../../../app/ve-xe/_lib/ticket-data.ts";
import { HttpProblem } from "../http/problem.ts";
import type { BoardingScan } from "../../boarding-pass.ts";
import { bookingIdInput, cancelBookingInput, refundBookingInput, editPassengerBookingInput } from "../http/passenger-booking-input.ts";
import { onlineGoogleKey, primaryVNPayCheckoutEnabled } from "./vnpay-google-session.ts";

export const VNPayManagerRequest = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("list") }),
  editPassengerBookingInput,
  z.strictObject({ action: z.literal("cancel-own"), id: bookingIdInput, owner: z.uuid() }),
  cancelBookingInput.extend({ source: z.literal("vnpay"), actor: z.uuid() }),
  refundBookingInput.extend({ source: z.literal("vnpay"), actor: z.uuid() }),
  z.strictObject({ action: z.literal("boarding"), actor: z.uuid(), token: z.uuidv4(), activate: z.boolean() }),
]);
type Command = z.infer<typeof VNPayManagerRequest>;
const authenticationHeader = "x-kumhogo-vnpay-manager";
const signatureLifetime = 30_000;

function signature(key: string, issuedAt: string, body: string) {
  return createHmac("sha256", Buffer.from(key, "hex"))
    .update("kumhogo:vnpay:manager:v1\n").update(issuedAt).update("\n").update(body).digest("hex");
}

export function isVNPayManagerRequest(request: Request, body: unknown) {
  const key = onlineGoogleKey();
  const fields = /^(\d{13})\.([a-f0-9]{64})$/u.exec(request.headers.get(authenticationHeader) ?? "");
  if (!fields || !key) return false;
  const [, issuedAt, mac] = fields;
  if (Math.abs(Date.now() - Number(issuedAt)) > signatureLifetime) return false;
  return timingSafeEqual(Buffer.from(mac), Buffer.from(signature(key, issuedAt, JSON.stringify(body))));
}

function onlineBookingsUnavailable() {
  return new HttpProblem({ status: 503, code: "VNPAY_BOOKINGS_UNAVAILABLE", detail: "Chưa kết nối được danh sách vé VNPay." });
}

export function requestVNPayBookings(command: Extract<Command, { action: "boarding" }>): Promise<BoardingScan>;
export function requestVNPayBookings(command: Exclude<Command, { action: "boarding" }>): Promise<DemoBooking[]>;
export async function requestVNPayBookings(command: Command) {
  const key = onlineGoogleKey();
  if (!key || !primaryVNPayCheckoutEnabled()) throw onlineBookingsUnavailable();
  const body = JSON.stringify(command);
  const issuedAt = String(Date.now());
  const response = await fetch(BOOKING_RUNTIME_ORIGIN + BOOKING_DEMO_PATH + "/api/manager/vnpay-bookings", {
    method: "POST",
    headers: { "content-type": "application/json", [authenticationHeader]: `${issuedAt}.${signature(key, issuedAt, body)}` },
    body,
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  }).catch(() => { throw onlineBookingsUnavailable(); });
  if (response.status === 204 && command.action !== "list" && command.action !== "boarding") return [];
  const result = await response.json().catch(() => null) as { bookings?: DemoBooking[]; ticket?: BoardingScan; detail?: string } | null;
  if (response.ok && command.action === "boarding" && result?.ticket) return result.ticket;
  if (response.ok && command.action === "list" && Array.isArray(result?.bookings)) return result.bookings;
  if (response.status === 403 || response.status === 404 || response.status === 409 || response.status === 422) {
    throw new HttpProblem({ status: response.status, code: "VNPAY_BOOKING_EDIT_FAILED", detail: result?.detail ?? "Không thể cập nhật vé VNPay." });
  }
  throw onlineBookingsUnavailable();
}
