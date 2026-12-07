import { NextRequest } from "next/server";
import { applyVNPayResult } from "../../../../../../lib/server/db/passenger-payments.ts";
import { vnPayCallback, vnPayConfig } from "../../../../../../lib/server/payments/vnpay.ts";

function reply(RspCode: string, Message: string) {
  return Response.json({ RspCode, Message }, { headers: { "cache-control": "no-store" } });
}

export async function GET(request: NextRequest) {
  const config = vnPayConfig();
  if (!config) return new Response(null, { status: 404 });
  const result = vnPayCallback(request.nextUrl.searchParams, config);
  if (!result) return reply("97", "Invalid checksum");
  try {
    const update = await applyVNPayResult(result);
    if (update === "not-found") return reply("01", "Order not found");
    if (update === "amount-mismatch") return reply("04", "Invalid amount");
    if (update === "already") return reply("02", "Order already confirmed");
    return reply("00", "Confirm success");
  } catch {
    return reply("99", "Unknown error");
  }
}
