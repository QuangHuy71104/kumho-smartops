import { z } from "zod";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

const supportRequest = z.union([
  z.strictObject({ subject: z.string().trim().min(3).max(120), message: z.string().trim().min(10).max(2000) }),
  z.strictObject({
    orderId: z.string().trim().toUpperCase().regex(/^KGO-\d{6}-[0-9A-F]{10}$/u),
    invoiceAction: z.enum(["issue", "retrieve"]),
    message: z.string().trim().max(2000).default(""),
  }),
]);

const invoiceSubjects = { issue: "Yêu cầu xuất hóa đơn", retrieve: "Yêu cầu nhận lại hóa đơn" } as const;

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để gửi yêu cầu.");
    const result = supportRequest.safeParse(await readBoundedJson(request));
    if (!result.success) throw new ApplicationError("VALIDATION_FAILED", "Vui lòng kiểm tra lại thông tin yêu cầu.");
    const data = result.data;
    const invoice = "orderId" in data ? data : null;
    const subject = "subject" in data ? data.subject : `${invoiceSubjects[data.invoiceAction]} · ${data.orderId}`;
    const saved = await getWorkspacePool().query(
      `INSERT INTO public.customer_support_requests (auth_user_id, subject, message)
       SELECT $1, $2, $3
        WHERE $4::varchar IS NULL OR EXISTS (
          SELECT 1 FROM public.passenger_booking_orders WHERE id = $4 AND auth_user_id = $1
        )
       RETURNING id`,
      [user.id, subject, data.message || "Vui lòng hỗ trợ hóa đơn cho đơn vé này.", invoice?.orderId ?? null],
    );
    if (!saved.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy mã đơn trong tài khoản của bạn.");
    return Response.json({ id: saved.rows[0].id }, { status: 201 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
