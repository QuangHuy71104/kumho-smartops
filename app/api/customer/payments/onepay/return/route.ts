import { NextRequest, NextResponse } from "next/server";
import { ORDER_CODE } from "../../../../../../lib/customer-orders.ts";
import { onePayConfig, onePayVerified } from "../../../../../../lib/server/payments/onepay.ts";

export function GET(request: NextRequest) {
  const config = onePayConfig();
  const params = request.nextUrl.searchParams;
  const orderId = params.get("vpc_OrderInfo") ?? "";
  const destination = config && onePayVerified(params, config) && params.get("vpc_Merchant") === config.merchant && ORDER_CODE.test(orderId)
    ? `/thanh-toan?don=${orderId}`
    : "/gio-ve";
  const response = NextResponse.redirect(new URL(destination, config?.origin ?? request.nextUrl.origin), 303);
  response.headers.set("cache-control", "no-store");
  return response;
}
