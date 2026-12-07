import { NextRequest, NextResponse } from "next/server";
import { BOOKING_DEMO_PATH } from "../../../../../../lib/booking-demo-path.ts";
import { vnPayCallback, vnPayConfig } from "../../../../../../lib/server/payments/vnpay.ts";

export function GET(request: NextRequest) {
  const config = vnPayConfig();
  if (!config) return new Response(null, { status: 404 });
  const result = vnPayCallback(request.nextUrl.searchParams, config);
  const target = new URL(`${BOOKING_DEMO_PATH}${result ? "/thanh-toan" : "/gio-ve"}`, config.origin);
  if (result) target.searchParams.set("don", result.orderId);
  const response = NextResponse.redirect(target, 303);
  response.headers.set("cache-control", "no-store");
  return response;
}
