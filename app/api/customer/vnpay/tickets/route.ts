import { bookingBasePath } from "../../../../../lib/booking-demo-path.ts";
import { demoPaymentsEnabled } from "../../../../../lib/demo-payments.ts";
import { readMyTicketData } from "../../../../../lib/server/db/customer-orders.ts";
import { getWorkspacePool } from "../../../../../lib/server/db/workspace-pool.ts";
import { errorProblemResponse, HttpProblem } from "../../../../../lib/server/http/problem.ts";
import { onlineGoogleEmail, onlineGoogleKey, readVNPayTicketGrant } from "../../../../../lib/server/payments/vnpay-google-session.ts";

export async function POST(request: Request) {
  try {
    if (!bookingBasePath || !demoPaymentsEnabled()) throw new HttpProblem({ status: 404, code: "VNPAY_TICKETS_NOT_FOUND" });
    const key = onlineGoogleKey();
    const grant = /^Bearer (\S+)$/u.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
    const primaryUserId = key ? readVNPayTicketGrant(grant, key) : null;
    if (!primaryUserId) throw new HttpProblem({ status: 403, code: "VNPAY_TICKETS_FORBIDDEN" });

    const { rows: [user] } = await getWorkspacePool().query<{ id: string }>(
      "SELECT id FROM auth.users WHERE email = $1 LIMIT 1",
      [onlineGoogleEmail(primaryUserId)],
    );
    const data = user ? await readMyTicketData(user.id) : { orders: [], passes: [] };
    return Response.json(data, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
