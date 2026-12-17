import { z } from "zod";
import { requireStaffPage } from "../../../lib/supabase/server";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import { demand, runOperation } from "../../../lib/server/db/ops";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { Fields, Grid, Panel, Result, type Query } from "../Operations";
const path = "/quan-tri/uu-dai";
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,20}$/);
const positive = z.coerce.number().int().min(1).max(100000000);
async function create(form: FormData) {
  "use server";
  await runOperation(
    "staff:manage",
    path,
    z.object({
      code,
      starts: z.iso.date(),
      ends: z.iso.date(),
      percent: positive.max(50),
      cap: positive,
      quota: positive,
      points: z.coerce.number().int().min(0).max(1000000),
    }),
    form,
    async (db, d) => {
      demand(d.starts <= d.ends, "Ngày kết thúc phải từ ngày bắt đầu trở đi.");
      await db.query(
        "INSERT INTO public.fare_offers(code,starts,ends,percent,max_saving,min_spend,quota) VALUES($1,$2,$3,$4,$5,$6,$7)",
        [d.code, d.starts, d.ends, d.percent, d.cap, d.points * 10000, d.quota],
      );
    },
  );
}
async function stop(form: FormData) {
  "use server";
  await runOperation("staff:manage", path, z.object({ code }), form, async (db, d) => {
    demand(
      (await db.query("UPDATE public.fare_offers SET enabled=false WHERE code=$1 AND enabled", [d.code])).rowCount,
    );
  });
}
export default async function Offers({ searchParams }: { searchParams: Promise<Query> }) {
  await requireStaffPage("staff:manage");
  const { rows } = await getWorkspacePool()
    .query(`SELECT f.*,to_char(starts,'DD/MM/YYYY') AS first,to_char(ends,'DD/MM/YYYY') AS last,
 (SELECT count(*) FROM public.fare_redemptions WHERE code=f.code) AS used FROM public.fare_offers f ORDER BY ends DESC`);
  return (
    <PortalRecordPage activePath="/quan-tri" title="Ưu đãi thành viên" backHref="/quan-tri">
      <Result query={await searchParams} />
      <Panel title="Chương trình giảm giá">
        <Grid
          names={["Mã", "Thời gian", "Điểm tối thiểu", "Giảm tối đa", "Đã dùng", ""]}
          rows={rows.map((o) => [
            o.code,
            o.first + " – " + o.last,
            Number(o.min_spend) / 10000,
            o.percent + "% · " + o.max_saving.toLocaleString("vi") + " ₫",
            o.used + "/" + o.quota,
            o.enabled ? (
              <Fields key={o.code} save={stop} hidden={{ code: o.code }} button="Ngừng áp dụng" />
            ) : (
              "Đã dừng"
            ),
          ])}
        />
      </Panel>
      <Panel title="Tạo ưu đãi">
        <p>
          Mỗi tài khoản dùng một lần khi đặt vé cho một chuyến trả tại quầy. Hủy vé không khôi phục lượt. Vé áp
          dụng mã không được đổi chuyến.
        </p>
        <Fields save={create} button="Tạo chương trình">
          <label>
            Mã (4–20 chữ hoặc số)
            <input required name="code" pattern="[a-zA-Z0-9]{4,20}" />
          </label>
          <label>
            Từ ngày
            <input type="date" required name="starts" />
          </label>
          <label>
            Đến hết ngày
            <input type="date" required name="ends" />
          </label>
          <label>
            Giảm (%)
            <input type="number" required min="1" max="50" name="percent" />
          </label>
          <label>
            Giảm tối đa (₫)
            <input type="number" required min="1" name="cap" />
          </label>
          <label>
            Lượt dùng
            <input type="number" required min="1" name="quota" />
          </label>
          <label>
            Điểm tối thiểu trong 12 tháng
            <input type="number" required min="0" name="points" defaultValue="0" />
          </label>
        </Fields>
      </Panel>
    </PortalRecordPage>
  );
}
