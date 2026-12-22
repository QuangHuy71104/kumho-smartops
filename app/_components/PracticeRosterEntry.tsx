import { bookingPath } from "../../lib/booking-demo-path";
import styles from "./PortalRecords.module.css";

export default function PracticeRosterEntry() {
  return <section className={styles.panel} aria-label="Lịch điều hành thực hành">
    <div className={styles.panelHeader}>
      <div>
        <h2>Lịch điều hành thực hành</h2>
        <p>Xem chuyến, xe và tài xế đã phân ca cho 60 ngày. Chọn từng chuyến khi cần đổi người.</p>
      </div>
      <form method="post" action={bookingPath("/api/manager/practice")}>
        <button className={styles.primary} name="mode" value="roster">Mở lịch đã phân công</button>
      </form>
    </div>
  </section>;
}
