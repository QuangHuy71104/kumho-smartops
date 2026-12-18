import { getStaffPool } from "../../../../../lib/server/db/staff-pool.ts";
import { z } from "zod";
import { findCustomerContactByPhone } from "../../../../../lib/server/db/customer-identity.ts";
import { readBoundedJson } from "../../../../../lib/server/http/json-body.ts";
import { customerPhoneInput } from "../../../../../lib/server/http/passenger-booking-input.ts";
import { errorProblemResponse } from "../../../../../lib/server/http/problem.ts";
import { requireManager } from "../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../../modules/shared/application/errors.ts";

const phoneLookup = z.strictObject({ phone: customerPhoneInput });

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    await requireManager("customer:read");
    const input = phoneLookup.safeParse(await readBoundedJson(request));
    if (!input.success) throw new ApplicationError("VALIDATION_FAILED", "Nhập số điện thoại hợp lệ từ 7 đến 15 chữ số.");
    const contact = await findCustomerContactByPhone(input.data.phone,{db:getStaffPool()});
    return Response.json({ contact }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
