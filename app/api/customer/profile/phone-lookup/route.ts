import { z } from "zod";
import { findCustomerContactByPhone } from "../../../../../lib/server/db/customer-identity.ts";
import { readBoundedJson } from "../../../../../lib/server/http/json-body.ts";
import { customerPhoneInput } from "../../../../../lib/server/http/passenger-booking-input.ts";
import { errorProblemResponse } from "../../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../../modules/shared/application/errors.ts";

const phoneLookup = z.strictObject({ phone: customerPhoneInput });

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const owner = await getCurrentAppUser();
    if (!owner?.isGoogle || owner.isLinkedGoogle || owner.role !== "customer") {
      throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập Google để sử dụng thông tin hồ sơ của bạn.");
    }
    const input = phoneLookup.safeParse(await readBoundedJson(request));
    if (!input.success) throw new ApplicationError("VALIDATION_FAILED", "Nhập số điện thoại hợp lệ từ 7 đến 15 chữ số.");
    const contact = await findCustomerContactByPhone(input.data.phone, { ownerId: owner.id });
    return Response.json({ contact: contact ? { name: contact.name, phone: contact.phone, email: contact.email,
      address: contact.address, addressPoint: contact.addressPoint } : null },
      { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
