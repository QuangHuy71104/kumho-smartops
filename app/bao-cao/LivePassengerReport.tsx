import TicketSales from "./TicketSales";
import Link from "next/link";
import { bookingPath } from "../../lib/booking-demo-path";
import { readTicketSales, readPassengerReport, reportDays, type PassengerReportRow } from "../../lib/server/db/passenger-report";
import { formatDemoPrice, formatTravelDate } from "../ve-xe/_lib/ticket-data";
import records from "../_components/PortalRecords.module.css";
import styles from "./Reports.module.css";

function totals(rows: PassengerReportRow[]) {
  return rows.reduce((sum, row) => ({
    trips: sum.trips + row.trips, sold: sum.sold + row.sold, capacity: sum.capacity + row.capacity,
    boarded: sum.boarded + row.boarded, gross: sum.gross + Number(row.gross), refunded: sum.refunded + Number(row.refunded),
  }), { trips: 0, sold: 0, capacity: 0, boarded: 0, gross: 0, refunded: 0 });
}

export default async function LivePassengerReport({ view = "summary", initialPeriod }: {
  view?: "summary" | "performance" | "routes"; initialPeriod?: string;
}) {
  const days = reportDays(initialPeriod);
  const subpage = view === "performance" ? "/hieu-suat" : view === "routes" ? "/tuyen" : "";
  const rows = view === "performance" ? await readPassengerReport(days) : [];
  const summary = totals(rows);
  const percent = (sold: number, capacity: number) => capacity ? `${(sold / capacity * 100).toFixed(1)}%` : "—";
  const groups = new Map<string, PassengerReportRow[]>();
  for (const row of rows) {
    const key = row.day;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return <div className={styles.reports}>
    <div className={styles.toolbar}>
      <nav className={records.actions} aria-label="Kỳ báo cáo">
        {[7, 30, 90].map((period) => <Link key={period} className={records.link} aria-current={days === period ? "page" : undefined}
          href={`/bao-cao${subpage}?ky=${period}`}>{period} ngày</Link>)}
      </nav>
      <a href={bookingPath(`/api/manager/passenger-report?ky=${days}&loai=dat-ve`)}>Tải CSV đặt vé</a>
    </div>
    <form action={bookingPath("/api/manager/export")} className={styles.exports}>
      <input type="hidden" name="ky" value={days}/>
      <label>Báo cáo · {days} ngày<select name="loai" defaultValue={view === "performance" ? "doanh-thu" : "dat-ve"}><option value="dat-ve">Vé theo ngày đặt</option><option value="doanh-thu">Doanh thu theo ngày chạy</option><option value="chi-phi">Chi phí theo chuyến</option><option value="doi-soat">Đối soát chuyến</option></select></label>
      <button name="tep" value="xlsx">Tải Excel</button><button name="tep" value="pdf">Tải PDF</button>
    </form>
    <nav className={records.actions} aria-label="Nhóm báo cáo">
      <Link className={records.link} href={`/bao-cao?ky=${days}`}>Theo ngày đặt</Link>
      <Link className={records.link} href={`/bao-cao/tuyen?ky=${days}`}>Theo tuyến</Link>
      <Link className={records.link} href={`/bao-cao/hieu-suat?ky=${days}`}>Theo ngày chạy</Link>
    </nav>
    {view !== "performance" ? <TicketSales data={await readTicketSales(days)} view={view} /> : <>
    <div className={styles.toolbar}>
      <h2 className={styles.salesTitle}>Khai thác theo ngày chạy · {days} ngày qua</h2>
      <a href={bookingPath(`/api/manager/passenger-report?ky=${days}`)}>Tải CSV ngày chạy</a>
    </div>
    <p>Gồm các chuyến đã công bố và chuyến cũ còn giao dịch vé đến hết hôm nay. Giao dịch VNPay Sandbox được theo dõi trong báo cáo theo ngày đặt.</p>
    <section className={styles.metricGrid} aria-label="Chỉ số vé">
      <article><span>Đã thu</span><strong>{formatDemoPrice(summary.gross)}</strong></article>
      <article><span>Đã hoàn</span><strong>{formatDemoPrice(summary.refunded)}</strong></article>
      <article><span>Thu sau hoàn</span><strong>{formatDemoPrice(summary.gross - summary.refunded)}</strong></article>
      <article><span>Tỷ lệ lấp đầy trả tiền</span><strong>{percent(summary.sold, summary.capacity)}</strong><small>{summary.sold}/{summary.capacity} chỗ</small></article>
    </section>
    <section className={records.panel}>
      {rows.length ? <div className={records.tableWrap}><table className={records.table}>
        <thead><tr><th>Ngày chạy</th><th>Chuyến</th><th>Đã trả tiền</th><th>Đã lên xe</th>
          <th>Tỷ lệ lấp đầy</th><th>Thu sau hoàn</th></tr></thead>
        <tbody>{[...groups].map(([key, entries]) => {
          const row = totals(entries);
          return <tr key={key}><td>{formatTravelDate(key)}</td><td>{row.trips}</td><td>{row.sold}</td><td>{row.boarded}</td>
            <td>{percent(row.sold, row.capacity)}</td><td>{formatDemoPrice(row.gross - row.refunded)}</td></tr>;
        })}</tbody>
      </table></div> : <p className={records.empty}>Kỳ này chưa có lịch chạy đã công bố.</p>}
    </section>
    </>}
  </div>;
}
