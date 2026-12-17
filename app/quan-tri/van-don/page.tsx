import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import Image from "next/image";
import { z } from "zod";
import { requireStaffPage } from "../../../lib/supabase/server";
import { demand, money, runOperation, text } from "../../../lib/server/db/ops";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import { customerPhoneInput, customerNameInput } from "../../../lib/server/http/passenger-booking-input";
import { parcelStages } from "../../../lib/transport-rules";
import PortalRecordPage from "../../_components/PortalRecordPage";
import PortalPageLink from "../../_components/PortalPageLink";
import { Fields, Grid, Panel, Result, Select, type Query } from "../Operations";
import { formatCurrency as vnd } from "../../tai-chinh/_lib/finance";
const path = "/quan-tri/van-don";
async function create(form: FormData) {
  "use server";
  const code = "VD-" + randomBytes(8).toString("hex").toUpperCase();
  await runOperation(
    "cargo-order:create",
    path + "?ma=" + code,
    z.object({
      trip: text(24),
      sender: customerNameInput,
      phone: customerPhoneInput,
      recipient: customerNameInput,
      mobile: customerPhoneInput,
      contents: text(250),
      weight: z.coerce.number().min(0.01).max(10000),
      charge: money,
      cod: money,
    }),
    form,
    async (db, d) => {
      demand(
        (
          await db.query(
            `INSERT INTO public.parcel_waybills(code,trip_id,sender,sender_phone,recipient,recipient_phone,contents,weight,charge,cod,stage)
      SELECT $1,id,$3,$4,$5,$6,$7,$8,$9,$10,'received' FROM public.ticket_trips
      WHERE id=$2 AND status IN ('scheduled','boarding') AND crew_shift_id IS NOT NULL AND published_at IS NOT NULL AND sales_suspended_at IS NULL
        AND (service_date+departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'>now() FOR SHARE`,
            [code, d.trip, d.sender, d.phone, d.recipient, d.mobile, d.contents, d.weight, d.charge, d.cod],
          )
        ).rowCount,
      );
    },
  );
}
async function move(form: FormData) {
  "use server";
  await runOperation(
    "cargo-order:transition",
    path + "?ma=" + encodeURIComponent(String(form.get("code"))),
    z.object({ code: text(24), source: text(24), target: text(24), confirmed: z.literal("on") }),
    form,
    async (db, d) => {
      demand(d.source !== d.target);
      const trips = await db.query(
        `SELECT id FROM public.ticket_trips WHERE id IN ($1,$2) AND status IN ('scheduled','boarding')
      AND (id=$1 OR (published_at IS NOT NULL AND crew_shift_id IS NOT NULL AND sales_suspended_at IS NULL
      AND (service_date+departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'>now())) ORDER BY id FOR SHARE`,
        [d.source, d.target],
      );
      demand(trips.rowCount === 2);
      demand(
        (
          await db.query(
            "UPDATE public.parcel_waybills SET trip_id=$1,stage='received' WHERE trip_id=$2 AND code=$3 AND stage IN ('received','loaded')",
            [d.target, d.source, d.code],
          )
        ).rowCount,
      );
    },
  );
}
async function advance(form: FormData) {
  "use server";
  await runOperation(
    "cargo-order:transition",
    path + "?ma=" + encodeURIComponent(String(form.get("code"))),
    z.object({ code: text(24), stage: z.enum(["received", "loaded", "delivered"]), confirmed: z.literal("on") }),
    form,
    async (db, d) => {
      demand(
        (
          await db.query(
            `UPDATE public.parcel_waybills b SET stage=CASE b.stage WHEN 'received' THEN 'loaded' WHEN 'loaded' THEN 'delivered' ELSE 'settled' END,
        delivered_at=CASE WHEN b.stage='loaded' THEN now() ELSE b.delivered_at END FROM public.ticket_trips t
        WHERE b.trip_id=t.id AND b.code=$1 AND b.stage=$2 AND t.status<>'cancelled'
        AND (b.stage<>'received' OR t.status IN ('boarding','scheduled')) AND (b.stage<>'loaded' OR t.status IN ('departed','completed'))`,
            [d.code, d.stage],
          )
        ).rowCount,
        "Vui lòng kiểm tra trạng thái chuyến và kiện hàng.",
      );
    },
  );
}
export default async function Parcels({ searchParams }: { searchParams: Promise<Query & { ma?: string }> }) {
  await requireStaffPage("cargo-order:read");
  const query = await searchParams;
  const db = getWorkspacePool();
  const { rows } = await db.query(
    "SELECT * FROM public.parcel_waybills WHERE ($1::text IS NULL OR code=$1) ORDER BY created_at DESC LIMIT 100",
    [query.ma || null],
  );
  const item = query.ma ? rows[0] : null;
  const trips = await db.query<{
    id: string;
    name: string;
  }>(`SELECT t.id,r.origin||' → '||r.destination||' · '||service_date||' '||departure_time AS name FROM public.ticket_trips t
    JOIN public.ticket_routes r ON t.route_id=r.id WHERE crew_shift_id IS NOT NULL AND crew_shift_id IS NOT NULL AND published_at IS NOT NULL AND sales_suspended_at IS NULL AND t.status IN ('scheduled','boarding')
    AND (service_date+departure_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'>now() ORDER BY service_date,departure_time`);
  return (
    <PortalRecordPage activePath="/don-hang" title="Gửi hàng và thu hộ" backHref={query.ma ? path : "/don-hang"}>
      <Result query={query} />
      {item ? (
        <Panel title={item.code}>
          <Image unoptimized width={160} height={160} alt="Mã vận đơn" src={await QRCode.toDataURL(item.code)} />
          <p>
            {item.sender} · {item.sender_phone} → {item.recipient} · {item.recipient_phone}
          </p>
          <p>
            {item.contents} · {item.weight} kg · {item.trip_id}
          </p>
          <p>
            Cước {vnd(+item.charge)} · Thu hộ {vnd(+item.cod)} · {parcelStages[item.stage]}
          </p>
          {["received", "loaded"].includes(item.stage) && (
            <details>
              <summary>Chuyển hàng trước giờ khởi hành</summary>
              <Fields
                save={move}
                button="Chuyển sang chuyến mới"
                hidden={{ source: item.trip_id, code: item.code }}
              >
                <Select
                  label="Chuyến thay thế"
                  name="target"
                  options={trips.rows.filter((t) => t.id !== item.trip_id)}
                />
                <label>
                  <span>
                    <input type="checkbox" required name="confirmed" style={{ width: 18 }} /> Đã nhận lại kiện và
                    xác nhận điểm giao với khách
                  </span>
                </label>
              </Fields>
            </details>
          )}
          {item.stage !== "settled" && (
            <Fields save={advance} button="Cập nhật" hidden={{ stage: item.stage, code: item.code }}>
              <label>
                <span>
                  <input type="checkbox" required name="confirmed" style={{ width: 18 }} />{" "}
                  {item.stage === "received"
                    ? "Đã đưa lên xe"
                    : item.stage === "loaded"
                      ? "Đã giao đúng người nhận và thu hộ"
                      : "Đã đối soát cước và bàn giao COD"}
                </span>
              </label>
            </Fields>
          )}
        </Panel>
      ) : (
        <>
          <Panel title="Tạo vận đơn">
            <Fields save={create} button="Nhận kiện hàng">
              <Select name="trip" label="Chuyến" options={trips.rows} />
              {Object.entries({
                sender: "Họ tên người gửi",
                phone: "Số điện thoại gửi",
                recipient: "Họ tên người nhận",
                mobile: "Số điện thoại nhận",
                contents: "Mô tả hàng hóa",
              }).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input name={key} required />
                </label>
              ))}
              <label>
                Khối lượng (kg)
                <input name="weight" type="number" min=".01" step=".01" required />
              </label>
              <label>
                Cước (đ)
                <input name="charge" type="number" min="0" required />
              </label>
              <label>
                Thu hộ (đ)
                <input name="cod" type="number" min="0" defaultValue="0" required />
              </label>
            </Fields>
          </Panel>
          <Panel title="Vận đơn">
            <form>
              <input name="ma" placeholder="Mã vận đơn" /> <button>Tìm</button>
            </form>
            <Grid
              names={["Mã", "Người nhận", "Trạng thái", ""]}
              rows={rows.map((x) => [
                x.code,
                x.recipient,
                parcelStages[x.stage],
                <PortalPageLink key={x.code} href={path + "?ma=" + x.code}>
                  Chi tiết
                </PortalPageLink>,
              ])}
            />
          </Panel>
        </>
      )}
    </PortalRecordPage>
  );
}
