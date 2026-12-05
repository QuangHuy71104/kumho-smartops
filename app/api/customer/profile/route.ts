import { updatePassengerProfile } from "../../../../lib/server/db/passenger-profile.ts";
import { readPassengerProfileForm } from "../../../../lib/server/http/passenger-profile-form.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để cập nhật hồ sơ.");
    const { fields, avatar } = await readPassengerProfileForm(request);
    await updatePassengerProfile(user.id, fields, avatar);
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
