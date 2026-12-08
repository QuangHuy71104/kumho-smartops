import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import WorkCenterClient from "../_components/WorkCenterClient";

export const metadata: Metadata = { title: "Chi tiết công việc" };

export default async function WorkDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PortalRecordPage activePath="/cong-viec" title="Chi tiết công việc">
    <WorkCenterClient itemId={id} />
  </PortalRecordPage>;
}
