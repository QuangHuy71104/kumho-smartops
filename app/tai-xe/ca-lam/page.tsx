import type { Metadata } from "next";
import type { CSSProperties } from "react";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { driverSummary, shiftSummary } from "../_lib/drivers";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Ca làm tài xế" };

export default function DriverShiftsPage() {
  return <PortalRecordPage activePath="/tai-xe" title="Ca làm tài xế">
      <section className={styles.shiftStrip} aria-labelledby="shift-title">
        <div className={styles.stripHeading}><h2 id="shift-title">Phủ ca vận hành</h2></div>
        <div className={styles.shiftGrid}>
          {shiftSummary.map((item) => (
            <article key={item.shift}><span>{item.shift}</span><strong>{item.count} tài xế</strong><p>{item.ready} sẵn sàng · {item.count - item.ready} đã xếp trạng thái</p><div><i style={{ "--coverage": `${Math.max(28, item.count / driverSummary.total * 260)}%` } as CSSProperties} /></div></article>
          ))}
        </div>
      </section>
  </PortalRecordPage>;
}
