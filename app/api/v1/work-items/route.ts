import {
  createAssignedWorkItem,
  listWorkItemsForManager,
} from "../../../../lib/server/db/work-center-repository.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { requestIdFromHeaders, REQUEST_ID_HEADER } from "../../../../lib/server/http/request-id.ts";
import {
  decodeCreateWorkItemBody,
  decodeWorkItemId,
  requireSameHostMutation,
} from "../../../../lib/work-center.ts";
import { requireManager } from "../../../../lib/supabase/server.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function responseHeaders(requestId: string) {
  return {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    [REQUEST_ID_HEADER]: requestId,
  };
}

export async function GET(request: Request) {
  const requestId = requestIdFromHeaders(request.headers);
  try {
    await requireManager();
    const requestedId = new URL(request.url).searchParams.get("id");
    const itemId = decodeWorkItemId(requestedId);
    if (requestedId !== null && itemId === null) throw new ApplicationError("BAD_REQUEST", "Mã công việc không hợp lệ.");
    const result = await listWorkItemsForManager(itemId ?? undefined);
    return Response.json(
      {
        data: result.items,
        meta: {
          count: result.items.length,
          summary: result.summary,
          requestId,
        },
      },
      { headers: responseHeaders(requestId) },
    );
  } catch (error) {
    return errorProblemResponse(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = requestIdFromHeaders(request.headers);
  try {
    requireSameHostMutation(request);
    const actor = await requireManager();
    const data = decodeCreateWorkItemBody(await readBoundedJson(request));
    const item = await createAssignedWorkItem({
      actorRole: "operations-manager",
      actorLabel: actor.displayName.slice(0, 120),
      data: { ...data, assignedRole: data.workKind === "audit" ? "auditor" : "operations-manager" },
    });
    return Response.json(
      { data: item, meta: { requestId } },
      {
        status: 201,
        headers: {
          ...responseHeaders(requestId),
          location: `/api/v1/work-items/${item.id}`,
        },
      },
    );
  } catch (error) {
    return errorProblemResponse(error, requestId);
  }
}
