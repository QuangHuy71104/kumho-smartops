import Link from "next/link";
import { formatContactPhone } from "../../../lib/passenger-contact";
import { formatDemoPrice, formatTravelDate } from "../_lib/ticket-data";
import { listDemoWebBookings } from "../../../lib/server/db/demo-web-bookings";
import styles from "../../_components/PortalRecords.module.css";

export default async function DemoBookingActivity() {
  const { items, todayCount } = await listDemoWebBookings();
  return <section className={styles.panel} aria-labelledby="demo-web-bookings-title">
    <header className={styles.panelHeader}>
      <div><h2 id="demo-web-bookings-title">Hoạt động đặt vé online mẫu</h2>
        <p>{todayCount} lượt hôm nay · Dữ liệu trình diễn không giữ chỗ hoặc thu tiền.</p></div>
    </header>
    {items.length ? <details open>
      <summary>{items.length} lượt gần nhất</summary>
      <div className={styles.tableWrap}>
        <table className={styles.table} aria-labelledby="demo-web-bookings-title">
          <thead><tr>{["Hành khách", "Đặt lúc", "Hành trình", "Trạng thái mẫu"].map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
          <tbody>{items.map((item) => <tr key={item.id}>
            <td><Link href={`/khach-hang/${item.customerId}`}>{item.customerName}</Link><small>{formatContactPhone(item.customerPhone)}</small></td>
            <td>{item.placed}<small>{item.id}</small></td>
            <td>{item.route}<small>{formatTravelDate(item.date)} · {item.departure} · {item.passengerCount} khách</small></td>
            <td>{item.status}<small>{formatDemoPrice(Number(item.amount))}</small></td>
          </tr>)}</tbody>
        </table>
      </div>
    </details> : <p className={styles.empty}>Chưa có lượt đặt vé mẫu.</p>}
  </section>;
}
