import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PortalShell from "../../_components/PortalShell";
import PortalPageLink from "../../_components/PortalPageLink";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { supportStatus, supportTopicLabel } from "../../../lib/support-request";
import styles from "../../_components/PortalRecords.module.css";

export const metadata: Metadata = { title: "Hỗ trợ khách hàng" };

export default async function CustomerSupportPage() {
  const user = await getCurrentAppUser();
  if (user?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const result = await getWorkspacePool().query(
    `SELECT request.id, request.subject, request.topic, request.started_at, request.resolved_at, request.contact_mode,
            CASE WHEN request.contact_mode <> 'anonymous'
              THEN coalesce(profile.preferred_name, profile.display_name, request.contact_name) END AS display_name
       FROM public.customer_support_requests AS request
       LEFT JOIN public.app_user_profiles AS profile ON profile.auth_user_id = request.auth_user_id
      ORDER BY (request.resolved_at IS NOT NULL), request.id DESC LIMIT 100`,
  );
  return <PortalShell activePath="/quan-tri/ho-tro" eyebrow="Hành khách" title="Hỗ trợ khách hàng" subtitle="Xem và xử lý yêu cầu gửi từ trang đặt vé.">
    <section className={styles.panel} aria-labelledby="support-list-title">
      <header className={styles.panelHeader}><h2 id="support-list-title">Danh sách yêu cầu</h2><p>{result.rows.length} yêu cầu gần nhất</p></header>
      {result.rows.length ? <div className={styles.tableWrap}><table className={styles.table} aria-labelledby="support-list-title">
        <thead><tr><th scope="col">Yêu cầu</th><th scope="col">Loại hỗ trợ</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
        <tbody>{result.rows.map((request) => <tr key={request.id}>
          <td><strong>{request.subject}</strong><small>#{request.id} · {request.display_name ?? "Ẩn danh"}</small><small className={styles.mobileInfo}>{supportStatus(request.started_at, request.resolved_at)}</small></td>
          <td>{supportTopicLabel(request.topic)}</td>
          <td>{supportStatus(request.started_at, request.resolved_at)}</td>
          <td><PortalPageLink href={`/quan-tri/ho-tro/${request.id}`} label={`Xem thêm yêu cầu #${request.id}`}>Xem thêm</PortalPageLink></td>
        </tr>)}</tbody>
      </table></div> : <p className={styles.empty}>Chưa có yêu cầu hỗ trợ.</p>}
    </section>
  </PortalShell>;
}
