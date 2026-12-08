import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import ContractPipelineClient from "../_components/ContractPipelineClient";

export const metadata: Metadata = { title: "Tạo yêu cầu báo giá" };

export default function NewContractPage() {
  return <PortalRecordPage activePath="/hop-dong" title="Tạo yêu cầu báo giá">
    <ContractPipelineClient create />
  </PortalRecordPage>;
}
