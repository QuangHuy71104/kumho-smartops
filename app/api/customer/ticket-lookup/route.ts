import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { normalizeBookingPhone, ORDER_CODE } from "../../../../lib/customer-orders.ts";
import { readCustomerOrders } from "../../../../lib/server/db/customer-orders.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

const lookupSchema = z.strictObject({
  code: z.string().trim().toUpperCase().regex(ORDER_CODE),
  phone: z.string().trim().max(32).regex(/^[+0-9 ().-]+$/u)
    .transform(normalizeBookingPhone).pipe(z.string().regex(/^[0-9]{7,15}$/u)),
});

export async function POST(request: NextRequest) {
  try {
    requireSameHostMutation(request);
    const parsed = lookupSchema.safeParse(await readBoundedJson(request));
    if (!parsed.success) throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra lại mã đơn và số điện thoại.");
    const [order] = await readCustomerOrders(parsed.data);
    if (!order) throw new ApplicationError("NOT_FOUND", "Không tìm thấy vé khớp với mã đơn và số điện thoại.");
    return NextResponse.json({ order }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
