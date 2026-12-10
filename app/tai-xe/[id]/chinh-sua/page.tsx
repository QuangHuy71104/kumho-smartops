import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDriverProfile } from "../../../../lib/server/db/driver-workforce";
import { getCurrentAppUser } from "../../../../lib/supabase/server";
import PortalRecordPage from "../../../_components/PortalRecordPage";
import styles from "../../../_components/PortalRecords.module.css";
import { operatingDate } from "../../../_lib/operating-time";
import DriverProfileForm from "../../_components/DriverProfileForm";

export const metadata: Metadata = { title: "Cập nhật hồ sơ tài xế" };

export default async function EditDriverPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const driver = await getDriverProfile((await params).id);
  if (!driver) notFound();
  return <PortalRecordPage activePath="/tai-xe" backHref={`/tai-xe/${driver.id}`} title="Cập nhật hồ sơ tài xế" subtitle={driver.name}>
    <section className={styles.panel}><DriverProfileForm driver={driver} today={operatingDate()} /></section>
  </PortalRecordPage>;
}
