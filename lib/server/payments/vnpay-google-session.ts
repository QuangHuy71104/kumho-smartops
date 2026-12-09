import { createHmac, timingSafeEqual } from "node:crypto";
import { BOOKING_DEMO_PATH, VNPAY_SESSION_PATH, bookingBasePath } from "../../booking-demo-path.ts";
import type { TicketRoute, TicketTrip } from "../../../app/ve-xe/_lib/ticket-data.ts";

export const ONLINE_GOOGLE_EMAIL_SUFFIX = "@google-kumhogo.example.com";
const version = "kumhogo:vnpay:google:v1";
const userId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const ticketGrantPurpose = "kumhogo:vnpay:read-own-tickets:v1";
const ticketGrantLifetime = 30_000;
export const ONLINE_GOOGLE_GRANT_SECONDS = 90;
export const ONLINE_GOOGLE_GRANT_COOKIE = "kumhogo_vnpay_google_grant";
export const ONLINE_GOOGLE_GRANT_PATH = BOOKING_DEMO_PATH + VNPAY_SESSION_PATH;
export const ONLINE_GOOGLE_SESSION_COOKIE = "kumhogo_vnpay_google_session";

export function onlineGoogleKey(env = process.env) {
  const key = env.KUMHOGO_VNPAY_SESSION_KEY;
  return key && /^[a-f0-9]{64}$/iu.test(key) ? key : null;
}

export function primaryVNPayCheckoutEnabled(env = process.env) {
  return !bookingBasePath && env.VERCEL_ENV === "production" && !!onlineGoogleKey(env);
}

export function onlineGoogleEmail(primaryUserId: string) {
  return primaryUserId.toLowerCase() + ONLINE_GOOGLE_EMAIL_SUFFIX;
}

export function isOnlineGoogleEmail(email: string | undefined) {
  return !!email?.endsWith(ONLINE_GOOGLE_EMAIL_SUFFIX) && userId.test(email.slice(0, -ONLINE_GOOGLE_EMAIL_SUFFIX.length));
}

type Identity = { id: string; name: string; email: string };

function signature(encoded: string, key: string, purpose = version) {
  return createHmac("sha256", Buffer.from(key, "hex")).update(purpose).update(".").update(encoded).digest("base64url");
}

export function issueVNPayTicketGrant(primaryUserId: string, key: string, now = Date.now()) {
  const payload = `${primaryUserId}.${now}`;
  return `${payload}.${signature(payload, key, ticketGrantPurpose)}`;
}

export function readVNPayTicketGrant(token: string | null, key: string, now = Date.now()) {
  const fields = token?.match(/^([a-f0-9-]{36})\.(\d{13})\.([A-Za-z0-9_-]{43})$/iu);
  if (!fields) return null;
  const [, id, issuedAt, mac] = fields;
  if (!userId.test(id) || Math.abs(now - Number(issuedAt)) > ticketGrantLifetime) return null;
  const expected = signature(`${id}.${issuedAt}`, key, ticketGrantPurpose);
  return timingSafeEqual(Buffer.from(mac), Buffer.from(expected)) ? id : null;
}

export function issueOnlineGoogleGrant(identity: Identity, key: string, now = Date.now()) {
  const payload = { ...identity, name: identity.name.slice(0, 100), email: identity.email.slice(0, 254), exp: now + ONLINE_GOOGLE_GRANT_SECONDS * 1000 };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signature(encoded, key)}`;
}

export function readOnlineGoogleGrant(token: string | undefined, key: string, now = Date.now()): Identity | null {
  const match = /^([A-Za-z0-9_-]{1,2048})\.([A-Za-z0-9_-]{43})$/u.exec(token ?? "");
  if (!match) return null;
  const [, encoded, supplied] = match;
  if (!timingSafeEqual(Buffer.from(supplied), Buffer.from(signature(encoded, key)))) return null;
  try {
    const value = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!value || typeof value.id !== "string" || !userId.test(value.id) ||
        typeof value.name !== "string" || value.name.length > 100 ||
        typeof value.email !== "string" || value.email.length > 254 ||
        !Number.isSafeInteger(value.exp) || value.exp <= now || value.exp > now + ONLINE_GOOGLE_GRANT_SECONDS * 1000) return null;
    return { id: value.id, name: value.name, email: value.email };
  } catch {
    return null;
  }
}

export type VNPayTrip = Omit<TicketTrip, "reservedSeats"> & { route: TicketRoute };

export function issueVNPayTripPlan(trips: VNPayTrip[], id: string, key: string, now = Date.now()) {
  const encoded = Buffer.from(JSON.stringify({ trips, exp: now + ONLINE_GOOGLE_GRANT_SECONDS * 1000 })).toString("base64url");
  return `${encoded}.${signature(encoded, key, `kumhogo:vnpay:trips:v1:${id}`)}`;
}

export function readVNPayTripPlan(token: string, id: string, key: string, now = Date.now()): VNPayTrip[] | null {
  const match = /^([A-Za-z0-9_-]{1,32768})\.([A-Za-z0-9_-]{43})$/u.exec(token);
  if (!match) return null;
  const [, encoded, supplied] = match;
  const expected = signature(encoded, key, `kumhogo:vnpay:trips:v1:${id}`);
  if (!timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) return null;

  // The authenticated payload was produced by issueVNPayTripPlan from the primary catalog.
  const { trips, exp } = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as { trips: VNPayTrip[]; exp: number };
  return exp > now && exp <= now + ONLINE_GOOGLE_GRANT_SECONDS * 1000 ? trips : null;
}
