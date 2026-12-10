import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { listDrivers } from "../../../../lib/server/db/driver-workforce";
import { getCurrentAppUser } from "../../../../lib/supabase/server";
import PortalRecordPage from "../../../_components/PortalRecordPage";
import styles from "../../../_components/PortalRecords.module.css";
import { operatingDate } from "../../../_lib/operating-time";
import { isTravelDate } from "../../../dat-ve/_lib/booking-search";
import { DriverShiftForm } from "../../_components/DriverShiftForm";

export const metadata: Metadata = { title: "Thêm ca làm tài xế" };

export default async function NewDriverShiftPage({ searchParams }: { searchParams: Promise<{ ngay?: string; "tai-xe"?: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const [drivers, query] = await Promise.all([listDrivers(), searchParams]);
  const day = isTravelDate(query.ngay) ? query.ngay : operatingDate();
  const driverId = drivers.find((item) => item.id === query["tai-xe"])?.id;
  return <PortalRecordPage activePath="/tai-xe" backHref="/tai-xe/ca-lam" title="Thêm ca làm tài xế">
    <section className={styles.panel}><DriverShiftForm drivers={drivers} day={day} driverId={driverId} /></section>
  </PortalRecordPage>;
}
