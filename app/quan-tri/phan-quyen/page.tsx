import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaffPage } from "../../../lib/supabase/server";
import { changeStaffRole, staffDirectory } from "../../../lib/server/db/staff-roles";
import { STAFF_ROLES, roleLabels, type StaffRole } from "../../../lib/staff-access";
import PortalRecordPage from "../../_components/PortalRecordPage";
import records from "../../_components/PortalRecords.module.css";
import styles from "./roles.module.css";
import RoleForm from "./RoleForm";

export const metadata: Metadata = { title: "Phân quyền nhân viên" };
const path = "/quan-tri/phan-quyen";
const scope: Record<StaffRole, string> = {
  driver: "Chỉ xem chuyến được phân công, quét vé, chia sẻ vị trí và ghi nhận sự cố.",
  manager: "Xem và xử lý toàn bộ nghiệp vụ, quản lý tin tức, công việc và quyền truy cập.",
  ticket_agent: "Bán, sửa, hủy vé, thu tiền tại quầy, chăm sóc khách hàng, xử lý đơn hàng và hợp đồng.",
  dispatcher: "Quản lý lịch chạy, điều phối xe, tài xế, ca làm, bảo dưỡng và quét vé lên xe.",
  accountant: "Đối soát vé, ghi nhận hoàn tiền, quản lý hóa đơn, công nợ và xuất báo cáo.",
};

async function save(fields: FormData) {
  "use server";
  const changed = await changeStaffRole(fields);
  revalidatePath(path);
  redirect(path + (changed ? "?ket-qua=da-luu" : "?ket-qua=kiem-tra"));
}

export default async function StaffAccessPage({ searchParams }: { searchParams: Promise<{ "ket-qua"?: string }> }) {
  await requireStaffPage("staff:manage");
  const { accounts, actor, history } = await staffDirectory();
  const status = (await searchParams)["ket-qua"];
  return <PortalRecordPage activePath="/quan-tri" title="Phân quyền nhân viên"
    subtitle="Mỗi tài khoản nội bộ có một vai trò. Quyền mới áp dụng từ yêu cầu tiếp theo.">
    {status === "da-luu" && <p role="status" className={styles.saved}>Đã cập nhật quyền truy cập.</p>}
    {status === "kiem-tra" && <p role="alert" className={styles.warning}>Chưa lưu được. Kiểm tra lại tài khoản và vai trò hiện tại.</p>}
    <section className={records.panel}>
      <header className={records.panelHeader}><h2>Tài khoản nhân viên</h2>
        <p>Tạo tài khoản email và mật khẩu trong Supabase Auth rồi tải lại trang này. Tài khoản khách đăng nhập bằng Google được tách riêng.</p>
      </header>
      {accounts.map((account) => <article className={styles.row} key={account.id}>
        <div><strong>{account.name}</strong><small>{account.email}</small></div>
        <span>{roleLabels[account.role]}</span>
        {account.id === actor ? <small>Tài khoản của bạn</small> :
          <RoleForm key={account.role} id={account.id} email={account.email} current={account.role} save={save} />}
      </article>)}
    </section>
    <section className={styles.roles} aria-label="Phạm vi từng vai trò">
      {STAFF_ROLES.map((role) => <article className={records.panel} key={role}>
        <h2>{roleLabels[role]}</h2><p>{scope[role]}</p>
      </article>)}
    </section>
    <section className={records.panel}>
      <header className={records.panelHeader}><h2>Lịch sử phân quyền</h2><p>20 thay đổi gần nhất</p></header>
      {history.length === 0 && <p className={records.empty}>Chưa có thay đổi quyền từ trang này.</p>}
      {history.map((entry) => <article className={styles.row} key={entry.id}>
        <div><strong>{entry.target ?? "Tài khoản đã xóa"}</strong><small>{entry.at.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</small></div>
        <span>{roleLabels[entry.before]} → {roleLabels[entry.after]}</span>
        <small>Người thực hiện · {entry.actor ?? "Tài khoản đã xóa"}</small>
      </article>)}
    </section>
  </PortalRecordPage>;
}
