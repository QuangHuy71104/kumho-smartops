import { z } from "zod";
import { CRM_PROFILE_ID } from "../../../../../khach-hang/_lib/customer-insights.ts";
import { inviteCustomerFeedback } from "../../../../../../lib/server/db/customer-crm.ts";
import { readBoundedJson } from "../../../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../../../lib/server/http/problem.ts";
import { requireManager } from "../../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../../../modules/shared/application/errors.ts";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameHostMutation(request);
    const manager = await requireManager("customer:manage");
    const { id } = await params;
    if (!CRM_PROFILE_ID.test(id)) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ khách hàng.");
    const input = z.strictObject({ transaction: z.string().regex(/^(?:crm|cargo|ticket):[\p{L}\p{N}-]{1,32}$/u) })
      .safeParse(await readBoundedJson(request));
    if (!input.success) throw new ApplicationError("VALIDATION_FAILED", "Vui lòng chọn một giao dịch hợp lệ.");
    const token = await inviteCustomerFeedback(id, input.data.transaction, manager.id);
    return Response.json({ path: `/khao-sat/${token}` }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
