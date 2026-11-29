import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import PortalShell from "../../_components/PortalShell";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool.ts";
import { getCurrentAppUser, requireManager } from "../../../lib/supabase/server.ts";
import styles from "./support.module.css";

export const metadata: Metadata = { title: "Hỗ trợ khách hàng" };

async function resolveRequest(formData: FormData) {
  "use server";
  const manager = await requireManager();
  const id = formData.get("id");
  if (typeof id !== "string" || !/^\d{1,18}$/u.test(id)) return;
  await getWorkspacePool().query(
    `UPDATE public.customer_support_requests SET resolved_at = now(), resolved_by = $2 WHERE id = $1 AND resolved_at IS NULL`,
    [id, manager.id],
  );
  revalidatePath("/quan-tri/ho-tro");
}

export default async function CustomerSupportPage() {
  const user = await getCurrentAppUser();
  if (user?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const result = await getWorkspacePool().query(
    `SELECT request.id, request.subject, request.message, request.resolved_at, profile.display_name, profile.email
       FROM public.customer_support_requests AS request
       JOIN public.app_user_profiles AS profile ON profile.auth_user_id = request.auth_user_id
      ORDER BY (request.resolved_at IS NOT NULL), request.id DESC LIMIT 100`,
  );
  return <PortalShell activePath="/quan-tri/ho-tro" eyebrow="Hành khách" title="Hỗ trợ khách hàng" subtitle="Xem và xử lý yêu cầu gửi từ trang đặt vé.">
    {result.rows.length ? <ul className={styles.inbox}>{result.rows.map((request) => <li key={request.id}>
      <h2>#{request.id} · {request.subject}</h2>
      <p>{request.display_name} · <a href={`mailto:${request.email}`}>{request.email}</a></p>
      <p className={styles.message}>{request.message}</p>
      {request.resolved_at ? <strong>Đã xử lý</strong> : <form action={resolveRequest}>
        <input type="hidden" name="id" value={request.id} />
        <button type="submit">Đánh dấu đã xử lý</button>
      </form>}
    </li>)}</ul> : <p>Chưa có yêu cầu hỗ trợ.</p>}
  </PortalShell>;
}
