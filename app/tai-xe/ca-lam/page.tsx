import { bookingPath } from "../../../lib/booking-demo-path";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { listDrivers, listDriverShifts } from "../../../lib/server/db/driver-workforce";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import PortalRecordPage from "../../_components/PortalRecordPage";
import PortalPageLink from "../../_components/PortalPageLink";
import panel from "../../_components/PortalRecords.module.css";
import { operatingDate } from "../../_lib/operating-time";
import { attendanceLabel, DRIVER_ID, formatShiftTime, monthWindow, type WorkShift } from "../_lib/workforce";
import styles from "../Workforce.module.css";

export const metadata: Metadata = { title: "Lịch ca và chấm công tài xế" };

function ShiftList({ shifts }: { shifts: WorkShift[] }) {
  return <div className={styles.shiftList}>
    {shifts.map((shift) => <article key={shift.id} className={styles.shiftCard}>
      <div><strong>{shift.driverName} · {shift.shift}</strong>
        <p>{formatShiftTime(shift.startsAt)} → {formatShiftTime(shift.endsAt)}</p>
        <small>{shift.duties} · {attendanceLabel(shift)}</small>
      </div>
      <Link href={`/tai-xe/ca-lam/${shift.id}`}>Xem ca</Link>
    </article>)}
  </div>;
}

export default async function DriverShiftsPage({ searchParams }: { searchParams: Promise<{ thang?: string; ngay?: string; "tai-xe"?: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const query = await searchParams;
  const month = monthWindow(typeof query.thang === "string" ? query.thang : undefined);
  const driverId = typeof query["tai-xe"] === "string" && DRIVER_ID.test(query["tai-xe"]) ? query["tai-xe"] : undefined;
  const today = operatingDate();
  const [drivers, shifts] = await Promise.all([listDrivers(), listDriverShifts(month.first, month.until, driverId)]);
  const selected = typeof query.ngay === "string" && month.days.includes(query.ngay) ? query.ngay
    : month.days.includes(today) ? today : month.first;
  const days = new Map(month.days.map((day) => [day, [] as WorkShift[]]));
  for (const shift of shifts) {
    const first = operatingDate(new Date(shift.startsAt));
    const last = operatingDate(new Date(Date.parse(shift.endsAt) - 1));
    days.get(first)?.push(shift);
    if (last !== first) days.get(last)?.push(shift);
  }
  const selectedShifts = days.get(selected) ?? [];
  const leading = (new Date(month.first + "T00:00:00Z").getUTCDay() + 6) % 7;
  const calendarHref = (key: string, day?: string) => "/tai-xe/ca-lam?" + new URLSearchParams({
    thang: key, ...(driverId ? { "tai-xe": driverId } : {}), ...(day ? { ngay: day } : {}),
  });
  const createHref = "/tai-xe/ca-lam/them?" + new URLSearchParams({ ngay: selected, ...(driverId ? { "tai-xe": driverId } : {}) });

  return <PortalRecordPage activePath="/tai-xe" title="Lịch ca và chấm công" subtitle="Xem giờ làm, phân công tài xế và ghi nhận giờ vào, giờ ra."
    actions={<PortalPageLink href={createHref} primary>+ Thêm ca làm</PortalPageLink>}>
    <section className={panel.panel} aria-label="Lịch cả tháng">
      <div className={styles.monthTop}>
        <div><h2>Tháng {month.key.slice(5)}/{month.key.slice(0, 4)}</h2>
          <nav className={styles.monthNav} aria-label="Chuyển tháng">
            <Link href={calendarHref(month.previous)}>← Tháng trước</Link>
            <Link href={calendarHref(today.slice(0, 7))}>Tháng hiện tại</Link>
            <Link href={calendarHref(month.following)}>Tháng sau →</Link>
          </nav>
        </div>
        <form className={styles.filters} action={bookingPath("/tai-xe/ca-lam")}>
          <label>Tháng<input type="month" name="thang" defaultValue={month.key} required /></label>
          <label>Tài xế<select name="tai-xe" defaultValue={driverId ?? ""}><option value="">Tất cả tài xế</option>
            {drivers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <button type="submit">Xem lịch</button>
        </form>
      </div>
      <div className={styles.calendar}>
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((day) => <span className={styles.dayHeading} key={day}>{day}</span>)}
        {Array.from({ length: leading }, (_, index) => <span className={styles.day} key={index} aria-hidden="true" />)}
        {[...days].map(([day, entries]) => <Link className={styles.day} key={day} href={calendarHref(month.key, day) + "#ca-trong-ngay"}
          data-selected={day === selected} aria-current={day === today ? "date" : undefined} aria-label={`${day.split("-").reverse().join("/")}, ${entries.length} ca`}>
          <strong>{Number(day.slice(-2))}</strong>{entries.length > 0 && <span>{entries.length} ca</span>}
        </Link>)}
      </div>
      <div className={panel.panelHeader} id="ca-trong-ngay"><h2>Ca ngày {selected.split("-").reverse().join("/")}</h2>
        <PortalPageLink href={createHref}>Thêm ca ngày này</PortalPageLink></div>
      {selectedShifts.length ? <ShiftList shifts={selectedShifts} /> : <p className={panel.empty}>Ngày này chưa có ca cho bộ lọc đã chọn.</p>}
      <details className={styles.monthList}>
        <summary>Toàn bộ {shifts.length} ca trong tháng</summary>
        {shifts.length ? <ShiftList shifts={shifts} /> : <p>Chưa có dữ liệu ca trong tháng này.</p>}
      </details>
    </section>
  </PortalRecordPage>;
}
