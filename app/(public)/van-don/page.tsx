import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import { customerPhoneInput } from "../../../lib/server/http/passenger-booking-input";
import { parcelStages } from "../../../lib/transport-rules";
import { formatCurrency } from "../../tai-chinh/_lib/finance";
import ui from "../hanh-trinh/service.module.css";
import Lookup from "./Lookup";

async function lookup(_: string, form: FormData) {
  "use server";
  const phone = customerPhoneInput.safeParse(form.get("phone"));
  const code = String(form.get("code")).trim().toUpperCase();
  const missing = "Không tìm thấy vận đơn phù hợp. Vui lòng kiểm tra mã và số điện thoại.";
  if (!phone.success || !/^VD-[A-F0-9]{16}$/.test(code)) return missing;
  const {
    rows: [item],
  } = await getWorkspacePool().query(
    "SELECT stage,weight,charge,cod FROM public.parcel_waybills WHERE code=$1 AND $2 IN (recipient_phone,sender_phone)",
    [code, phone.data],
  );
  if (!item) return missing;
  return [
    code,
    parcelStages[item.stage],
    item.weight + " kg",
    "Cước " + formatCurrency(+item.charge),
    "Thu hộ " + formatCurrency(+item.cod),
  ].join(" · ");
}
export default function Tracking() {
  return (
    <div className={ui.page}>
      <h1>Tra cứu vận đơn</h1>
      <Lookup lookup={lookup} />
    </div>
  );
}
