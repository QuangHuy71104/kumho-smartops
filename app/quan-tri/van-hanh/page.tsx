import { isTravelDate } from "../../dat-ve/_lib/booking-search";
import { notFound } from "next/navigation";
import { requireStaffPage } from "../../../lib/supabase/server";
import { branches, localTime, runOperation } from "../../../lib/server/db/ops";
import { getStaffPool } from "../../../lib/server/db/staff-pool";
import {
  assignment,
  assignTrip,
  scopeSql,
  transitionTrip,
  tripCommand,
} from "../../../lib/server/db/operate-trip";
import { phoneLink } from "../../../lib/passenger-contact";
import { bookingPath } from "../../../lib/booking-demo-path";
import { operatingDate } from "../../_lib/operating-time";
import PortalPageLink from "../../_components/PortalPageLink";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { Fields, Grid, Panel, Result, Select, type Query } from "../Operations";
import Position from "./Position";
import { practiceSelected } from "../../../lib/server/db/practice";
import PracticeRosterEntry from "../../_components/PracticeRosterEntry";
import formStyles from "../../ve-xe/lich-chay/timetable.module.css";

const path = "/quan-tri/van-hanh";
const status: Record<string, string> = {
  scheduled: "Chờ khởi hành",
  boarding: "Đang đón khách",
  departed: "Đang chạy",
  completed: "Đã đến nơi",
  cancelled: "Đã hủy",
};
const link = (id: string) => path + "?chuyen=" + encodeURIComponent(id);
async function assign(form: FormData) {
  "use server";
  const day = form.get("day");
  await runOperation(
    "timetable:manage",
    isTravelDate(day) ? path + "?ngay=" + day : path,
    assignment,
    form,
    assignTrip,
  );
}
async function change(form: FormData) {
  "use server";
  await runOperation("trip:operate", link(String(form.get("trip"))), tripCommand, form, transitionTrip);
}
export default async function Operations({
  searchParams,
}: {
  searchParams: Promise<Query & { chuyen?: string; lich?: string; ngay?: string }>;
}) {
  const actor = await requireStaffPage("trip:operate");
  const query = await searchParams;
  const driver = actor.role === "driver";
  const practice = actor.role === "manager" && await practiceSelected();
  const db = getStaffPool();
  const day = isTravelDate(query.ngay) ? query.ngay : operatingDate();
  const { rows: trips } = await db.query(
    `SELECT t.*,t.service_date::text AS day, to_char(t.departure_time,'HH24:MI') AS dep,
    r.origin||' → '||r.destination AS route,case when s.attendance in ('absent','leave') then 'Chờ bố trí tài xế' else d.full_name end as full_name,
    s.starts_at,s.ends_at,s.driver_id,s.attendance,
    (SELECT count(*) FROM public.trip_reserved_seats WHERE trip_id=t.id) AS seats
    FROM public.ticket_trips t JOIN public.ticket_routes r ON t.route_id=r.id LEFT JOIN public.driver_shifts s ON t.crew_shift_id=s.id
    LEFT JOIN public.drivers d ON d.id=s.driver_id LEFT JOIN public.staff_members m ON m.user_id=$1
    WHERE ${scopeSql} AND t.published_at IS NOT NULL AND
    (CASE WHEN $3::text IS NOT NULL THEN t.id=$3 ELSE t.service_date=$4::date OR t.status IN ('departed','boarding') END)
    ORDER BY t.service_date,t.departure_time`,
    [actor.id, actor.role, query.chuyen ?? null, day],
  );
  const planned = driver
    ? []
    : (
        await db.query(
          `SELECT c.id,c.service_date::text AS day,to_char(c.departure,'HH24:MI') AS dep,
      to_char(c.departure+interval '8 hours','HH24:MI') AS arrival,r.origin||' → '||r.destination AS route
    FROM public.service_calendar c JOIN public.ticket_routes r ON c.route_id=r.id
    WHERE c.trip_id IS NULL AND (c.service_date+c.departure) AT TIME ZONE 'Asia/Ho_Chi_Minh' > now()+interval '30 minutes'
      AND CASE WHEN $1::text IS NULL THEN c.service_date=$2::date ELSE c.id::text=$1 END ORDER BY c.departure`,
          [query.lich ?? null, day],
        )
      ).rows;
  const t = query.chuyen ? trips[0] : null;
  const plan = query.lich ? planned[0] : null;
  if ((query.lich && !plan) || (query.chuyen && !t) || (t && plan)) notFound();
  const date = t?.day ?? plan?.day ?? day;
  const active = t && !["completed", "cancelled"].includes(t.status);
  const canChangeDriver = practice && t?.status === "scheduled" && t.starts_at > new Date();
  const relief = canChangeDriver ? (await db.query<{ id: string; name: string }>(
    "select * from ksops_practice.relief_drivers($1)", [t.id])).rows : [];
  const vehicles =
    driver || (!plan && !active)
      ? []
      : (
          await db.query<{
            id: string;
            name: string;
          }>(`SELECT id,id||' · '||name||' · '||capacity_label AS name FROM public.vehicles
    WHERE retired_at IS NULL AND operational_status='Sẵn sàng' AND vehicle_type<>'Xe hàng' ORDER BY id`)
        ).rows;
  const shifts =
    driver || (!plan && !active)
      ? []
      : (
          await db.query<{ id: string; name: string }>(
            `SELECT s.id,d.full_name||' · '||to_char(s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM HH24:MI')||' – '||
    to_char(s.ends_at AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM HH24:MI') AS name FROM public.driver_shifts s JOIN public.drivers d ON d.id=s.driver_id
    WHERE (s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date<=$1 AND (s.ends_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date>=$1
      AND s.attendance NOT IN ('absent','leave') ORDER BY d.full_name,s.starts_at`,
            [date],
          )
        ).rows;
  const tickets =
    !t || (!active && driver)
      ? []
      : (
          await db.query(
            `SELECT b.id,b.customer_name,b.customer_phone,b.transfer_address,b.shuttle_status,b.pickup_at,b.shuttle_vehicle,b.shuttle_driver,
    b.payment_status,b.customer_order_id,
    json_agg(json_build_object('seat',s.seat_code,'boarded',s.checked_in_at IS NOT NULL,'absent',s.absent_at IS NOT NULL) ORDER BY s.seat_code) AS manifest,
    string_agg(s.seat_code||CASE WHEN s.absent_at IS NOT NULL THEN ' (vắng)' WHEN s.checked_in_at IS NULL THEN '' ELSE ' ✓' END,', ' ORDER BY s.seat_code) AS seats
    FROM public.ticket_bookings b JOIN public.booking_seats s ON s.booking_id=b.id WHERE b.trip_id=$1 AND b.status='Đã giữ chỗ'
    GROUP BY b.id ORDER BY b.transfer_address,b.customer_name`,
            [t.id],
          )
        ).rows;
  const manifest = tickets.flatMap((b) =>
    (b.manifest as { seat: string; boarded: boolean; absent: boolean }[]).map((s) => ({ ...s, b })),
  );
  const pending = manifest.filter((s) => !s.absent && !s.boarded);
  const absent = manifest.filter((s) => s.absent);
  const parcels =
    t?.status === "boarding"
      ? (await db.query("SELECT code,stage FROM public.parcel_waybills WHERE trip_id=$1 ORDER BY code", [t.id]))
          .rows
      : [];
  const unloaded = parcels.filter((w) => w.stage === "received");
  const incidents = t
    ? (await db.query("SELECT * FROM public.trip_incidents WHERE trip_id=$1 ORDER BY id DESC", [t.id])).rows
    : [];
  const drivers =
    !driver && tickets.some((x) => x.transfer_address)
      ? (
          await db.query<{ id: string; name: string }>(
            "SELECT id,full_name AS name FROM public.drivers WHERE availability='Sẵn sàng' ORDER BY full_name",
          )
        ).rows
      : [];
  return (
    <PortalRecordPage
      activePath="/quan-tri"
      backHref={t || plan ? path + "?ngay=" + date : "/quan-tri"}
      title={driver ? "Chuyến của tôi" : "Vận hành chuyến xe"}
      actions={!driver && <PortalPageLink href="/ve-xe/lich-chay">Lịch chạy</PortalPageLink>}
    >
      <Result query={query} />
      {actor.role === "manager" && !practice && !t && !plan && !trips.length && <PracticeRosterEntry />}
      {!t && !plan && (
        <>
          <Panel title={driver ? "Chuyến được giao" : "Lịch điều hành"}>
            <form>
              <label>
                Ngày khởi hành <input type="date" name="ngay" defaultValue={day} required />
              </label>{" "}
              <button>Xem lịch</button>
            </form>
            <p>{practice ? "Ca lái và xe được xếp tự động mỗi ngày. Chọn Xem chuyến để đổi tài xế trước giờ nhận ca." : "Gồm các chuyến đang đón khách hoặc đang chạy từ ngày trước."}</p>
            <Grid
              names={["Giờ đi", "Tuyến", "Xe và tài xế", "Trạng thái", ""]}
              rows={trips.map((x) => [
                x.day + " · " + x.dep,
                x.route,
                x.crew_vehicle_id ? x.crew_vehicle_id + " · " + x.full_name : "Chưa phân công",
                x.settled_at
                  ? "Đã đối soát"
                  : x.status === "scheduled" && !x.crew_shift_id
                    ? "Chưa mở bán"
                    : status[x.status],
                <PortalPageLink key={x.id} href={link(x.id)}>
                  Xem chuyến
                </PortalPageLink>,
              ])}
            />
          </Panel>
          {!driver && (
            <Panel title="Lịch tham khảo chờ điều hành xác nhận">
              <p>
                Giờ xuất bến do Kumho Samco công bố. Chưa tính vào số ghế bán được cho đến khi xác nhận chuyến thực
                tế.
              </p>
              <Grid
                names={["Giờ đi", "Tuyến", ""]}
                rows={planned.map((x) => [
                  x.dep,
                  x.route,
                  <PortalPageLink key={x.id} href={path + "?lich=" + x.id}>
                    Phân công
                  </PortalPageLink>,
                ])}
              />
            </Panel>
          )}
        </>
      )}
      {(t || plan) && (
        <Panel title={(t ?? plan)?.route}>
          <p>
            {date} · {(t ?? plan)?.dep} {t && " · " + status[t.status]}
          </p>
          {t && (
            <p>
              {t.crew_vehicle_id ?? "Chưa có xe"} · {t.full_name ?? "Chưa có tài xế"} · {t.seats}/{t.seat_capacity}{" "}
              chỗ
              {t.starts_at && (
                <small>
                  Ca làm từ {localTime(t.starts_at)} đến {localTime(t.ends_at)}
                </small>
              )}
            </p>
          )}
          {t?.sales_suspended_at && <p>Đã ngừng bán. Kiểm tra sự cố và lịch trước khi mở bán lại.</p>}
          {!driver && active && t.status !== "departed" && (
            <PortalPageLink href={"/ve-xe/lich-chay?chuyen=" + t.id}>
              Điều chỉnh lịch và trạng thái bán vé
            </PortalPageLink>
          )}
          {active && !t.accepted_at && (
            <Fields
              save={change}
              hidden={{ trip: t.id, action: "accept" }}
              button={driver ? "Nhận chuyến" : "Xác nhận tài xế nhận chuyến"}
            />
          )}
          {active && t.accepted_at && t.status === "scheduled" && (
            <Fields save={change} hidden={{ trip: t.id, action: "boarding" }} button="Bắt đầu đón khách" />
          )}
          {active && t.status === "boarding" && (
            <>
              <p>
                <a href={bookingPath("/ve-xe/quet-ve")}>Quét QR lên xe</a>
              </p>
              <h3>Kiểm tra trước khi xuất bến</h3>
              <p>
                <strong>
                  {manifest.length - pending.length - absent.length}/{manifest.length} khách đã lên
                </strong>{" "}
                · {pending.length} ghế chưa kiểm tra · {absent.length} vắng
              </p>
              <p>
                {parcels.length - unloaded.length}/{parcels.length} vận đơn đã lên xe
              </p>
              {!!unloaded.length && (
                <p role="alert">
                  Chưa đưa lên xe · {unloaded.map((x) => x.code).join(", ")}. Liên hệ quầy để xác nhận hoặc chuyển
                  kiện sang chuyến khác.
                </p>
              )}
              {(pending.length > 0 || absent.length > 0) && (
                <Grid
                  names={["Ghế", "Khách", "Trạng thái", "Xác nhận"]}
                  rows={[...pending, ...absent].map(({ seat, b, absent: away }) => [
                    seat,
                    b.customer_name,
                    away ? "Vắng" : b.payment_status,
                    <form key={seat} action={change}>
                      <input type="hidden" name="action" value="presence" />
                      <input type="hidden" name="trip" value={t.id} />
                      <input type="hidden" name="booking" value={b.id} />
                      <input type="hidden" name="seat" value={seat} />
                      {away ? (
                        <button name="presence" value="reset">
                          Bỏ dấu vắng
                        </button>
                      ) : (
                        <>
                          {!b.customer_order_id && b.payment_status === "Đã thanh toán" && (
                            <button name="presence" value="present">
                              Đã lên xe
                            </button>
                          )}
                          <button name="presence" value="absent">
                            Ghi vắng
                          </button>
                        </>
                      )}
                    </form>,
                  ])}
                />
              )}
              <small>Vé online cần quét QR. Ghi vắng không hủy vé hoặc hoàn tiền.</small>
              {!pending.length && !unloaded.length ? (
                <Fields save={change} hidden={{ trip: t.id, action: "departed" }} button="Xác nhận khởi hành" />
              ) : (
                <p role="status">Hoàn tất kiểm tra ghế và hàng trước khi khởi hành.</p>
              )}
            </>
          )}
          {active && t.status === "departed" && (
            <>
              {driver && <Position trip={t.id} />}
              <Fields save={change} hidden={{ trip: t.id, action: "completed" }} button="Kết thúc chuyến">
                <label>
                  Công tơ mét cuối chuyến
                  <input required type="number" min="0" name="km" />
                </label>
              </Fields>
            </>
          )}
        </Panel>
      )}
      {canChangeDriver && (
        <Panel title="Điều chỉnh tài xế của chuyến">
          <form method="post" action={bookingPath("/api/manager/practice")} className={formStyles.form}>
            <input type="hidden" name="mode" value="change-driver" />
            <input type="hidden" name="trip" value={t.id} />
            <input type="hidden" name="previous" value={t.driver_id} />
            <input type="hidden" name="attendance" value={t.attendance} />
            <Select name="driver" label="Phân công mới" options={[
              ...(relief.length ? [{ id: "auto", name: "Tự chọn tài xế thay ca" }] : []),
              ...relief
            ]} />
            <button type="submit" disabled={!relief.length}>Lưu phân công</button>
            {!relief.length && <p>Chưa có tài xế thay ca đủ điều kiện. Phân công hiện tại được giữ nguyên.</p>}
          </form>
        </Panel>
      )}
      {!practice && !driver && (plan || (active && t.status !== "departed")) && (
        <Panel title={plan ? "Kiểm tra trước khi mở bán" : "Phân công hoặc thay xe cùng sức chứa"}>
          <Fields
            save={assign}
            button={plan ? "Xác nhận và mở bán" : "Lưu phân công"}
            hidden={plan ? { calendar: plan.id, day: date } : { trip: t!.id, day: date }}
          >
            {plan && (
              <>
                <label>
                  Giờ đến dự kiến
                  <input name="arrival" type="time" defaultValue={plan.arrival} required />
                </label>
                <Select
                  name="fare"
                  label="Loại xe và giá vé"
                  options={[
                    { id: "34", name: "34 giường · 360.000 đ" },
                    { id: "22", name: "22 phòng · 420.000 đ" },
                    { id: "24", name: "24 phòng · 450.000 đ" },
                  ]}
                />
              </>
            )}
            {(!vehicles.length || !shifts.length) && (
              <p role="alert">Cần có phương tiện sẵn sàng và ca làm của tài xế trong ngày để phân công.</p>
            )}
            <Select name="branch" label="Chi nhánh" options={await branches(actor)} value={t?.branch_id} />
            <Select name="vehicle" label="Phương tiện" options={vehicles} value={t?.crew_vehicle_id} />
            <Select name="shift" label="Ca tài xế" options={shifts} value={t?.crew_shift_id} />
            <label>
              <span>
                <input type="checkbox" name="confirmed" required style={{ width: 18, verticalAlign: "middle" }} />{" "}
                Đã xác nhận lịch và sơ đồ ghế
              </span>
            </label>
          </Fields>
          <p>
            <PortalPageLink href="/doi-xe/cap-nhat">Thêm xe</PortalPageLink>{" "}
            <PortalPageLink href="/tai-xe/ca-lam/them">Thêm ca tài xế</PortalPageLink>
          </p>
        </Panel>
      )}
      {t && (
        <>
          <Panel title="Hành khách và trung chuyển">
            {!driver && (
              <p>
                Tải danh sách khách ·{" "}
                {["xlsx", "pdf"].map((ext) => (
                  <a
                    key={ext}
                    style={{ padding: ".55rem" }}
                    href={bookingPath(
                      "/api/manager/export?loai=hanh-khach&chuyen=" + encodeURIComponent(t.id) + "&tep=" + ext,
                    )}
                  >
                    {ext === "pdf" ? "PDF" : "Excel"}
                  </a>
                ))}
              </p>
            )}
            <Grid
              names={["Hành khách", "Ghế · ✓ đã lên", "Thanh toán", "Điểm đón"]}
              rows={tickets.map((b) => [
                <div key={b.id}>
                  {b.customer_name}
                  <small>
                    <a href={phoneLink(b.customer_phone)}>{b.customer_phone}</a>
                  </small>
                </div>,
                b.seats,
                b.payment_status,
                b.transfer_address ? (
                  <div key={b.id}>
                    {b.transfer_address}
                    <small>
                      {b.shuttle_status ?? "Chưa phân công"} {b.shuttle_vehicle}{" "}
                      {b.pickup_at && localTime(b.pickup_at)}
                    </small>
                  </div>
                ) : (
                  "—"
                ),
              ])}
            />
            {!driver &&
              active &&
              t.status !== "departed" &&
              tickets
                .filter((b) => b.transfer_address)
                .map((b) => (
                  <details key={b.id}>
                    <summary>
                      {b.customer_name} · {b.transfer_address}
                    </summary>
                    <Fields
                      save={change}
                      hidden={{ trip: t.id, booking: b.id, action: "shuttle" }}
                      button="Lưu trung chuyển"
                    >
                      <Select name="vehicle" label="Xe đón" options={vehicles} value={b.shuttle_vehicle} />
                      <Select name="driver" label="Tài xế đón" options={drivers} value={b.shuttle_driver} />
                      <label>
                        Giờ đón
                        <input
                          required
                          type="datetime-local"
                          name="at"
                          defaultValue={
                            b.pickup_at
                              ? new Date(b.pickup_at.getTime() + 25200000).toISOString().slice(0, 16)
                              : undefined
                          }
                        />
                      </label>
                      <Select
                        name="state"
                        label="Trạng thái"
                        options={["Đã liên hệ", "Đang đến", "Đã đón", "Khách vắng mặt"]}
                        value={b.shuttle_status}
                      />
                    </Fields>
                  </details>
                ))}
          </Panel>
          <Panel title="Sự cố trong chuyến">
            {incidents.map((x) => (
              <div key={x.id}>
                <p>
                  {localTime(x.created_at)} · {x.description}
                </p>
                <small>{x.resolution ?? "Chưa xử lý"}</small>
                {!driver && !x.closed_at && active && (
                  <Fields
                    save={change}
                    hidden={{ trip: t.id, action: "resolve", incident: x.id }}
                    button="Đóng sự cố"
                  >
                    <label>
                      Cách xử lý
                      <input name="note" required maxLength={500} />
                    </label>
                  </Fields>
                )}
              </div>
            ))}
            {active && (
              <Fields save={change} hidden={{ trip: t.id, action: "incident" }} button="Báo sự cố và ngừng bán">
                <label>
                  Mô tả sự cố
                  <input name="note" required maxLength={500} />
                </label>
              </Fields>
            )}
            {actor.role === "manager" && t.status === "scheduled" && t.sales_suspended_at && (
              <details>
                <summary>Hủy chuyến và tất cả vé còn hiệu lực</summary>
                <Fields save={change} hidden={{ trip: t.id, action: "cancel" }} button="Xác nhận hủy toàn chuyến">
                  <label>
                    Lý do hủy
                    <input name="note" required maxLength={500} />
                  </label>
                  <label>
                    <span>
                      <input type="checkbox" required style={{ width: 18 }} /> Đã thông báo khách. Vé đã thu tiền
                      sẽ chờ kế toán hoàn tiền.
                    </span>
                  </label>
                </Fields>
              </details>
            )}
          </Panel>
        </>
      )}
    </PortalRecordPage>
  );
}
