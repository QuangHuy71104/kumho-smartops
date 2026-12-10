import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDriverProfile, listDriverShifts } from "../../../lib/server/db/driver-workforce";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import { formatContactPhone, phoneLink } from "../../../lib/passenger-contact";
import PortalRecordPage from "../../_components/PortalRecordPage";
import PortalPageLink from "../../_components/PortalPageLink";
import { type DocumentState, type DriverAvailability } from "../_lib/drivers";
import { calculateDriverCompliance } from "../_lib/compliance";
import DriverComplianceReport from "../_components/DriverComplianceReport";
import { operatingDate } from "../../_lib/operating-time";
import { attendanceLabel, formatShiftTime, monthWindow, workedMinutes } from "../_lib/workforce";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Hồ sơ tài xế" };

const availabilityClass: Record<DriverAvailability, string> = {
  "Sẵn sàng": styles.available,
  "Đang làm việc": styles.working,
  "Nghỉ phép": styles.leave,
  "Chờ xác minh": styles.review,
};

const documentClass: Record<DocumentState, string> = {
  "Hợp lệ": styles.documentValid,
  "Sắp hết hạn": styles.documentExpiring,
  "Cần bổ sung": styles.documentMissing,
};

export default async function DriverPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { id } = await params;
  const selectedDriver = await getDriverProfile(id);
  if (!selectedDriver) notFound();
  const now = new Date();
  const month = monthWindow(operatingDate(now).slice(0, 7));
  const shifts = await listDriverShifts(month.first, month.until, id);
  const minutes = shifts.reduce((total, shift) => total + workedMinutes(shift), 0);
  const score = calculateDriverCompliance({
    hasLicenseDetails: Boolean(selectedDriver.licenseNumber.trim() && selectedDriver.licenseClass.trim()),
    licenseDate: selectedDriver.licenseDate,
    documents: selectedDriver.documents,
  }, shifts, now);

  return <PortalRecordPage activePath="/tai-xe" title="Hồ sơ tài xế" actions={<>
    <PortalPageLink href={`/tai-xe/ca-lam?tai-xe=${id}`}>Lịch và chấm công</PortalPageLink>
    <PortalPageLink href={`/tai-xe/${id}/chinh-sua`} primary>Cập nhật thông tin</PortalPageLink>
  </>}>
        <section className={styles.profile} aria-labelledby="driver-profile-title">
          <div className={styles.profileHeader}><span className={styles.largeAvatar} aria-hidden="true">TX</span><span className={`${styles.availability} ${availabilityClass[selectedDriver.availability]}`}><i aria-hidden="true" />{selectedDriver.availability}</span></div>
          <p>Hồ sơ nhân sự</p><h2 id="driver-profile-title">{selectedDriver.name}</h2><code>{selectedDriver.id}</code>
          <div className={styles.profileStats}>
            <div><span>Ca trong tháng</span><strong>{shifts.length}</strong></div>
            <div><span>Thời gian đã chấm công</span><strong>{Math.floor(minutes / 60)} giờ {minutes % 60} phút</strong></div>
          </div>
          <dl>
            <div><dt>Số điện thoại</dt><dd>{selectedDriver.phone ? <a href={phoneLink(selectedDriver.phone)}>{formatContactPhone(selectedDriver.phone)}</a> : "Chưa cập nhật"}</dd></div>
            <div><dt>Email</dt><dd>{selectedDriver.email ? <a href={"mailto:" + encodeURIComponent(selectedDriver.email).replace("%40", "@")}>{selectedDriver.email}</a> : "Chưa cập nhật"}</dd></div>
            <div><dt>Ngày sinh</dt><dd>{selectedDriver.birthDate ? selectedDriver.birthDate.split("-").reverse().join("/") : "Chưa cập nhật"}</dd></div>
            <div><dt>Địa chỉ</dt><dd>{selectedDriver.address || "Chưa cập nhật"}</dd></div>
            <div><dt>Ca thường trực</dt><dd>{selectedDriver.shift}<small>{selectedDriver.shiftWindow}</small></dd></div>
            <div><dt>Phân công</dt><dd>{selectedDriver.assignment}<small>{selectedDriver.vehicle}</small></dd></div>
            <div><dt>Điểm trực</dt><dd>{selectedDriver.homeBase}</dd></div>
            <div><dt>Hạng bằng</dt><dd>{selectedDriver.licenseClass}<small>Hạn {selectedDriver.licenseExpiry}</small></dd></div>
            <div><dt>Số giấy phép</dt><dd>{selectedDriver.licenseNumber || "Chưa cập nhật"}</dd></div>
          </dl>

          <DriverComplianceReport score={score} />

          <section className={styles.documents} aria-labelledby="documents-title">
            <div><h3 id="documents-title">Giấy tờ & chứng nhận</h3><span>{selectedDriver.documents.length} mục</span></div>
            {selectedDriver.documents.map((document) => <article key={document.label}><span className={documentClass[document.state]} aria-hidden="true">{document.state === "Hợp lệ" ? "✓" : "!"}</span><div><strong>{document.label}</strong>{document.note && <small>{document.note}</small>}</div><em>{document.state}</em></article>)}
          </section>

          <section className={styles.schedule} aria-labelledby="schedule-title">
            <h3 id="schedule-title">Ca làm và chấm công tháng {month.key.slice(5)}</h3>
            {shifts.length ? <ol>{shifts.map((shift) => <li key={shift.id}><time>{formatShiftTime(shift.startsAt)}</time>
              <span><Link href={`/tai-xe/ca-lam/${shift.id}`}>{shift.duties}</Link><small>{attendanceLabel(shift)}</small></span>
            </li>)}</ol> : <p>Chưa có ca được phân công trong tháng này.</p>}
          </section>
        </section>
  </PortalRecordPage>;
}
