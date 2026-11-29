import { ApplicationError } from "../../../../../../modules/shared/application/errors.ts";
import { performWorkItemAction } from "../../../../../../lib/server/db/work-center-repository.ts";
import { readBoundedJson } from "../../../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../../../lib/server/http/problem.ts";
import { requestIdFromHeaders, REQUEST_ID_HEADER } from "../../../../../../lib/server/http/request-id.ts";
import {
  decodeWorkItemActionBody,
  decodeWorkItemId,
  requireSameHostMutation,
} from "../../../../../../lib/work-center.ts";
import { requireManager } from "../../../../../../lib/supabase/server.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function responseHeaders(requestId: string) {
  return {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    [REQUEST_ID_HEADER]: requestId,
  };
}

export async function POST(request: Request, context: RouteContext) {
  const requestId = requestIdFromHeaders(request.headers);
  try {
    requireSameHostMutation(request);
    const actor = await requireManager();
    const id = decodeWorkItemId((await context.params).id);
    if (!id) throw new ApplicationError("NOT_FOUND", "Không tìm thấy công việc.");
    const body = decodeWorkItemActionBody(await readBoundedJson(request));
    const item = await performWorkItemAction({
      id,
      actorLabel: actor.displayName.slice(0, 120),
      action: body.action,
      note: body.note,
    });
    return Response.json(
      { data: item, meta: { requestId } },
      { headers: responseHeaders(requestId) },
    );
  } catch (error) {
    return errorProblemResponse(error, requestId);
  }
}
