import { requireStaffPage } from "../../../lib/supabase/server";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import { localTime } from "../../../lib/server/db/ops";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { Grid, Panel } from "../Operations";
import form from "../../ve-xe/lich-chay/timetable.module.css";

export default async function Audit({ searchParams }: { searchParams: Promise<{ q?: string; day?: string }> }) {
  await requireStaffPage("staff:manage");
  const { q, day } = await searchParams;
  const rows = await getWorkspacePool().query(
    `SELECT h.*,p.email FROM public.ops_history h LEFT JOIN public.app_user_profiles p ON p.auth_user_id=h.actor
    WHERE concat_ws(' ',p.email,h.entity,h.item,h.description) ILIKE '%'||$1||'%'
    AND ($2='' OR to_char(h.happened_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD')=$2) ORDER BY h.id DESC LIMIT 200`,
    [q?.trim().slice(0, 100) ?? "", day ?? ""],
  );
  return (
    <PortalRecordPage
      activePath="/quan-tri"
      title="Nhật ký hoạt động"
      subtitle="200 sự kiện gần nhất theo bộ lọc. Chỉ lưu tên trường thay đổi, không lưu giá trị thông tin cá nhân."
    >
      <Panel title="Tra cứu thay đổi">
        <form className={form.form}>
          <label>
            Mã, bảng hoặc email
            <input type="search" name="q" defaultValue={q} />
          </label>
          <label>
            Ngày
            <input type="date" name="day" defaultValue={day} />
          </label>
          <button>Lọc</button>
        </form>
        <Grid
          names={["Thời gian", "Người thực hiện", "Phân hệ", "Mã", "Thao tác", "Trường thay đổi"]}
          rows={rows.rows.map((x) => [
            localTime(x.happened_at),
            x.email ?? "Chưa xác định",
            x.entity,
            x.item,
            x.action === "UPDATE" ? "Cập nhật" : x.action === "INSERT" ? "Thêm" : "Xóa",
            x.description,
          ])}
        />
      </Panel>
    </PortalRecordPage>
  );
}
