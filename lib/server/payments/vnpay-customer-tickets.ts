import "server-only";

import { BOOKING_DEMO_PATH, BOOKING_RUNTIME_ORIGIN } from "../../booking-demo-path.ts";
import type { MyTicketData } from "../../customer-orders.ts";
import { issueVNPayTicketGrant, onlineGoogleKey } from "./vnpay-google-session.ts";

export async function requestVNPayCustomerTickets(primaryUserId: string): Promise<MyTicketData> {
  const key = onlineGoogleKey();
  if (!key) throw new Error("VNPay ticket connection is unavailable");
  const response = await fetch(`${BOOKING_RUNTIME_ORIGIN}${BOOKING_DEMO_PATH}/api/customer/vnpay/tickets`, {
    method: "POST",
    headers: { authorization: `Bearer ${issueVNPayTicketGrant(primaryUserId, key)}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(7_000),
  });
  if (!response.ok) throw new Error(`VNPay tickets HTTP ${response.status}`);
  const data: MyTicketData | null = await response.json();
  if (!Array.isArray(data?.orders) || !Array.isArray(data?.passes)) throw new Error("Invalid VNPay ticket response");
  return data;
}
