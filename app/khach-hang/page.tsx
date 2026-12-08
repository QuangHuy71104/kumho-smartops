import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { listCustomerProfiles } from "../../lib/server/db/customer-crm";
import { getCurrentAppUser } from "../../lib/supabase/server";
import PortalShell from "../_components/PortalShell";
import CustomerList from "./_components/CustomerList";
import styles from "./Customers.module.css";

export const metadata: Metadata = {
  title: "Khách hàng vận tải",
  description: "CRM khách hàng cá nhân và doanh nghiệp với lịch sử giao dịch, mức độ hài lòng và rủi ro.",
};

export default async function CustomersPage() {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const customers = await listCustomerProfiles();
  return (
    <PortalShell
      activePath="/khach-hang"
      eyebrow="Hồ sơ khách hàng"
      title="Khách hàng"
      subtitle="Quản lý hồ sơ và theo dõi giao dịch của khách hàng."
      headerActions={<Link className={styles.primary} href="/khach-hang/them"><span aria-hidden="true">＋</span> Thêm khách hàng</Link>}
    >
      <CustomerList customers={customers} />
    </PortalShell>
  );
}
