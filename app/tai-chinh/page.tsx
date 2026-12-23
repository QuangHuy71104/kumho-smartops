import { getStaffPool } from "../../lib/server/db/staff-pool";
import { readFinance } from "../../lib/server/db/relational-workspace-state";
import { requireStaffPage } from "../../lib/supabase/server";
import type { Metadata } from "next";
import PortalPageLink from "../_components/PortalPageLink";
import PortalShell from "../_components/PortalShell";
import { readTicketSales, reportDays } from "../../lib/server/db/passenger-report";
import TicketSales from "../bao-cao/TicketSales";
import Link from "next/link";
import records from "../_components/PortalRecords.module.css";
import styles from "../bao-cao/Reports.module.css";
import FinanceDashboard from "./FinanceDashboard";

export const metadata: Metadata = {
  title: "Tài chính vận tải",
  description: "Theo dõi doanh thu, công nợ và chi phí khai thác bằng dữ liệu vận hành.",
};

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  await requireStaffPage("invoice:read");
  const days = reportDays((await searchParams).ky);
  const [data, sales] = await Promise.all([readFinance(getStaffPool()), readTicketSales(days)]);
  return (
    <PortalShell activePath="/tai-chinh" eyebrow="Kiểm soát vận hành" title="Tài chính" subtitle="Theo dõi đặt vé, dòng tiền, hóa đơn và công nợ." headerActions={<PortalPageLink href="/tai-chinh/dong-tien">Dòng tiền và chi phí</PortalPageLink>}>
      <div className={styles.reports}>
        <nav className={records.actions} aria-label="Kỳ đặt vé">
          {[7, 30, 90].map(period => <Link key={period} className={records.link} aria-current={days === period ? "page" : undefined}
            href={"/tai-chinh?ky=" + period}>{period} ngày</Link>)}
        </nav>
        <TicketSales data={sales} view="finance" />
        <FinanceDashboard data={data} />
      </div>
    </PortalShell>
  );
}
