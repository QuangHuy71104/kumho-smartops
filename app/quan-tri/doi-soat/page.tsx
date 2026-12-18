import { z } from "zod";
import { requireStaffPage } from "../../../lib/supabase/server";
import { demand, money, runOperation, text } from "../../../lib/server/db/ops";
import { getStaffPool } from "../../../lib/server/db/staff-pool";
import PortalRecordPage from "../../_components/PortalRecordPage";
import PortalPageLink from "../../_components/PortalPageLink";
import { Fields, Grid, Panel, Result, Select, type Query } from "../Operations";
import { formatCurrency as vnd } from "../../tai-chinh/_lib/finance";

const categories = [
  "Nhiên liệu",
  "Cầu đường",
  "Bến bãi",
  "Phụ cấp tài xế",
  "Trung chuyển",
  "Sửa chữa",
  "Khấu hao",
  "Khác",
] as const;
const path = "/quan-tri/doi-soat";
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cost"),
    trip: text(24),
    category: z.enum(categories),
    amount: money.pipe(z.number().positive()),
    receipt: text(80),
  }),
  z.object({ action: z.literal("settle"), trip: text(24), confirmed: z.literal("on") }),
]);
async function save(form: FormData) {
  "use server";
  await runOperation(
    "invoice:record-payment",
    path + "?chuyen=" + encodeURIComponent(String(form.get("trip"))),
    input,
    form,
    async (db, d) => {
      demand(
        (
          await db.query(
            "SELECT 1 FROM public.ticket_trips WHERE id=$1 AND published_at IS NOT NULL AND settled_at IS NULL FOR UPDATE",
            [d.trip],
          )
        ).rowCount,
      );
      if (d.action === "cost")
        await db.query("INSERT INTO public.trip_costs(trip_id,category,amount,receipt) VALUES($1,$2,$3,$4)", [
          d.trip,
          d.category,
          d.amount,
          d.receipt,
        ]);
      else
        demand(
          (
            await db.query(
              `UPDATE public.ticket_trips SET settled_at=now() WHERE id=$1 AND status IN ('completed','cancelled')
      AND NOT EXISTS(SELECT 1 FROM public.ticket_bookings WHERE trip_id=$1 AND (refund_status='pending' OR
        (status='Đã giữ chỗ' AND payment_status<>'Đã thanh toán')))
      AND NOT EXISTS (SELECT 1 FROM public.trip_incidents WHERE trip_id=$1 AND closed_at IS NULL)
      AND NOT EXISTS (SELECT 1 FROM public.parcel_waybills WHERE trip_id=$1 AND stage<>'settled')`,
              [d.trip],
            )
          ).rowCount,
          "Chỉ chốt khi chuyến kết thúc, đã xử lý sự cố, tiền hàng, vé chưa thu và yêu cầu hoàn tiền.",
        );
    },
  );
}
export default async function Settlement({
  searchParams,
}: {
  searchParams: Promise<Query & { chuyen?: string }>;
}) {
  await requireStaffPage("report:read");
  const query = await searchParams;
  const db = getStaffPool();
  const { rows } = await db.query(
    `SELECT t.id,t.settled_at,t.service_date::text AS day, to_char(t.departure_time,'HH24:MI') AS dep,r.origin||' → '||r.destination AS route,
      coalesce((SELECT sum(b.total_amount-coalesce(b.refund_amount,0)) FROM public.ticket_bookings b WHERE trip_id=t.id AND payment_status='Đã thanh toán'
        AND NOT EXISTS(SELECT 1 FROM public.passenger_booking_orders o WHERE o.id=b.customer_order_id AND o.automatic_slot IS NOT NULL)),0) AS net,
      coalesce((SELECT sum(charge) FROM public.parcel_waybills WHERE trip_id=t.id AND stage='settled'),0) AS freight,
      coalesce((SELECT sum(amount) FROM public.trip_costs WHERE trip_id=t.id),0) AS costs
    FROM public.ticket_trips t JOIN public.ticket_routes r ON r.id=t.route_id WHERE t.published_at IS NOT NULL AND
      ($1::text IS NULL OR t.id=$1) ORDER BY t.service_date DESC,t.departure_time LIMIT 150`,
    [query.chuyen ?? null],
  );
  const t = query.chuyen ? rows[0] : null;
  const costs = t
    ? (await db.query("SELECT * FROM public.trip_costs WHERE trip_id=$1 ORDER BY id DESC", [t.id])).rows
    : [];
  const pending = (
    await db.query(
      `SELECT id,total_amount,payment_method FROM public.ticket_bookings WHERE refund_status='pending' ORDER BY updated_at LIMIT 50`,
    )
  ).rows;
  return (
    <PortalRecordPage
      activePath="/tai-chinh"
      title="Đối soát chuyến"
      backHref={t ? path : "/tai-chinh"}
      subtitle="Thu vé gồm phí trung chuyển, đã trừ tiền thực hoàn. Cước hàng loại trừ tiền thu hộ."
    >
      <Result query={query} />
      {t&&<Panel title="Xuất số liệu chuyến">{["chi-phi","doi-soat"].map(loai=><p key={loai}>{loai==="chi-phi"?"Chi phí":"Đối soát"} · {["xlsx","pdf"].map(ext=><a key={ext} style={{padding:".55rem"}} href={"/api/manager/export?loai="+loai+"&chuyen="+encodeURIComponent(t.id)+"&tep="+ext}>{ext==="pdf"?"PDF":"Excel"}</a>)}</p>)}</Panel>}
      <Panel title="Hiệu quả theo chuyến">
        <Grid
          names={["Chuyến", "Thu vé", "Cước hàng", "Chi phí", "Còn lại", "Trạng thái"]}
          rows={rows.map((x) => [
            <div key={x.id}>
              {x.route}
              <small>
                {x.dep} · {x.day}
              </small>
            </div>,
            vnd(+x.net),
            vnd(+x.freight),
            vnd(+x.costs),
            vnd(+x.net + +x.freight - x.costs),
            <PortalPageLink key={x.id} href={path + "?chuyen=" + x.id}>
              {x.settled_at ? "Đã chốt" : "Đối soát"}
            </PortalPageLink>,
          ])}
        />
      </Panel>
      {t && (
        <Panel title="Chứng từ chi phí">
          <Grid
            names={["Khoản chi", "Chứng từ", "Số tiền"]}
            rows={costs.map((x) => [x.category, x.receipt, vnd(+x.amount)])}
          />
          {!t.settled_at && (
            <>
              <Fields save={save} hidden={{ trip: t.id, action: "cost" }} button="Ghi chi phí">
                <Select name="category" label="Khoản chi" options={categories} />
                <label>
                  Mã chứng từ
                  <input required name="receipt" />
                </label>
                <label>
                  Số tiền (đ)
                  <input type="number" name="amount" min="1" required />
                </label>
              </Fields>
              <Fields save={save} hidden={{ trip: t.id, action: "settle" }} button="Khóa sổ chuyến">
                <label>
                  <span>
                    <input name="confirmed" type="checkbox" style={{ width: 18 }} required /> Đã kiểm tra thu, chi
                    và hoàn tiền
                  </span>
                </label>
              </Fields>
            </>
          )}
        </Panel>
      )}
      <Panel title="Vé đang chờ hoàn">
        <Grid
          names={["Mã vé", "Phương thức", "Giá trị vé", ""]}
          rows={pending.map((x) => [
            x.id,
            x.payment_method,
            vnd(+x.total_amount),
            <PortalPageLink key={x.id} href={"/ve-xe/danh-sach/" + x.id}>
              Xử lý
            </PortalPageLink>,
          ])}
        />
      </Panel>
    </PortalRecordPage>
  );
}
