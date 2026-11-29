import { z } from "zod";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse } from "../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

const supportRequest = z.strictObject({
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(2000),
});

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để gửi yêu cầu.");
    const result = supportRequest.safeParse(await readBoundedJson(request));
    if (!result.success) throw new ApplicationError("VALIDATION_FAILED", "Chủ đề hoặc nội dung không hợp lệ.");
    const saved = await getWorkspacePool().query(
      `INSERT INTO public.customer_support_requests (auth_user_id, subject, message) VALUES ($1, $2, $3) RETURNING id`,
      [user.id, result.data.subject, result.data.message],
    );
    return Response.json({ id: saved.rows[0].id }, { status: 201 });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
