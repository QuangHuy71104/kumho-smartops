import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ApplicationError } from "../../../modules/shared/application/errors";
import { requireManager, requireStaffPage } from "../../../lib/supabase/server";
import { phoneLink } from "../../../lib/passenger-contact";
import { MANAGED_TRIP_ID, changeTripAvailability, createManagedRoute, importManagedTimetable, managedTimetable, saveManagedTrip,
  timetableAction } from "../../../lib/server/db/managed-timetable";
import { bookingPath } from "../../../lib/booking-demo-path";
import { MAX_TIMETABLE_CSV_BYTES, MAX_TIMETABLE_CSV_ROWS } from "../../../lib/timetable-csv";
import PortalRecordPage from "../../_components/PortalRecordPage";
import PortalPageLink from "../../_components/PortalPageLink";
import records from "../../_components/PortalRecords.module.css";
import { isTravelDate } from "../../dat-ve/_lib/booking-search";
import { operatingDate } from "../../_lib/operating-time";
import { SEAT_LAYOUTS } from "../_lib/seat-layout";
import { formatDemoPrice, formatTravelDate } from "../_lib/ticket-data";
import styles from "./timetable.module.css";

export const metadata: Metadata = { title: "Quản lý lịch chạy" };
const path = "/ve-xe/lich-chay";

function destination(query: Record<string, string>) {
  return `${path}?${new URLSearchParams(query)}`;
}

function errorMessage(error: unknown) {
  return error instanceof ApplicationError ? error.message : "Chưa thể lưu. Vui lòng thử lại.";
}

export default async function TimetablePage({ searchParams }: {
  searchParams: Promise<{ ngay?: string; chuyen?: string; tao?: string; loi?: string; thanhcong?: string }>;
}) {
  await requireStaffPage("timetable:manage");
  const { ngay, chuyen, tao, loi, thanhcong } = await searchParams;
  const day = isTravelDate(ngay) && ngay >= operatingDate() ? ngay : undefined;
  if (chuyen && !MANAGED_TRIP_ID.test(chuyen)) notFound();
  const { routes, trips, affected } = await managedTimetable(chuyen, day);
  const trip = chuyen ? trips[0] : undefined;
  if (chuyen && !trip) notFound();
  const newRoute = tao === "tuyen";
  const newTrip = tao === "chuyen";
  const importing = tao === "csv";
  const formKey: Record<string, string> = chuyen ? { chuyen } : { tao: newRoute ? "tuyen" : "chuyen" };
  const currentTrip = trip ? { id: trip.id, version: trip.version } : null;
  const changeable = !!trip && ["scheduled", "boarding"].includes(trip.status);

  async function createRoute(fields: FormData) {
    "use server";
    await requireManager("timetable:manage");
    try { await createManagedRoute(Object.fromEntries(fields)); }
    catch (error) { redirect(destination({ tao: "tuyen", loi: errorMessage(error) })); }
    redirect(destination({ tao: "chuyen", thanhcong: "Đã lưu tuyến." }));
  }

  async function saveTrip(fields: FormData) {
    "use server";
    await requireManager("timetable:manage");
    let id: string;
    try { id = await saveManagedTrip(Object.fromEntries(fields), currentTrip?.id, currentTrip?.version); }
    catch (error) { redirect(destination({ ...formKey, loi: errorMessage(error) })); }
    redirect(destination({ chuyen: id, thanhcong: "Đã lưu lịch chạy. Xác nhận lại phân công để mở bán." }));
  }

  async function changeAvailability(fields: FormData) {
    "use server";
    await requireManager("timetable:manage");
    if (!currentTrip) notFound();
    const action = timetableAction.safeParse(fields.get("action"));
    const note = String(fields.get("note") ?? "").trim();
    if (!action.success || note.length > 500 || (action.data === "cancel" && !note)) {
      redirect(destination({ chuyen: currentTrip.id, loi: "Nhập lý do khi hủy chuyến, tối đa 500 ký tự." }));
    }
    try { await changeTripAvailability(currentTrip.id, currentTrip.version, action.data, note); }
    catch (error) { redirect(destination({ chuyen: currentTrip.id, loi: errorMessage(error) })); }
    redirect(destination({ chuyen: currentTrip.id, thanhcong: "Đã cập nhật trạng thái chuyến." }));
  }

  async function importSchedule(fields: FormData) {
    "use server";
    await requireManager("timetable:manage");
    const file = fields.get("schedule");
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_TIMETABLE_CSV_BYTES) {
      redirect(destination({ tao: "csv", loi: "Chọn tệp CSV có dung lượng tối đa 128 KB." }));
    }
    let count: number;
    try { count = await importManagedTimetable(await file.text()); }
    catch (error) { redirect(destination({ tao: "csv", loi: errorMessage(error) })); }
    redirect(destination({ thanhcong: `Đã nhập ${count} chuyến. Phân công xe và tài xế để mở bán.` }));
  }

  return <PortalRecordPage activePath="/ve-xe" backHref="/ve-xe/danh-sach" title={newRoute ? "Thêm tuyến" : newTrip ? "Mở chuyến mới" : importing ? "Nhập lịch chạy" : "Quản lý lịch chạy"}
    subtitle={trip ? `${trip.route} · ${formatTravelDate(trip.date)} · ${trip.departure}` : undefined}
    actions={<><PortalPageLink href="/quan-tri/van-hanh">Phân công và vận hành</PortalPageLink><PortalPageLink href={path}>Danh sách chuyến</PortalPageLink>
      <PortalPageLink href={destination({ tao: "tuyen" })}>Thêm tuyến</PortalPageLink>
      <PortalPageLink href={destination({ tao: "csv" })}>Nhập lịch từ CSV</PortalPageLink>
      <PortalPageLink href={destination({ tao: "chuyen" })} primary>Mở chuyến mới</PortalPageLink></>}>
    {loi && <p role="alert" className={styles.error}>{loi}</p>}
    {thanhcong && <p role="status" className={styles.success}>{thanhcong}</p>}
    {importing && <section className={`${records.panel} ${records.detail}`}>
      <h2>Tệp lịch đã xác nhận</h2>
      <p><a href={bookingPath("/mau-lich-chay.csv")} download>Tải mẫu CSV</a>. Lưu tệp bằng UTF-8, tối đa {MAX_TIMETABLE_CSV_ROWS} chuyến mỗi lần.</p>
      <p>Ngày theo YYYY-MM-DD, giờ theo HH:mm, giá là số nguyên đồng Việt Nam. Cột layout nhận {Object.keys(SEAT_LAYOUTS).join(", ")}.</p>
      <details><summary>Xem mã tuyến dùng trong tệp</summary><ul>
        {routes.map((route) => <li key={route.id}><code>{route.id}</code> · {route.origin} → {route.destination}</li>)}
      </ul></details>
      <form className={styles.form} action={importSchedule}>
        <label>Tệp CSV<input name="schedule" type="file" accept=".csv,text/csv" required /></label>
        <div><button type="submit">Kiểm tra và nhập lịch</button></div>
      </form>
    </section>}
    {newRoute && <section className={`${records.panel} ${records.detail}`}>
      <form className={styles.form} action={createRoute}>
        <label>Điểm đi<input name="origin" required minLength={2} maxLength={180} /></label>
        <label>Điểm đến<input name="destination" required minLength={2} maxLength={180} /></label>
        <label>Thời lượng dự kiến<input name="duration" required minLength={2} maxLength={40} placeholder="4 giờ 30 phút" /></label>
        <div><button type="submit">Lưu tuyến</button></div>
      </form>
    </section>}
    {(newTrip || (changeable && trip?.held === 0)) && <section className={`${records.panel} ${records.detail}`}>
      <h2>{trip ? "Chỉnh thông tin chuyến" : "Thông tin chuyến mở bán"}</h2>
      <form className={styles.form} action={saveTrip}>
        <label>Tuyến<select name="routeId" required defaultValue={trip?.route_id ?? ""}>
          <option value="" disabled>Chọn tuyến</option>
          {routes.map((route) => <option key={route.id} value={route.id}>{route.origin} → {route.destination}</option>)}
        </select></label>
        <label>Ngày chạy<input name="date" type="date" required min={operatingDate()} defaultValue={trip?.date} /></label>
        <label>Giờ khởi hành<input name="departure" type="time" required defaultValue={trip?.departure} /></label>
        <label>Giờ đến<input name="arrival" type="time" required defaultValue={trip?.arrival} /></label>
        <label>Tên xe hoặc biển số<input name="vehicle" required minLength={2} maxLength={100} defaultValue={trip?.vehicle_display} /></label>
        <label>Hạng dịch vụ<input name="service" required minLength={2} maxLength={40} defaultValue={trip?.service_class} /></label>
        <label>Điểm đón<input name="pickup" required minLength={2} maxLength={180} defaultValue={trip?.pickup_point} /></label>
        <label>Điểm trả<input name="dropoff" required minLength={2} maxLength={180} defaultValue={trip?.dropoff_point} /></label>
        <label>Sơ đồ chỗ<select name="layout" defaultValue={trip?.seat_layout ?? "seated"}>
          {Object.entries(SEAT_LAYOUTS).map(([id, layout]) => <option key={id} value={id}>{layout.label}</option>)}
        </select></label>
        <label>Số chỗ<input name="capacity" type="number" required min={1} max={60} defaultValue={trip?.seat_capacity} /></label>
        <label>Giá vé mỗi chỗ (đ)<input name="price" type="number" required min={1} max={10000000} defaultValue={trip?.ticket_price} /></label>
        <div><button type="submit" disabled={!routes.length}>{trip?.published_at ? "Lưu thay đổi" : "Lưu lịch chờ phân công"}</button></div>
      </form>
    </section>}
    {trip && <section className={`${records.panel} ${records.detail}`}>
      <h2>Trạng thái và vé liên quan</h2>
      <PortalPageLink href={"/quan-tri/van-hanh?chuyen="+trip.id}>Phân công và vận hành</PortalPageLink>
      <p>{trip.status === "cancelled" ? "Đã hủy chuyến" : trip.sales_suspended_at || !trip.published_at ? "Ngừng bán" : !trip.crew_shift_id?"Chờ phân công":"Đã công bố"} · {trip.held} chỗ đã giữ</p>
      {trip.change_note && <p>{trip.change_note}</p>}
      {changeable && !!trip.held && <p>Ngừng bán để khóa lượt đặt mới. Xử lý đổi hoặc hủy các vé đã đặt trước khi chỉnh lịch hoặc hủy chuyến.</p>}
      {changeable && <form className={styles.form} action={changeAvailability}>
        <label>Ghi chú vận hành<input name="note" maxLength={500} defaultValue={trip.change_note ?? ""} /></label>
        <div className={records.actions}>
          <button name="action" value={trip.sales_suspended_at ? "resume" : "suspend"}>{trip.sales_suspended_at ? "Mở bán lại" : "Ngừng bán"}</button>
          <button name="action" value="cancel" disabled={trip.held > 0}>Hủy chuyến</button>
        </div>
      </form>}
      {affected.length > 0 && <ul>{affected.map((ticket) => <li key={ticket.id}>
        <PortalPageLink href={`/ve-xe/danh-sach/${ticket.id}`}>{ticket.id}</PortalPageLink>{" "}
        {ticket.customer_name} · <a href={phoneLink(ticket.customer_phone)}>{ticket.customer_phone}</a> · {ticket.payment_status}
      </li>)}</ul>}
    </section>}
    {!trip && !newRoute && !newTrip && !importing && <section className={records.panel}>
      <div className={records.panelHeader}><h2>{day ? "Lịch chạy ngày " + formatTravelDate(day) : "Lịch chạy từ hôm nay"}</h2></div>
      <form className={styles.form} method="get">
        <label>Ngày khởi hành<input type="date" name="ngay" required min={operatingDate()} defaultValue={day ?? operatingDate()} /></label>
        <button type="submit">Xem lịch ngày</button>
        {day && <PortalPageLink href={path}>Xem các chuyến gần nhất</PortalPageLink>}
      </form>
      {trips.length ? <div className={records.tableWrap}><table className={records.table}>
        <thead><tr><th>Tuyến và ngày</th><th>Xe</th><th>Giá mỗi chỗ</th><th>Chỗ đã giữ</th><th>Thao tác</th></tr></thead>
        <tbody>{trips.map((item) => <tr key={item.id}>
          <td><strong>{item.route}</strong><small>{formatTravelDate(item.date)} · {item.departure}</small></td>
          <td>{item.vehicle_display}</td><td>{formatDemoPrice(Number(item.ticket_price))}</td><td>{item.held}/{item.seat_capacity}</td>
          <td><PortalPageLink href={destination({ chuyen: item.id })}>Xem chuyến</PortalPageLink></td>
        </tr>)}</tbody>
      </table></div> : <p className={records.empty}>Chưa có lịch chạy đã công bố. Thêm lịch đã xác nhận để mở bán.</p>}
    </section>}
  </PortalRecordPage>;
}
