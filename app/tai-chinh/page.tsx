import type { Metadata } from "next";
import PortalPageLink from "../_components/PortalPageLink";
import PortalShell from "../_components/PortalShell";
import FinanceDashboard from "./FinanceDashboard";

export const metadata: Metadata = {
  title: "Tài chính vận tải",
  description: "Theo dõi doanh thu, công nợ và chi phí khai thác bằng dữ liệu vận hành.",
};

export default function FinancePage() {
  return (
    <PortalShell activePath="/tai-chinh" eyebrow="Kiểm soát vận hành" title="Tài chính" subtitle="Tra cứu hóa đơn và công nợ." headerActions={<PortalPageLink href="/tai-chinh/dong-tien">Dòng tiền và chi phí</PortalPageLink>}>
      <FinanceDashboard />
    </PortalShell>
  );
}
