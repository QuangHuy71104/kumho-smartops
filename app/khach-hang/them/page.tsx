import type { Metadata } from "next";
import PortalShell from "../../_components/PortalShell";
import CustomerProfileForm from "../_components/CustomerProfileForm";

export const metadata: Metadata = { title: "Thêm khách hàng" };

export default function NewCustomerPage() {
  return (
    <PortalShell activePath="/khach-hang" eyebrow="Hồ sơ khách hàng" title="Thêm khách hàng">
      <CustomerProfileForm />
    </PortalShell>
  );
}
