import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { ShiftOverview } from "../../_components/dashboard/DashboardOverview";

export const metadata: Metadata = { title: "Chi tiết trong ca" };

export default function ShiftOverviewPage() {
  return <PortalRecordPage activePath="/quan-tri" title="Chi tiết trong ca">
    <ShiftOverview />
  </PortalRecordPage>;
}
