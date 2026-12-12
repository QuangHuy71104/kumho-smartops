import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readTicketCatalog } from "../../../lib/server/db/relational-workspace-state";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import { operatingDate } from "../../_lib/operating-time";
import PortalRecordPage from "../../_components/PortalRecordPage";
import PortalPageLink from "../../_components/PortalPageLink";
import records from "../../_components/PortalRecords.module.css";

export const metadata: Metadata = { title: "Chi tiết trong ca" };

export default async function ShiftOverviewPage() {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { trips, routes } = await readTicketCatalog();
  const today = operatingDate();
  const todaysTrips = trips.filter((trip) => trip.date === today);
  return <PortalRecordPage activePath="/quan-tri" title="Lịch chạy còn lại hôm nay"
    actions={<PortalPageLink href="/tai-xe/ca-lam">Lịch ca tài xế</PortalPageLink>}>
    <section className={records.panel}>
      {todaysTrips.length ? <div className={records.tableWrap}><table className={records.table}>
        <thead><tr><th>Giờ đi</th><th>Tuyến</th><th>Xe</th><th>Chỗ đã giữ</th><th>Thao tác</th></tr></thead>
        <tbody>{todaysTrips.map((trip) => {
          const route = routes.find((item) => item.id === trip.routeId);
          return <tr key={trip.id}><td>{trip.departure}</td><td>{route && `${route.origin} → ${route.destination}`}</td>
            <td>{trip.vehicle}</td><td>{trip.reservedSeats.length}/{trip.capacity}</td>
            <td><PortalPageLink href={`/ve-xe/lich-chay?chuyen=${trip.id}`}>Xem chuyến</PortalPageLink></td></tr>;
        })}</tbody>
      </table></div> : <p className={records.empty}>Hôm nay không còn chuyến đã công bố và đang mở lịch.</p>}
    </section>
  </PortalRecordPage>;
}
