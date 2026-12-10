import { createOperationalRecord, listOperationalRecords, operationsKind } from "../../../../../lib/server/db/operational-records.ts";
import { readBoundedJson } from "../../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../../lib/server/http/problem.ts";
import { requireManager } from "../../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../../lib/work-center.ts";

type Context = { params: Promise<{ kind: string }> };
const noStore = { "cache-control": "private, no-store" };

export async function GET(_request: Request, context: Context) {
  try {
    await requireManager();
    const data = await listOperationalRecords(operationsKind((await context.params).kind));
    return Response.json({ data }, { headers: noStore });
  } catch (error) { return errorProblemResponse(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    requireSameHostMutation(request);
    await requireManager();
    const id = await createOperationalRecord(operationsKind((await context.params).kind), await readBoundedJson(request));
    return Response.json({ id }, { status: 201, headers: noStore });
  } catch (error) { return errorProblemResponse(error); }
}
