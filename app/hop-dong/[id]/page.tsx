import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PortalRecordPage from "../../_components/PortalRecordPage";
import ContractPipelineClient from "../_components/ContractPipelineClient";
import { decodeContractPathId } from "../_lib/contract-data";

export const metadata: Metadata = { title: "Chi tiết yêu cầu thuê xe" };

export default async function ContractRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const requestId = decodeContractPathId(id);
  if (!requestId) notFound();
  return <PortalRecordPage activePath="/hop-dong" title="Chi tiết yêu cầu thuê xe">
    <ContractPipelineClient requestId={requestId} />
  </PortalRecordPage>;
}
