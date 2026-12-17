import { z } from "zod";
import { requireManager } from "../../../../lib/supabase/server";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool";
import { requireSameHostMutation } from "../../../../lib/work-center";
import { readBoundedJson } from "../../../../lib/server/http/json-body";
import { errorProblemResponse } from "../../../../lib/server/http/problem";
export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const actor = await requireManager("trip:operate");
    if (actor.role !== "driver") return new Response(null, { status: 403 });
    const parsed = z
      .object({ trip: z.string().max(24), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
      .safeParse(await readBoundedJson(request));
    if (!parsed.success) return new Response(null, { status: 400 });
    const { trip, lat, lng } = parsed.data;
    const result = await getWorkspacePool().query(
      `INSERT INTO public.trip_positions(trip_id,latitude,longitude)
      SELECT t.id,$2,$3 FROM public.ticket_trips t JOIN public.driver_shifts s ON t.crew_shift_id=s.id
        JOIN public.staff_members m ON m.driver_id=s.driver_id
      WHERE t.id=$1 AND t.status='departed' AND m.user_id=$4 AND m.enabled FOR SHARE OF t
      ON CONFLICT(trip_id) DO UPDATE SET latitude=$2,longitude=$3,recorded_at=now()`,
      [trip, lat, lng, actor.id],
    );
    return new Response(null, { status: result.rowCount ? 204 : 403 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
