import { z } from "zod";
import { CRM_PROFILE_ID } from "../../../../../khach-hang/_lib/customer-insights.ts";
import { changeCustomerPhone } from "../../../../../../lib/server/db/customer-identity.ts";
import { readBoundedJson } from "../../../../../../lib/server/http/json-body.ts";
import { customerPhoneInput } from "../../../../../../lib/server/http/passenger-booking-input.ts";
import { errorProblemResponse } from "../../../../../../lib/server/http/problem.ts";
import { requireManager } from "../../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../../../modules/shared/application/errors.ts";

const phoneChange = z.strictObject({ phone: customerPhoneInput });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameHostMutation(request);
    await requireManager("customer:manage");
    const { id } = await params;
    if (!CRM_PROFILE_ID.test(id)) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ khách hàng.");
    const input = phoneChange.safeParse(await readBoundedJson(request));
    if (!input.success) throw new ApplicationError("VALIDATION_FAILED", "Nhập số điện thoại hợp lệ từ 7 đến 15 chữ số.");
    await changeCustomerPhone(id, input.data.phone);
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
