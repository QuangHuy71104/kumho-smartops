import { z } from "zod";
import { notFound } from "next/navigation";
import { branches, demand, money, runOperation, text } from "../../../lib/server/db/ops";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import { requireStaffPage } from "../../../lib/supabase/server";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { Fields, Panel, Result, Select, type Query } from "../../quan-tri/Operations";
import { vehicleTypes } from "../_lib/fleet";

const input = z.object({
  id: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{2}[A-Z]\d?-\d{3}\.\d{2}$/),
  name: text(120),
  branch: text(24),
  kind: z.enum(vehicleTypes),
  capacity: text(60),
  km: money.pipe(z.number().max(9999999)),
  due: money.pipe(z.number().max(9999999)),
  status: z.enum(["Sẵn sàng", "Bảo dưỡng", "Ngừng khai thác"]),
});
export default async function VehicleEditor({ searchParams }: { searchParams: Promise<Query & { xe?: string }> }) {
  const viewer = await requireStaffPage("vehicle:manage");
  const query = await searchParams;
  const key = query.xe;
  const item = key
    ? (await getWorkspacePool().query("SELECT * FROM public.vehicles WHERE id=$1 AND retired_at IS NULL", [key]))
        .rows[0]
    : null;
  if (key && !item) notFound();
  async function save(form: FormData) {
    "use server";
    await runOperation(
      "vehicle:manage",
      "/doi-xe/cap-nhat" + (key ? "?xe=" + encodeURIComponent(key) : ""),
      input,
      form,
      async (db, d, actor) => {
        if (actor.role !== "manager") {
          demand(
            (
              await db.query(
                "SELECT 1 FROM public.staff_members WHERE user_id=$1 AND enabled AND branch_id=$2 FOR SHARE",
                [actor.id, d.branch],
              )
            ).rowCount,
            "Chưa có quyền cập nhật xe tại chi nhánh này.",
          );
        }
        const params = [d.id, d.name, d.branch, d.kind, d.capacity, d.km, d.due, d.status];
        if (key) {
          demand(
            (d.id === key && d.status !== "Ngừng khai thác") || (d.id === key && form.get("confirm") === "on"),
            "Xác nhận ngừng khai thác trước khi lưu.",
          );
          demand(
            (
              await db.query(
                "SELECT id FROM public.vehicles WHERE id=$1 AND ($2 OR branch_id IS NULL OR branch_id=$3) FOR UPDATE",
                [key, actor.role === "manager", d.branch],
              )
            ).rowCount,
            "Xe thuộc chi nhánh khác.",
          );
          const updated = await db.query(
            `UPDATE public.vehicles v SET name=$2, branch_id=$3, depot=b.name,vehicle_type=$4,capacity_label=$5,
          odometer_km=$6,service_remaining_km=$7,operational_status=CASE WHEN $8='Ngừng khai thác' THEN 'Bảo dưỡng' ELSE $8 END,
          retired_at=CASE WHEN $8='Ngừng khai thác' THEN now() END, updated_at=now() FROM public.branches b
          WHERE v.id=$1 AND b.id=$3 AND b.status='active' AND v.odometer_km<=$6 AND v.retired_at IS NULL AND NOT EXISTS
          (SELECT 1 FROM public.ticket_trips WHERE crew_vehicle_id=$1 AND status IN ('scheduled','boarding','departed')
          AND (service_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date OR status='departed'))`,
            params,
          );
          demand(updated.rowCount, "Kiểm tra công tơ mét và các chuyến đã phân công cho xe.");
        } else {
          demand(d.status !== "Ngừng khai thác");
          const added = await db.query(
            `INSERT INTO public.vehicles(id,name,branch_id,vehicle_type,capacity_label,odometer_km,service_remaining_km,operational_status,
         organization_id,depot,current_driver_name,current_assignment,next_milestone,readiness_percent,last_inspection)
         SELECT $1,$2,b.id,$4,$5,$6,$7,$8,b.organization_id,b.name,'Chưa phân công','Chưa phân công','Chưa cập nhật',0,'Chưa cập nhật'
         FROM public.branches b WHERE b.id=$3 AND b.status='active'`,
            params,
          );
          demand(added.rowCount);
        }
      },
    );
  }
  return (
    <PortalRecordPage activePath="/doi-xe" title={key ? "Cập nhật xe" : "Thêm phương tiện"}>
      <Result query={query} />
      <Panel title="Hồ sơ xe">
        <Fields save={save} button="Lưu phương tiện">
          <label>
            Biển số
            <input required name="id" readOnly={!!key} placeholder="51B-123.45" defaultValue={key} />
          </label>
          <label>
            Tên xe
            <input required name="name" maxLength={120} defaultValue={item?.name} />
          </label>
          <Select label="Chi nhánh" name="branch" options={await branches(viewer)} value={item?.branch_id} />
          <Select label="Dòng xe" name="kind" options={vehicleTypes} value={item?.vehicle_type} />
          <label>
            Sức chứa
            <input name="capacity" required placeholder="34 giường" defaultValue={item?.capacity_label} />
          </label>
          <label>
            Công tơ mét (km)
            <input type="number" name="km" required min={0} defaultValue={item?.odometer_km} />
          </label>
          <label>
            Km còn lại đến bảo dưỡng
            <input type="number" name="due" required min={0} defaultValue={item?.service_remaining_km} />
          </label>
          <Select
            label="Trạng thái"
            name="status"
            options={["Sẵn sàng", "Bảo dưỡng", ...(key ? ["Ngừng khai thác"] : [])]}
            value={item?.operational_status}
          />
          {key && (
            <label>
              <span>
                <input type="checkbox" name="confirm" style={{ width: 20, verticalAlign: "middle" }} /> Xác nhận
                nếu ngừng khai thác
              </span>
            </label>
          )}
        </Fields>
      </Panel>
    </PortalRecordPage>
  );
}
