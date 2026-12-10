import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCustomerProfile } from "../../../../lib/server/db/customer-crm";
import { getCurrentAppUser } from "../../../../lib/supabase/server";
import PortalShell from "../../../_components/PortalShell";
import CustomerProfileForm from "../../_components/CustomerProfileForm";

export const metadata: Metadata = { title: "Chỉnh sửa khách hàng" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { id } = await params;
  const customer = await getCustomerProfile(id);
  if (!customer) notFound();
  if (customer.source === "google") redirect(`/khach-hang/${id}`);
  const { displayName, type, email, phone, address, owner, servicePreference, tags, note } = customer;

  return (
    <PortalShell activePath="/khach-hang" eyebrow="Hồ sơ khách hàng" title="Chỉnh sửa khách hàng" subtitle={displayName}>
      <CustomerProfileForm id={id} customer={{ displayName, type, email, phone, address, owner, servicePreference, tags, note }} />
    </PortalShell>
  );
}
