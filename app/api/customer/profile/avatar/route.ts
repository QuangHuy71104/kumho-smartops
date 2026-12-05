import { readPassengerAvatar } from "../../../../../lib/server/db/passenger-profile.ts";
import { errorProblemResponse } from "../../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../../lib/supabase/server.ts";

const privateHeaders = { "cache-control": "private, no-store", vary: "Cookie" };

export async function GET() {
  try {
    const user = await getCurrentAppUser();
    if (!user) return new Response(null, { status: 401, headers: privateHeaders });
    const avatar = await readPassengerAvatar(user.id);
    if (!avatar) return new Response(null, { status: 404, headers: privateHeaders });
    return new Response(new Uint8Array(avatar), {
      headers: { ...privateHeaders, "content-type": "image/webp" },
    });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
