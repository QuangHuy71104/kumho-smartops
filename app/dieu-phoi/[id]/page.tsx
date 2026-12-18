import {dispatchResources} from "../_lib/resources";
import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import DispatchBoard from "../_components/DispatchBoard";

export const metadata: Metadata = { title: "Chi tiết lệnh điều phối" };

export default async function DispatchTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PortalRecordPage activePath="/dieu-phoi" title="Chi tiết lệnh điều phối">
    <DispatchBoard resources={await dispatchResources()} taskId={id} />
  </PortalRecordPage>;
}
