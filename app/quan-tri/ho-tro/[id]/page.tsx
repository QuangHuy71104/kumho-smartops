import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import PortalRecordPage from "../../../_components/PortalRecordPage";
import styles from "../../../_components/PortalRecords.module.css";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool.ts";
import { getCurrentAppUser, requireManager } from "../../../../lib/supabase/server.ts";

export const metadata: Metadata = { title: "Chi tiết yêu cầu hỗ trợ" };

export default async function SupportRequestPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { id } = await params;
  if (!/^\d{1,18}$/u.test(id)) notFound();
  const { rows: [request] } = await getWorkspacePool().query(
    `SELECT request.subject, request.message, request.resolved_at, profile.display_name, profile.email
       FROM public.customer_support_requests AS request
       JOIN public.app_user_profiles AS profile ON profile.auth_user_id = request.auth_user_id
      WHERE request.id = $1`, [id],
  );
  if (!request) notFound();

  async function resolveRequest() {
    "use server";
    const manager = await requireManager();
    await getWorkspacePool().query(
      "UPDATE public.customer_support_requests SET resolved_at = now(), resolved_by = $2 WHERE id = $1 AND resolved_at IS NULL",
      [id, manager.id],
    );
    revalidatePath("/quan-tri/ho-tro");
    revalidatePath(`/quan-tri/ho-tro/${id}`);
  }

  return <PortalRecordPage activePath="/quan-tri/ho-tro" title={request.subject} subtitle={`Yêu cầu #${id}`}>
    <section className={`${styles.panel} ${styles.detail}`} aria-labelledby="support-message">
      <h2 id="support-message">Nội dung yêu cầu</h2>
      <dl className={styles.fields}>
        <div><dt>Người gửi</dt><dd>{request.display_name}</dd></div>
        <div><dt>Email</dt><dd><a href={`mailto:${request.email}`}>{request.email}</a></dd></div>
        <div><dt>Trạng thái</dt><dd>{request.resolved_at ? "Đã xử lý" : "Chờ xử lý"}</dd></div>
      </dl>
      <p className={styles.message}>{request.message}</p>
      {!request.resolved_at && <form action={resolveRequest}><button type="submit">Đánh dấu đã xử lý</button></form>}
    </section>
  </PortalRecordPage>;
}
