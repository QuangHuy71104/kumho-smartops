import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import styles from "../../_components/PortalRecords.module.css";
import { operatingDate } from "../../_lib/operating-time";
import DriverProfileForm from "../_components/DriverProfileForm";

export const metadata: Metadata = { title: "Thêm tài xế" };

export default function NewDriverPage() {
  return <PortalRecordPage activePath="/tai-xe" title="Thêm tài xế">
    <section className={styles.panel}><DriverProfileForm today={operatingDate()} /></section>
  </PortalRecordPage>;
}
