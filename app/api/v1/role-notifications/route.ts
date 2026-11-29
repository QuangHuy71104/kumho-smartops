import {
  listRoleNotifications,
  markRoleNotificationsRead,
} from "../../../../lib/server/db/work-center-repository.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { requestIdFromHeaders, REQUEST_ID_HEADER } from "../../../../lib/server/http/request-id.ts";
import {
  decodeNotificationReadBody,
  requireSameHostMutation,
} from "../../../../lib/work-center.ts";
import { requireManager } from "../../../../lib/supabase/server.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function responseHeaders(requestId: string) {
  return {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    [REQUEST_ID_HEADER]: requestId,
  };
}

function responsePayload(
  data: Awaited<ReturnType<typeof listRoleNotifications>>,
  requestId: string,
) {
  return {
    data,
    meta: {
      count: data.length,
      unreadCount: data.filter((notification) => notification.readAt === null).length,
      requestId,
    },
  };
}

export async function GET(request: Request) {
  const requestId = requestIdFromHeaders(request.headers);
  try {
    await requireManager();
    const notifications = await listRoleNotifications();
    return Response.json(
      responsePayload(notifications, requestId),
      { headers: responseHeaders(requestId) },
    );
  } catch (error) {
    return errorProblemResponse(error, requestId);
  }
}

export async function PUT(request: Request) {
  const requestId = requestIdFromHeaders(request.headers);
  try {
    requireSameHostMutation(request);
    await requireManager();
    const input = decodeNotificationReadBody(await readBoundedJson(request));
    const notifications = await markRoleNotificationsRead(input);
    return Response.json(
      responsePayload(notifications, requestId),
      { headers: responseHeaders(requestId) },
    );
  } catch (error) {
    return errorProblemResponse(error, requestId);
  }
}
