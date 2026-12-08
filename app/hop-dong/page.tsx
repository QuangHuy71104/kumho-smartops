import type { Metadata } from "next";
import PortalPageLink from "../_components/PortalPageLink";
import PortalShell from "../_components/PortalShell";
import ContractPipelineClient from "./_components/ContractPipelineClient";

export const metadata: Metadata = {
  title: "Hợp đồng thuê xe",
  description: "Quy trình tiếp nhận nhu cầu đoàn, lập báo giá và theo dõi hợp đồng thuê xe.",
};

export default function VehicleContractsPage() {
  return (
    <PortalShell
      activePath="/hop-dong"
      eyebrow="Kinh doanh hợp đồng"
      title="Hợp đồng xe"
      subtitle="Nhu cầu · Phương án xe · Báo giá"
      headerActions={<PortalPageLink href="/hop-dong/them" primary>+ Yêu cầu báo giá</PortalPageLink>}
    >
      <ContractPipelineClient />
    </PortalShell>
  );
}
