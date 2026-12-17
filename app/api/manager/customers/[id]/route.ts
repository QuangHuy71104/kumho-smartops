import { CRM_PROFILE_ID } from "../../../../khach-hang/_lib/customer-insights.ts";
import { saveCustomerProfile } from "../../../../../lib/server/db/customer-crm.ts";
import { customerProfileInput } from "../../../../../lib/server/http/customer-crm-input.ts";
import { readBoundedJson } from "../../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../../lib/server/http/problem.ts";
import { requireManager } from "../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../../modules/shared/application/errors.ts";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameHostMutation(request);
    await requireManager("customer:manage");
    const { id } = await params;
    if (!CRM_PROFILE_ID.test(id)) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ khách hàng.");
    const fields = customerProfileInput.safeParse(await readBoundedJson(request));
    if (!fields.success) throw new ApplicationError("VALIDATION_FAILED", "Kiểm tra lại tên khách hàng, email, số điện thoại và độ dài các trường.");
    return Response.json({ id: await saveCustomerProfile(fields.data, id) });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
