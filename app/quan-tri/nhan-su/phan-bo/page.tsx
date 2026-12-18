import { z } from "zod";
import PortalRecordPage from "../../../_components/PortalRecordPage";
import { requireStaffPage } from "../../../../lib/supabase/server";
import { getWorkspacePool } from "../../../../lib/server/db/workspace-pool";
import { branches, demand, runOperation, text } from "../../../../lib/server/db/ops";
import { Fields, Grid, Panel, Result, Select, type Query } from "../../Operations";

const resources = {
  drivers: ["Tài xế", "full_name"],
  vehicles: ["Phương tiện", "name"],
  customers: ["Khách hàng", "display_name"],
  invoices: ["Hóa đơn", "customer_name"],
  customer_support_requests: ["Hỗ trợ", "subject"],
  transport_orders: ["Đơn hàng", "customer_name"],
  contract_requests: ["Hợp đồng", "title"],
  maintenance_schedule: ["Lịch bảo dưỡng", "title"],
  dispatch_tasks: ["Điều phối", "route_code"],
  ticket_trips: ["Chuyến đã công bố", "vehicle_display"],
} as const;
const kinds = z.enum(Object.keys(resources) as [keyof typeof resources, ...(keyof typeof resources)[]]);
const path = "/quan-tri/nhan-su/phan-bo";
async function assign(form: FormData) {
  "use server";
  const kind = kinds.safeParse(form.get("kind"));
  await runOperation(
    "staff:manage",
    path + "?loai=" + (kind.success ? kind.data : "drivers"),
    z.object({ kind: kinds, branch: text(24), item: text(80) }),
    form,
    async (db, d) => {
      const result = await db.query(
        `UPDATE public.${d.kind} SET branch_id=$1 WHERE id::text=$2 AND branch_id IS NULL
   AND EXISTS(SELECT FROM public.branches WHERE id=$1 AND status='active' AND organization_id='KSO-TRANSPORT')
   ${d.kind === "ticket_trips" ? "AND published_at IS NOT NULL AND crew_shift_id IS NULL" : ""}`,
        [d.branch, d.item],
      );
      demand(result.rowCount, "Hồ sơ đã được phân bổ hoặc không còn hợp lệ.");
    },
  );
}
export default async function Allocation({ searchParams }: { searchParams: Promise<Query & { loai?: string }> }) {
  await requireStaffPage("staff:manage");
  const query = await searchParams;
  const kind = kinds.catch("drivers").parse(query.loai);
  const options = await branches();
  const rows = await getWorkspacePool()
    .query(`SELECT id::text AS id,${resources[kind][1]} AS label FROM public.${kind} WHERE branch_id IS NULL
  ${kind === "ticket_trips" ? "AND published_at IS NOT NULL AND crew_shift_id IS NULL" : ""} ORDER BY label,id`);
  return (
    <PortalRecordPage
      activePath="/quan-tri"
      title="Hồ sơ chưa phân bổ"
      backHref="/quan-tri/nhan-su"
      subtitle="Chọn đơn vị chịu trách nhiệm sau khi kiểm tra hồ sơ. Các mục đã phân bổ sẽ rời khỏi danh sách."
    >
      <Result query={query} />
      <Panel title={resources[kind][0]}>
        <form>
          <Select
            label="Nhóm hồ sơ"
            name="loai"
            value={kind}
            options={Object.entries(resources).map(([id, [name]]) => ({ id, name }))}
          />
          <button>Xem danh sách</button>
        </form>
        <Grid
          names={["Mã", "Hồ sơ", "Phân bổ"]}
          rows={rows.rows.map((r) => [
            r.id,
            r.label,
            <Fields key={r.id} save={assign} button="Xác nhận" hidden={{ item: r.id, kind }}>
              <Select label="Chi nhánh" name="branch" options={options} />
            </Fields>,
          ])}
        />
      </Panel>
    </PortalRecordPage>
  );
}
