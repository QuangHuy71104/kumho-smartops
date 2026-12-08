import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import WorkCenterClient from "../_components/WorkCenterClient";

export const metadata: Metadata = { title: "Tạo công việc" };

export default function CreateWorkPage() {
  return <PortalRecordPage activePath="/cong-viec" title="Tạo công việc">
    <WorkCenterClient create />
  </PortalRecordPage>;
}
