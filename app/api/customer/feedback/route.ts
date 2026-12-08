import { z } from "zod";
import { SURVEY_TOKEN } from "../../../khach-hang/_lib/customer-insights.ts";
import { submitCustomerFeedback } from "../../../../lib/server/db/customer-crm.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse, HttpProblem } from "../../../../lib/server/http/problem.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const input = z.strictObject({ token: z.string().regex(SURVEY_TOKEN), rating: z.number().int().min(1).max(5) })
      .safeParse(await readBoundedJson(request));
    if (!input.success) throw new ApplicationError("VALIDATION_FAILED", "Vui lòng chọn mức hài lòng từ 1 đến 5.");
    if (!(await submitCustomerFeedback(input.data.token, input.data.rating))) {
      throw new HttpProblem({ status: 410, code: "SURVEY_LINK_UNAVAILABLE", detail: "Liên kết khảo sát đã dùng hoặc hết hiệu lực." });
    }
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
