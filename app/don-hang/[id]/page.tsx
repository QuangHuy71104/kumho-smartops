import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import OrderWorkspace from "../_components/OrderWorkspace";
import PilotOrderWorkspace from "../_components/PilotOrderWorkspace";

export const metadata: Metadata = { title: "Chi tiết đơn vận tải" };

export default async function TransportOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PortalRecordPage activePath="/don-hang" title="Chi tiết đơn vận tải">
    {process.env.KSOPS_MODE === "pilot" ? <PilotOrderWorkspace orderId={id} /> : <OrderWorkspace orderId={id} />}
  </PortalRecordPage>;
}
