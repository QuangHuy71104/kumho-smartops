import { z } from "zod";
import { ORDER_CODE } from "../../../../lib/customer-orders.ts";
import { DEMO_PAYMENT_CODE, demoPaymentsEnabled } from "../../../../lib/demo-payments.ts";
import { resolveDemoPayment, startDemoPayment } from "../../../../lib/server/db/passenger-payments.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

const input = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("start"), orderId: z.string().regex(ORDER_CODE) }),
  z.strictObject({ action: z.literal("inspect"), code: z.string().regex(DEMO_PAYMENT_CODE) }),
  z.strictObject({ action: z.literal("finish"), code: z.string().regex(DEMO_PAYMENT_CODE), outcome: z.enum(["paid", "failed"]) }),
]);

export async function POST(request: Request) {
  try {
    if (!demoPaymentsEnabled()) throw new ApplicationError("NOT_FOUND", "Không tìm thấy phiên thanh toán thử.");
    requireSameHostMutation(request);
    const parsed = input.safeParse(await readBoundedJson(request));
    if (!parsed.success) throw new ApplicationError("VALIDATION_FAILED", "Thông tin thanh toán thử chưa hợp lệ.");
    const command = parsed.data;
    let payment;
    if (command.action === "start") {
      const user = await getCurrentAppUser();
      if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để thanh toán.");
      payment = await startDemoPayment(command.orderId, user.id);
    } else {
      payment = await resolveDemoPayment(command.code, command.action === "finish" ? command.outcome : undefined);
    }
    return Response.json({ payment }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
