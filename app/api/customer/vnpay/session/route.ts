import { DEFAULT_COOKIE_OPTIONS } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { BOOKING_DEMO_PATH, bookingBasePath } from "../../../../../lib/booking-demo-path.ts";
import { demoPaymentsEnabled } from "../../../../../lib/demo-payments.ts";
import { errorProblemResponse, HttpProblem } from "../../../../../lib/server/http/problem.ts";
import { vnPayConfig } from "../../../../../lib/server/payments/vnpay.ts";
import {
  issueOnlineGoogleGrant, onlineGoogleEmail, onlineGoogleKey, ONLINE_GOOGLE_GRANT_COOKIE,
  ONLINE_GOOGLE_GRANT_PATH, ONLINE_GOOGLE_GRANT_SECONDS, ONLINE_GOOGLE_SESSION_COOKIE,
  primaryVNPayCheckoutEnabled, readOnlineGoogleGrant,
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

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
    const key = onlineGoogleKey();
    const secure = request.nextUrl.protocol === "https:";
    const next = request.nextUrl.searchParams.get("next");
    const cookie = { httpOnly: true, sameSite: "lax" as const, secure };

    if (!bookingBasePath && key && primaryVNPayCheckoutEnabled()) {
      const supabase = await createSupabaseServerClient();
      const result = await supabase?.auth.getUser();
      const user = result?.data.user;
      const google = user?.app_metadata.provider === "google" || user?.identities?.some(({ provider }) => provider === "google");
      if (result?.error || !user || !google) throw needsGoogle();
      const name = user.user_metadata.full_name ?? user.user_metadata.name;
      const grant = issueOnlineGoogleGrant({
        id: user.id, name: typeof name === "string" ? name : "Khách hàng", email: user.email ?? "",
      }, key);
      const response = next === null ? NextResponse.json({ ok: true }, { headers: noCache })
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

    const response = next === null ? NextResponse.json({ ok: true }, { headers: noCache })
      : new NextResponse(null, { status: 303, headers: { ...noCache, location: BOOKING_DEMO_PATH + customerReturn(next) } });
    response.cookies.set(ONLINE_GOOGLE_GRANT_COOKIE, "", { ...cookie, path: ONLINE_GOOGLE_GRANT_PATH, maxAge: 0 });
    response.cookies.set(ONLINE_GOOGLE_SESSION_COOKIE, user.id, { ...cookie, path: BOOKING_DEMO_PATH, maxAge: DEFAULT_COOKIE_OPTIONS.maxAge });
    return routeClient.applyCookies(response);
  } catch (error) {
    return errorProblemResponse(error);
  }
}
