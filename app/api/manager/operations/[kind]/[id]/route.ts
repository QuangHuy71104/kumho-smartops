import { operationsKind, updateOperationalRecord } from "../../../../../../lib/server/db/operational-records.ts";
import { readBoundedJson } from "../../../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../../../lib/server/http/problem.ts";
import { requireManager } from "../../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../../lib/work-center.ts";

export async function PATCH(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  try {
    requireSameHostMutation(request);
    const { id, kind } = await params;
    await requireManager(kind === "orders" ? "cargo-order:transition" : "contract:transition");
    await updateOperationalRecord(operationsKind(kind), id, await readBoundedJson(request));
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) { return errorProblemResponse(error); }
}
