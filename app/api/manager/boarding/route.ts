import { z } from "zod";
import { parseBoardingCode } from "../../../../lib/boarding-pass.ts";
import { scanBoardingPass } from "../../../../lib/server/db/boarding-passes.ts";
import { primaryVNPayCheckoutEnabled } from "../../../../lib/server/payments/vnpay-google-session.ts";
import { requestVNPayBookings } from "../../../../lib/server/payments/vnpay-manager-bookings.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { requireManager } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

const input = z.strictObject({
  code: z.string().max(100).transform(parseBoardingCode).pipe(z.string()),
  action: z.enum(["inspect", "activate"]),
});

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const manager = await requireManager("trip:scan");
    const result = input.safeParse(await readBoundedJson(request));
    if (!result.success) throw new ApplicationError("VALIDATION_FAILED", "Mã QR vé không hợp lệ.");
    const { code: token, action } = result.data;
    const activate = action === "activate";
    const ticket = await scanBoardingPass(token, manager.id, activate, manager.role === "driver").catch((error) => {
      if (!(error instanceof ApplicationError) || error.code !== "NOT_FOUND"
        || manager.role !== "manager" || !primaryVNPayCheckoutEnabled()) throw error;
      return requestVNPayBookings({ action: "boarding", actor: manager.id, token, activate });
    });
    return Response.json({ ticket }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
