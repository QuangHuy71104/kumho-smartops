import { z } from "zod";
import { parseBoardingCode } from "../../../../lib/boarding-pass.ts";
import { scanBoardingPass } from "../../../../lib/server/db/boarding-passes.ts";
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
    const ticket = await scanBoardingPass(result.data.code, manager.id, result.data.action === "activate", manager.role === "driver");
    return Response.json({ ticket }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
