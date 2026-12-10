import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDriverShift, listDrivers } from "../../../../lib/server/db/driver-workforce";
import { getCurrentAppUser } from "../../../../lib/supabase/server";
import PortalRecordPage from "../../../_components/PortalRecordPage";
import styles from "../../../_components/PortalRecords.module.css";
import { operatingDate } from "../../../_lib/operating-time";
import { DriverAttendanceForm, DriverShiftForm } from "../../_components/DriverShiftForm";
import { attendanceLabel, formatShiftTime, workedMinutes } from "../../_lib/workforce";

export const metadata: Metadata = { title: "Chi tiết ca và chấm công" };

export default async function DriverShiftPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { id } = await params;
  const [shift, drivers] = await Promise.all([getDriverShift(id), listDrivers()]);
  if (!shift) notFound();
  const day = operatingDate(new Date(shift.startsAt));
  const minutes = workedMinutes(shift);
  return <PortalRecordPage activePath="/tai-xe" backHref={`/tai-xe/ca-lam?thang=${day.slice(0, 7)}&ngay=${day}`}
    title={`${shift.shift} · ${shift.driverName}`} subtitle={shift.id}>
    <section className={`${styles.panel} ${styles.detail}`}>
      <h2>Chi tiết ca làm</h2>
      <dl className={styles.fields}>
        <div><dt>Tài xế</dt><dd><Link href={`/tai-xe/${shift.driverId}`}>{shift.driverName}</Link></dd></div>
        <div><dt>Bắt đầu</dt><dd>{formatShiftTime(shift.startsAt)}</dd></div><div><dt>Kết thúc</dt><dd>{formatShiftTime(shift.endsAt)}</dd></div>
        <div><dt>Điểm làm việc</dt><dd>{shift.location}</dd></div><div><dt>Nhiệm vụ</dt><dd>{shift.duties}</dd></div>
        <div><dt>Chấm công</dt><dd>{attendanceLabel(shift)}</dd></div>
        {shift.checkedInAt && <div><dt>Giờ vào thực tế</dt><dd>{formatShiftTime(shift.checkedInAt)}</dd></div>}
        {shift.checkedOutAt && <><div><dt>Giờ ra thực tế</dt><dd>{formatShiftTime(shift.checkedOutAt)}</dd></div>
          <div><dt>Thời gian làm</dt><dd>{Math.floor(minutes / 60)} giờ {minutes % 60} phút</dd></div></>}
      </dl>
      {shift.note && <p className={styles.message}>{shift.note}</p>}
      {shift.attendanceNote && <p className={styles.message}>Ghi chú chấm công · {shift.attendanceNote}</p>}
    </section>
    <section className={styles.panel}><DriverAttendanceForm key={shift.version} shift={shift} /></section>
    <section className={styles.panel}><DriverShiftForm key={shift.version} day={day} drivers={drivers} shift={shift} /></section>
  </PortalRecordPage>;
}
