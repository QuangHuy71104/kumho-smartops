import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import FinanceDashboard from "../FinanceDashboard";

export const metadata: Metadata = { title: "Dòng tiền và chi phí" };

export default function CashFlowPage() {
  return <PortalRecordPage activePath="/tai-chinh" title="Dòng tiền và chi phí">
    <FinanceDashboard showAnalysis />
  </PortalRecordPage>;
}
