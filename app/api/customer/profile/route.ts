import { updatePassengerProfile } from "../../../../lib/server/db/passenger-profile.ts";
import { readPassengerProfileForm } from "../../../../lib/server/http/passenger-profile-form.ts";
import { requiredEmailInput } from "../../../../lib/server/http/passenger-booking-input.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để cập nhật hồ sơ.");
    if (!user.isGoogle || user.isLinkedGoogle || user.role !== "customer") {
      throw new ApplicationError("FORBIDDEN", "Hãy cập nhật hồ sơ bằng tài khoản Google trên website KumhoGo.");
    }
    if (!requiredEmailInput.safeParse(user.email).success) throw new ApplicationError("VALIDATION_FAILED", "Hãy đăng nhập bằng tài khoản Google có email hợp lệ.");
    const { fields, avatar } = await readPassengerProfileForm(request);
    await updatePassengerProfile(user.id, fields, avatar);
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
