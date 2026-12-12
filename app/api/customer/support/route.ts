import { z } from "zod";
import { createHash, randomBytes } from "node:crypto";
import { ipAddress } from "@vercel/functions";
import { isTravelDate } from "../../../dat-ve/_lib/booking-search.ts";
import { ORDER_CODE } from "../../../../lib/customer-orders.ts";
import { containsSupportContact, supportTopicIds } from "../../../../lib/support-request.ts";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool.ts";
import { customerNameInput, customerPhoneInput, requiredEmailInput } from "../../../../lib/server/http/passenger-booking-input.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse, HttpProblem } from "../../../../lib/server/http/problem.ts";
import { getCurrentAppUser } from "../../../../lib/supabase/server.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";
import { ApplicationError } from "../../../../modules/shared/application/errors.ts";

const details = {
  topic: z.enum(supportTopicIds),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(2000),
  travelDate: z.union([z.string().refine((date) => isTravelDate(date) && date >= "1900-01-01"), z.literal("")]).optional(),
};
const orderReference = z.union([z.string().trim().toUpperCase().regex(ORDER_CODE), z.literal("")]).optional();
const supportRequest = z.union([
  z.discriminatedUnion("mode", [
    z.strictObject({ mode: z.literal("account"), ...details, orderReference }),
    z.strictObject({ mode: z.literal("guest"), ...details, orderReference, name: customerNameInput, phone: customerPhoneInput, email: requiredEmailInput }),
    z.strictObject({ mode: z.literal("anonymous"), ...details }),
  ]),
  z.strictObject({ subject: z.string().trim().min(3).max(120), message: z.string().trim().min(10).max(2000) }),
  z.strictObject({
    orderId: z.string().trim().toUpperCase().regex(/^KGO-\d{6}-[0-9A-F]{10}$/u),
    invoiceAction: z.enum(["issue", "retrieve"]),
    message: z.string().trim().max(2000).default(""),
  }),
]);

const invoiceSubjects = { issue: "Yêu cầu xuất hóa đơn", retrieve: "Yêu cầu nhận lại hóa đơn" } as const;
const attempts = new Map<string, number>();
let windowEndsAt = 0;

function admitSupportRequest(request: Request) {
  const now = Date.now();
  if (now >= windowEndsAt) {
    attempts.clear();
    windowEndsAt = now + 10 * 60_000;
  }
  const key = ipAddress(request) || "local";
  const count = attempts.get(key) ?? 0;
  if (count >= 10 || attempts.size >= 2000) {
    throw new HttpProblem({ status: 429, code: "SUPPORT_RATE_LIMIT", detail: "Bạn đã gửi nhiều yêu cầu. Vui lòng thử lại sau." });
  }
  attempts.set(key, count + 1);
}

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const body = await readBoundedJson(request);
    const result = supportRequest.safeParse(body);
    if (!result.success) {
      const modeSchema = supportRequest.options[0];
      const fields = modeSchema.safeParse(body);
      const message = !fields.success ? fields.error.issues.find((issue) => ["phone", "email", "name"].includes(String(issue.path[0])))?.message : undefined;
      throw new ApplicationError("VALIDATION_FAILED", message ?? "Kiểm tra chủ đề, nội dung, ngày đi và định dạng mã đơn (nếu có).");
    }
    const data = result.data;
    const trackingCode = randomBytes(24).toString("hex");
    const digest = createHash("sha256").update(trackingCode).digest("hex");
    const receipt = (id: string) => Response.json({ id, trackingCode }, {
      status: 201, headers: { "cache-control": "no-store" },
    });
    if ("mode" in data) {
      if (data.mode === "anonymous" && containsSupportContact(`${data.subject} ${data.message}`)) {
        throw new ApplicationError("VALIDATION_FAILED", "Hãy xóa số điện thoại, email hoặc mã đơn khỏi yêu cầu ẩn danh.");
      }
      const account = data.mode === "account" ? await getCurrentAppUser() : null;
      if (data.mode === "account" && !account) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Phiên đăng nhập đã hết. Hãy đăng nhập lại hoặc nhập thông tin liên hệ.");
      if (!account) admitSupportRequest(request);
      const saved = await getWorkspacePool().query(
        `INSERT INTO public.customer_support_requests
          (auth_user_id, contact_mode, topic, subject, message, contact_name, contact_email, contact_phone, order_reference, travel_date, tracking_digest)
         SELECT $1, $2, $3, $4, $5,
            coalesce($6, profile.preferred_name, profile.display_name), coalesce($7, $8, profile.email),
            coalesce($9, profile.phone), $10, $11, $12
         FROM (SELECT 1) AS input
         LEFT JOIN public.app_user_profiles AS profile ON profile.auth_user_id = $1
         RETURNING id`,
        [account?.id ?? null, data.mode, data.topic, data.subject, data.message,
          data.mode === "guest" ? data.name : null, data.mode === "guest" ? data.email : null, account?.email || null,
          data.mode === "guest" ? data.phone : null, "orderReference" in data ? data.orderReference || null : null,
          data.travelDate || null, digest],
      );
      return receipt(saved.rows[0].id);
    }
    const user = await getCurrentAppUser();
    if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để gửi yêu cầu.");
    const invoice = "orderId" in data ? data : null;
    const subject = "subject" in data ? data.subject : `${invoiceSubjects[data.invoiceAction]} · ${data.orderId}`;
    const saved = await getWorkspacePool().query(
      `INSERT INTO public.customer_support_requests (auth_user_id, subject, message, topic, order_reference, tracking_digest)
       SELECT $1, $2, $3, $5, $4, $6
        WHERE $4::varchar IS NULL OR EXISTS (
          SELECT 1 FROM public.passenger_booking_orders WHERE id = $4 AND auth_user_id = $1
        )
       RETURNING id`,
      [user.id, subject, data.message || "Vui lòng hỗ trợ hóa đơn cho đơn vé này.", invoice?.orderId ?? null, invoice ? "invoice" : "other", digest],
    );
    if (!saved.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy mã đơn trong tài khoản của bạn.");
    return receipt(saved.rows[0].id);
  } catch (error) {
    return errorProblemResponse(error);
  }
}
