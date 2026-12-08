import type { Metadata } from "next";
import PortalRecordPage from "../../_components/PortalRecordPage";
import OrderWorkspace from "../_components/OrderWorkspace";
import PilotOrderWorkspace from "../_components/PilotOrderWorkspace";

export const metadata: Metadata = { title: "Tạo đơn vận tải" };

export default function NewTransportOrderPage() {
  return <PortalRecordPage activePath="/don-hang" title="Tạo đơn vận tải">
    {process.env.KSOPS_MODE === "pilot" ? <PilotOrderWorkspace create /> : <OrderWorkspace create />}
  </PortalRecordPage>;
}
