import { getStaffPool } from "../../lib/server/db/staff-pool";
import { readFinance } from "../../lib/server/db/relational-workspace-state";
import { requireStaffPage } from "../../lib/supabase/server";
import type { Metadata } from "next";
import PortalPageLink from "../_components/PortalPageLink";
import PortalShell from "../_components/PortalShell";
import FinanceDashboard from "./FinanceDashboard";

export const metadata: Metadata = {
  title: "Tài chính vận tải",
  description: "Theo dõi doanh thu, công nợ và chi phí khai thác bằng dữ liệu vận hành.",
};

export default async function FinancePage() {
  await requireStaffPage("invoice:read");
  const data = await readFinance(getStaffPool());
  return (
    <PortalShell activePath="/tai-chinh" eyebrow="Kiểm soát vận hành" title="Tài chính" subtitle="Tra cứu hóa đơn và công nợ." headerActions={<PortalPageLink href="/tai-chinh/dong-tien">Dòng tiền và chi phí</PortalPageLink>}>
      <FinanceDashboard data={data} />
    </PortalShell>
  );
}
