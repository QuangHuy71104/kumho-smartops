import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ORDER_CODE } from "../../../../lib/customer-orders.ts";
import { refreshOnePay, refreshVNPay, setCashPayment, startOnePay, startVNPay } from "../../../../lib/server/db/passenger-payments.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse, HttpProblem } from "../../../../lib/server/http/problem.ts";
import { onePayConfig, onePayIp } from "../../../../lib/server/payments/onepay.ts";
import { vnPayConfig } from "../../../../lib/server/payments/vnpay.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

const schema = z.strictObject({
  orderId: z.string().regex(ORDER_CODE),
  intent: z.enum(["cash", "qr", "refresh", "vnpay", "vnpay-refresh"]),
  locale: z.enum(["vn", "en"]),
});

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để thanh toán.");
    const parsed = schema.safeParse(await readBoundedJson(request));
    if (!parsed.success) throw new ApplicationError("VALIDATION_FAILED", "Thông tin thanh toán chưa hợp lệ.");
    const { orderId, intent, locale } = parsed.data;
    const headers = { "cache-control": "no-store" };
    if (intent === "cash") {
      await setCashPayment(orderId, user.id);
      return NextResponse.json({ ok: true }, { headers });
    }

    if (intent === "vnpay" || intent === "vnpay-refresh") {
      const config = vnPayConfig();
      const ip = onePayIp(request.headers);
      if (!config || !ip) throw new HttpProblem({ status: 503, code: "VNPAY_UNAVAILABLE", detail: "VNPay Sandbox chưa khả dụng." });
      if (intent === "vnpay-refresh") {
        await refreshVNPay(orderId, user.id, config, ip);
        return NextResponse.json({ ok: true }, { headers });
      }
      const url = await startVNPay(orderId, user.id, config, ip, locale);
      return NextResponse.json({ url }, { headers });
    }

    const config = onePayConfig();
    if (!config) throw new HttpProblem({ status: 503, code: "QR_UNAVAILABLE", detail: "Thanh toán QR đang chưa khả dụng." });
    if (intent === "refresh") {
      await refreshOnePay(orderId, user.id, config);
      return NextResponse.json({ ok: true }, { headers });
    }
    const ip = onePayIp(request.headers);
    if (!ip) throw new HttpProblem({ status: 503, code: "QR_UNAVAILABLE", detail: "Không thể mở cổng thanh toán lúc này." });
    const url = await startOnePay(orderId, user.id, config, ip, locale);
    return NextResponse.json({ url }, { headers });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
