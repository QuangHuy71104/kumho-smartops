import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import PortalRecordPage from "../../../_components/PortalRecordPage";
import styles from "../../../_components/PortalRecords.module.css";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool.ts";
import { getCurrentAppUser, requireManager } from "../../../../lib/supabase/server.ts";
import { phoneLink } from "../../../../lib/passenger-contact";
import { supportStatus, supportTopicLabel } from "../../../../lib/support-request";

export const metadata: Metadata = { title: "Chi tiết yêu cầu hỗ trợ" };

export default async function SupportRequestPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ loi?: string }>;
}) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { id } = await params;
  const { loi } = await searchParams;
  if (!/^\d{1,18}$/u.test(id)) notFound();
  const { rows: [request] } = await getWorkspacePool().query(
    `SELECT request.subject, request.message, request.topic, request.contact_mode,
            request.order_reference, to_char(request.travel_date, 'DD/MM/YYYY') AS travel_date,
            request.started_at, request.resolved_at, request.reply,
            CASE WHEN request.contact_mode <> 'anonymous' THEN coalesce(profile.preferred_name, profile.display_name, request.contact_name) END AS display_name,
            CASE WHEN request.contact_mode <> 'anonymous' THEN coalesce(profile.email, request.contact_email) END AS email,
            CASE WHEN request.contact_mode <> 'anonymous' THEN coalesce(profile.phone, request.contact_phone) END AS phone
       FROM public.customer_support_requests AS request
       LEFT JOIN public.app_user_profiles AS profile ON profile.auth_user_id = request.auth_user_id
      WHERE request.id = $1`, [id],
  );
  if (!request) notFound();
  const anonymous = request.contact_mode === "anonymous";
  const callHref = typeof request.phone === "string" ? phoneLink(request.phone) : undefined;
  const emailHref = typeof request.email === "string" && /^[^\s<>?@]+@[^\s<>?@]+\.[^\s<>?@]+$/u.test(request.email)
    ? `mailto:${encodeURIComponent(request.email).replace("%40", "@")}` : undefined;

  async function updateRequest(fields: FormData) {
    "use server";
    const manager = await requireManager();
    const reply = String(fields.get("reply") ?? "").trim();
    const resolve = fields.get("action") === "resolve";
    if (reply.length > 2000 || (resolve && !reply)) {
      redirect(`/quan-tri/ho-tro/${id}?loi=phan-hoi`);
    }
    await getWorkspacePool().query(
      `UPDATE public.customer_support_requests
          SET started_at = coalesce(started_at, now()),
              reply = coalesce(nullif($3, ''), reply),
              replied_at = CASE WHEN $3 <> '' THEN now() ELSE replied_at END,
              resolved_at = CASE WHEN $4 THEN now() ELSE resolved_at END,
              resolved_by = CASE WHEN $4 THEN $2 ELSE resolved_by END
        WHERE id = $1 AND resolved_at IS NULL`,
      [id, manager.id, reply, resolve],
    );
    revalidatePath("/quan-tri/ho-tro");
    revalidatePath(`/quan-tri/ho-tro/${id}`);
  }

  return <PortalRecordPage activePath="/quan-tri/ho-tro" title={request.subject} subtitle={`Yêu cầu #${id}`}>
    <section className={`${styles.panel} ${styles.detail}`} aria-labelledby="support-message">
      <h2 id="support-message">Nội dung yêu cầu</h2>
      <dl className={styles.fields}>
        <div><dt>Loại hỗ trợ</dt><dd>{supportTopicLabel(request.topic)}</dd></div>
        <div><dt>Người gửi</dt><dd>{anonymous ? "Ẩn danh" : request.display_name ?? "Chưa có tên"}</dd></div>
        <div><dt>Cách gửi</dt><dd>{anonymous ? "Ẩn danh" : request.contact_mode === "guest" ? "Khách tự điền liên hệ" : "Tài khoản đã đăng nhập"}</dd></div>
        {!anonymous && <>
          <div><dt>Email</dt><dd>{emailHref ? <a href={emailHref}>{request.email}</a> : "Chưa cung cấp"}</dd></div>
          <div><dt>Số điện thoại</dt><dd>{callHref ? <a href={callHref}>{request.phone}</a> : "Chưa cung cấp"}</dd></div>
          {request.order_reference && <div><dt>Mã đơn vé</dt><dd>{request.order_reference}</dd></div>}
        </>}
        {request.travel_date && <div><dt>Ngày đi</dt><dd>{request.travel_date}</dd></div>}
        <div><dt>Trạng thái</dt><dd>{supportStatus(request.started_at, request.resolved_at)}</dd></div>
      </dl>
      <p className={styles.message}>{request.message}</p>
      {request.resolved_at && request.reply && <p className={styles.message}>{request.reply}</p>}
      {!request.resolved_at && <form action={updateRequest}>
        {loi === "phan-hoi" && <p role="alert">Nhập phản hồi tối đa 2.000 ký tự trước khi hoàn tất yêu cầu.</p>}
        <label>Phản hồi cho hành khách<textarea name="reply" defaultValue={request.reply ?? ""} rows={4} maxLength={2000} /></label>
        <div className={styles.actions}>
          <button type="submit" name="action" value="progress">Lưu đang xử lý</button>
          <button type="submit" name="action" value="resolve">Gửi phản hồi và hoàn tất</button>
        </div>
      </form>}
    </section>
  </PortalRecordPage>;
}
