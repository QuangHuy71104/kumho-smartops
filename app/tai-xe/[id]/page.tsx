import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { drivers, type DocumentState, type DriverAvailability } from "../_lib/drivers";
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
  const { id } = await params;
  const selectedDriver = drivers.find((driver) => driver.id === id);
  if (!selectedDriver) notFound();

  return <PortalRecordPage activePath="/tai-xe" title="Hồ sơ tài xế">
        <section className={styles.profile} aria-labelledby="driver-profile-title">
          <div className={styles.profileHeader}><span className={styles.largeAvatar} aria-hidden="true">TX</span><span className={`${styles.availability} ${availabilityClass[selectedDriver.availability]}`}><i aria-hidden="true" />{selectedDriver.availability}</span></div>
          <p>Hồ sơ nhân sự</p><h2 id="driver-profile-title">{selectedDriver.name}</h2><code>{selectedDriver.id}</code>
          <div className={styles.profileStats}>
            <div><span>Điểm tuân thủ</span><strong>{selectedDriver.compliance}/100</strong></div>
            <div><span>Giờ tuần này</span><strong>{selectedDriver.hoursThisWeek}h / 48h</strong></div>
          </div>
          <dl>
            <div><dt>Ca làm</dt><dd>{selectedDriver.shift}<small>{selectedDriver.shiftWindow}</small></dd></div>
            <div><dt>Phân công</dt><dd>{selectedDriver.assignment}<small>{selectedDriver.vehicle}</small></dd></div>
            <div><dt>Điểm trực</dt><dd>{selectedDriver.homeBase}</dd></div>
            <div><dt>Hạng bằng</dt><dd>{selectedDriver.licenseClass}<small>Hạn {selectedDriver.licenseExpiry}</small></dd></div>
          </dl>

          <section className={styles.documents} aria-labelledby="documents-title">
            <div><h3 id="documents-title">Giấy tờ & chứng nhận</h3><span>{selectedDriver.documents.length} mục</span></div>
            {selectedDriver.documents.map((document) => <article key={document.label}><span className={documentClass[document.state]} aria-hidden="true">{document.state === "Hợp lệ" ? "✓" : "!"}</span><div><strong>{document.label}</strong><small>{document.note}</small></div><em>{document.state}</em></article>)}
          </section>

          <section className={styles.schedule} aria-labelledby="schedule-title">
            <h3 id="schedule-title">Lịch ca hôm nay</h3>
            <ol>{selectedDriver.schedule.map((item) => <li key={`${item.time}-${item.task}`}><time>{item.time}</time><span><strong>{item.task}</strong><small>{item.note}</small></span></li>)}</ol>
          </section>
        </section>
  </PortalRecordPage>;
}
