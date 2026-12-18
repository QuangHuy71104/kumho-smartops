import { z } from "zod";
import { requireStaffPage } from "../../../lib/supabase/server";
import { branches, demand, runOperation, text } from "../../../lib/server/db/ops";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import { customerPhoneInput } from "../../../lib/server/http/passenger-booking-input";
import PortalRecordPage from "../../_components/PortalRecordPage";
import PortalPageLink from "../../_components/PortalPageLink";
import { Fields, Grid, Panel, Result, Select, type Query } from "../Operations";
import { roleLabels, storedAppRole } from "../../../lib/staff-access";
const path = "/quan-tri/nhan-su";
async function branch(form: FormData) {
  "use server";
  await runOperation(
    "staff:manage",
    path,
    z.object({
      code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9-]{3,24}$/),
      name: text(),
      city: text(100),
      address: text(300),
      phone: customerPhoneInput,
    }),
    form,
    async (db, d) => {
      demand(
        (
          await db.query(
            `INSERT INTO public.branches(id,organization_id,code,name,branch_type,city,address,contact_phone)
      VALUES($1,'KSO-TRANSPORT',$1,$2,'office',$3,$4,$5)
      ON CONFLICT(id) DO UPDATE SET name=$2,city=$3,address=$4,contact_phone=$5,updated_at=now()
      WHERE branches.organization_id='KSO-TRANSPORT'`,
            [d.code, d.name, d.city, d.address, d.phone],
          )
        ).rowCount,
      );
    },
  );
}
async function member(form: FormData) {
  "use server";
  await runOperation(
    "staff:manage",
    path,
    z.object({
      person: z.uuid(),
      branch: text(24),
      job: text(80),
      phone: customerPhoneInput,
      driver: z.string().max(24),
      hired: z.iso.date(),
      state: z.enum(["Hoạt động", "Tạm khóa"]),
    }),
    form,
    async (db, d, actor) => {
      demand(d.person !== actor.id);
      if(d.driver){
        const linked=await db.query("UPDATE public.drivers SET branch_id=$1 WHERE id=$2 AND (branch_id IS NULL OR branch_id=$1)",[d.branch,d.driver]);
        demand(linked.rowCount,"Hồ sơ tài xế đã thuộc chi nhánh khác.");
      }
      demand(
        (
          await db.query(
            `INSERT INTO public.staff_members(user_id,branch_id,job,phone,driver_id,hired,enabled)
      SELECT auth_user_id,$2,$3,$4,nullif($5,''),$6,$7 FROM public.app_user_profiles
      WHERE auth_user_id=$1 AND role<>'manager' AND identity_provider='email'
        AND (role='driver' OR $5='') AND (role<>'driver' OR $5<>'')
      ON CONFLICT(user_id) DO UPDATE SET branch_id=$2,job=$3,phone=$4,driver_id=nullif($5,''),hired=$6,enabled=$7`,
            [d.person, d.branch, d.job, d.phone, d.driver, d.hired, d.state === "Hoạt động"],
          )
        ).rowCount,
        "Chỉ liên kết hồ sơ tài xế với tài khoản có vai trò Tài xế.",
      );
    },
  );
}
export default async function StaffPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireStaffPage("staff:manage");
  const db = getWorkspacePool();
  const [locations, staff, all, drivers] = await Promise.all([
    branches(),
    db.query(`SELECT p.auth_user_id AS id,p.display_name,p.email,p.role,m.*,b.name AS office
    FROM public.app_user_profiles p LEFT JOIN public.staff_members m ON m.user_id=p.auth_user_id LEFT JOIN public.branches b ON b.id=m.branch_id
    WHERE p.identity_provider='email' AND p.role<>'manager' ORDER BY lower(p.display_name)`),
    db.query("SELECT * FROM public.branches WHERE organization_id='KSO-TRANSPORT' ORDER BY name"),
    db.query<{ id: string; name: string }>(
      "SELECT id,full_name||' · '||id AS name FROM public.drivers ORDER BY full_name",
    ),
  ]);
  return (
    <PortalRecordPage
      activePath="/quan-tri"
      title="Chi nhánh và nhân viên"
      actions={<><PortalPageLink href="/quan-tri/nhan-su/phan-bo">Hồ sơ chưa phân bổ</PortalPageLink><PortalPageLink href="/quan-tri/phan-quyen">Phân quyền nhân viên</PortalPageLink></>}
    >
      <Result query={await searchParams} />
      <Panel title="Hồ sơ nhân viên">
        <p>
          Tạo tài khoản email và cấp vai trò trước khi liên kết tài xế. Tạm khóa sẽ chặn truy cập nội bộ từ yêu cầu
          tiếp theo.
        </p>
        {!staff.rowCount && <p>Chưa có nhân viên ngoài quản lý tổng.</p>}
        {staff.rows.map((x) => (
          <details key={x.id}>
            <summary>
              {x.display_name} · {x.email} · {roleLabels[storedAppRole(x.role)]} · {x.office ?? "Chưa có hồ sơ"}{" "}
              {x.enabled === false ? "· Đã khóa" : ""}
            </summary>
            <Fields save={member} hidden={{ person: x.id }} button="Lưu hồ sơ">
              <Select name="branch" label="Chi nhánh" options={locations} value={x.branch_id} />
              <label>
                Chức vụ
                <input required name="job" defaultValue={x.job} />
              </label>
              <label>
                Điện thoại
                <input required type="tel" name="phone" defaultValue={x.phone} />
              </label>
              <label>
                Ngày vào làm
                <input required type="date" name="hired" defaultValue={x.hired?.toLocaleDateString("sv-SE")} />
              </label>
              {x.role === "driver" ? (
                <Select name="driver" label="Tài xế liên kết" options={drivers.rows} value={x.driver_id} />
              ) : (
                <input type="hidden" value="" name="driver" />
              )}
              <Select
                name="state"
                label="Tài khoản"
                options={["Hoạt động", "Tạm khóa"]}
                value={x.enabled === false ? "Tạm khóa" : "Hoạt động"}
              />
            </Fields>
          </details>
        ))}
      </Panel>
      <Panel title="Điểm hoạt động">
        <Grid
          names={["Mã", "Tên", "Địa chỉ", "Điện thoại"]}
          rows={all.rows.map((b) => [b.id, b.name, b.address ?? b.city, b.contact_phone ?? "—"])}
        />
        <details>
          <summary>Thêm hoặc cập nhật theo mã chi nhánh</summary>
          <Fields save={branch} button="Lưu chi nhánh">
            <label>
              Mã chi nhánh
              <input name="code" pattern="[A-Za-z0-9\-]{3,24}" required />
            </label>
            <label>
              Tên
              <input required name="name" />
            </label>
            <label>
              Tỉnh, thành phố
              <input required name="city" />
            </label>
            <label>
              Địa chỉ
              <input required name="address" />
            </label>
            <label>
              Điện thoại
              <input required name="phone" type="tel" />
            </label>
          </Fields>
        </details>
      </Panel>
    </PortalRecordPage>
  );
}
