import { DEFAULT_COOKIE_OPTIONS } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BOOKING_DEMO_PATH, bookingBasePath } from "../../../../../lib/booking-demo-path.ts";
import { demoPaymentsEnabled } from "../../../../../lib/demo-payments.ts";
import { confirmLinkedBookingProfile, readPassengerProfile } from "../../../../../lib/server/db/passenger-profile.ts";
import { PROFILE_REQUIRED } from "../../../../../lib/passenger-contact.ts";
import { prepareVNPayTrips, readVNPayTrips } from "../../../../../lib/server/db/vnpay-trips.ts";
import { readBoundedJson } from "../../../../../lib/server/http/json-body.ts";
import { errorProblemResponse, HttpProblem } from "../../../../../lib/server/http/problem.ts";
import { vnPayConfig } from "../../../../../lib/server/payments/vnpay.ts";
import {
  issueOnlineGoogleGrant, issueVNPayTripPlan, onlineGoogleEmail, onlineGoogleKey, ONLINE_GOOGLE_GRANT_COOKIE,
  ONLINE_GOOGLE_GRANT_PATH, ONLINE_GOOGLE_GRANT_SECONDS, ONLINE_GOOGLE_SESSION_COOKIE,
  primaryVNPayCheckoutEnabled, readOnlineGoogleGrant, readVNPayTripPlan,
} from "../../../../../lib/server/payments/vnpay-google-session.ts";
import { getSupabasePublicConfig } from "../../../../../lib/supabase/config.ts";
import { customerReturn } from "../../../../../lib/supabase/customer-return.ts";
import { createSupabaseRouteClient } from "../../../../../lib/supabase/route-client.ts";
import { createSupabaseServerClient } from "../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../lib/work-center.ts";

const noCache = { "cache-control": "no-store" };
const needsGoogle = () => new HttpProblem({
  status: 401, code: "GOOGLE_SESSION_REQUIRED", detail: "Vui lòng đăng nhập Google để thanh toán qua VNPay.",
});
const unavailable = () => new HttpProblem({
  status: 503, code: "VNPAY_SESSION_UNAVAILABLE", detail: "Không thể mở phiên thanh toán VNPay lúc này.",
});
const invalidCart = () => new HttpProblem({
  status: 400, code: "VNPAY_CART_INVALID", detail: "Giỏ vé VNPay không hợp lệ hoặc đã hết phiên. Vui lòng thử lại.",
});
const primaryCart = z.object({
  tripIds: z.array(z.string().regex(/^TRP-[A-Z0-9-]{5,20}$/u)).min(1).max(5)
    .refine((ids) => new Set(ids).size === ids.length),
});
const onlineCart = z.object({ tripPlan: z.string().min(1).max(32_812) });

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
    const key = onlineGoogleKey();
    const secure = request.nextUrl.protocol === "https:";
    const next = request.nextUrl.searchParams.get("next");
    const hasCart = next === null && request.headers.has("content-type");
    const cookie = { httpOnly: true, sameSite: "lax" as const, secure };

    if (!bookingBasePath && key && primaryVNPayCheckoutEnabled()) {
      const supabase = await createSupabaseServerClient();
      const result = await supabase?.auth.getUser();
      const user = result?.data.user;
      const google = user?.app_metadata.provider === "google" || user?.identities?.some(({ provider }) => provider === "google");
      if (result?.error || !user || !google) throw needsGoogle();
      let tripPlan: string | undefined;
      if (hasCart) {
        if (!(await readPassengerProfile(user.id, ""))?.checkoutConfirmed) {
          throw new HttpProblem({ status: 409, code: "BOOKING_PROFILE_REQUIRED", detail: PROFILE_REQUIRED });
        }
        const parsed = primaryCart.safeParse(await readBoundedJson(request));
        if (!parsed.success) throw invalidCart();
        const trips = await readVNPayTrips(parsed.data.tripIds);
        tripPlan = issueVNPayTripPlan(trips, user.id, key);
      }
      const name = user.user_metadata.full_name ?? user.user_metadata.name;
      const grant = issueOnlineGoogleGrant({
        id: user.id, name: typeof name === "string" ? name : "Khách hàng", email: user.email ?? "",
      }, key);
      const response = next === null ? NextResponse.json({ ok: true, tripPlan }, { headers: noCache })
        : new NextResponse(null, { status: 307, headers: { ...noCache, location: `${ONLINE_GOOGLE_GRANT_PATH}?${new URLSearchParams({ next: customerReturn(next) })}` } });
      response.cookies.set(ONLINE_GOOGLE_GRANT_COOKIE, grant, { ...cookie, path: ONLINE_GOOGLE_GRANT_PATH, maxAge: ONLINE_GOOGLE_GRANT_SECONDS });
      return response;
    }

    if (!bookingBasePath || !key || !demoPaymentsEnabled() || !vnPayConfig()) throw unavailable();
    const grant = readOnlineGoogleGrant(request.cookies.get(ONLINE_GOOGLE_GRANT_COOKIE)?.value, key);
    if (!grant) throw needsGoogle();
    const config = getSupabasePublicConfig();
    const routeClient = createSupabaseRouteClient(request);
    const adminKey = process.env.KUMHOGO_VNPAY_AUTH_ADMIN_KEY;
    if (!config || !routeClient || !adminKey) throw unavailable();

    let tripMapping: Record<string, string> | undefined;
    if (hasCart) {
      const parsed = onlineCart.safeParse(await readBoundedJson(request));
      const trips = parsed.success ? readVNPayTripPlan(parsed.data.tripPlan, grant.id, key) : null;
      if (!trips) throw invalidCart();
      tripMapping = await prepareVNPayTrips(trips);
    }

    const email = onlineGoogleEmail(grant.id);
    const current = await routeClient.client.auth.getUser();
    let user = current.data.user;
    if (current.error || user?.email !== email) {
      const admin = createClient(config.url, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const generated = await admin.auth.admin.generateLink({
        type: "magiclink", email, options: { data: { full_name: grant.name, contact_email: grant.email } },
      });
      if (generated.error || !generated.data.properties.hashed_token) throw unavailable();
      const signedIn = await routeClient.client.auth.verifyOtp({ token_hash: generated.data.properties.hashed_token, type: "email" });
      if (signedIn.error || !signedIn.data.session || signedIn.data.user?.email !== email) throw unavailable();
      user = signedIn.data.user;
    }
    if (hasCart) await confirmLinkedBookingProfile(user.id);

    const response = next === null ? NextResponse.json({ ok: true, tripMapping }, { headers: noCache })
      : new NextResponse(null, { status: 303, headers: { ...noCache, location: BOOKING_DEMO_PATH + customerReturn(next) } });
    response.cookies.set(ONLINE_GOOGLE_GRANT_COOKIE, "", { ...cookie, path: ONLINE_GOOGLE_GRANT_PATH, maxAge: 0 });
    response.cookies.set(ONLINE_GOOGLE_SESSION_COOKIE, user.id, { ...cookie, path: BOOKING_DEMO_PATH, maxAge: DEFAULT_COOKIE_OPTIONS.maxAge });
    return routeClient.applyCookies(response);
  } catch (error) {
    return errorProblemResponse(error);
  }
}
