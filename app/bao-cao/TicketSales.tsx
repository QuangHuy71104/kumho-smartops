import Link from "next/link";
import { readTicketSales } from "../../lib/server/db/passenger-report";
import { summarizeSales, type TicketSale } from "../../lib/ticket-sales";
import { formatDemoPrice as money, formatTravelDate } from "../ve-xe/_lib/ticket-data";
import records from "../_components/PortalRecords.module.css";
import styles from "./Reports.module.css";

type Sales = Awaited<ReturnType<typeof readTicketSales>>;

export function SalesSummary({ rows, sandbox }: { rows: TicketSale[]; sandbox: boolean }) {
  const summary = summarizeSales(rows);
  const inactive = rows.filter(row => row.status === "Đã hủy" || row.status === "Hết hạn").length;
  return <section aria-label={sandbox ? "VNPay Sandbox" : "Vé vận hành"} className={styles.metricGrid}>
    <article><span>{sandbox ? "Đơn VNPay Sandbox" : "Đơn tại quầy và các kênh khác"}</span>
      <strong>{summary.orders}</strong><small>{summary.sold} chỗ đã thanh toán · {inactive} vé hủy hoặc hết hạn</small></article>
    <article><span>Chờ thanh toán</span><strong>{money(summary.due)}</strong><small>{summary.waiting} chỗ đang giữ</small></article>
    <article><span>{sandbox ? "Thanh toán thành công" : "Đã thu"}</span><strong>{money(summary.gross)}</strong>
      <small>Đã hoàn {money(summary.refunded)}</small></article>
    <article><span>{sandbox ? "Sau hoàn · Sandbox" : "Thu sau hoàn"}</span><strong>{money(summary.net)}</strong>
      <small>{sandbox ? "Tách khỏi dòng tiền thực thu" : "Theo ngày đặt vé"}</small></article>
  </section>;
}

export default function TicketSales({ data, view }: { data: Sales; view: "finance" | "summary" | "routes" }) {
  const { rows, start, end, includeOnline, unavailable } = data;
  const byRoute = view === "routes";
  const groups = Map.groupBy(rows, row => JSON.stringify([byRoute ? row.route : row.day, row.sandbox]));
  return <section className={styles.reports}>
    <div className={styles.toolbar}>
      <h2 className={styles.salesTitle}>Vé đặt từ {formatTravelDate(start)} đến {formatTravelDate(end)}</h2>
      <Link className={records.link} href="/ve-xe/danh-sach">Danh sách vé</Link>
    </div>
    {unavailable && <p role="alert">Chưa tải được vé VNPay Sandbox. Số liệu hiện chỉ gồm các kênh còn lại. Hãy tải lại trang để đối chiếu.</p>}
    <SalesSummary rows={rows.filter(row => !row.sandbox)} sandbox={false} />
    {includeOnline && !unavailable && <SalesSummary rows={rows.filter(row => row.sandbox)} sandbox />}
    <section className={records.panel}>
      <h3>{view === "finance" ? "Giao dịch đặt vé gần đây" : byRoute ? "Vé đặt theo tuyến" : "Vé theo ngày đặt"}</h3>
      <p>Mỗi đơn có thể gồm nhiều chuyến và nhiều ghế. Vé hủy hoặc hết hạn vẫn có trong lịch sử đơn. Tiền chờ thu chỉ tính các chỗ còn hiệu lực.</p>
      {!rows.length ? <p>{unavailable ? "Đang thiếu dữ liệu VNPay." : "Chưa có đơn trong kỳ này."}</p> :
        <div className={records.tableWrap}>
          {view === "finance" ? <table className={records.table}>
            <thead><tr><th>Ngày đặt</th><th>Mã vé</th><th>Tuyến và ngày đi</th><th>Thanh toán</th><th>Trạng thái</th><th>Giá vé</th></tr></thead>
            <tbody>{rows.slice(0, 15).map(row => <tr key={row.id}>
              <td>{formatTravelDate(row.day)}</td>
              <td><Link href={"/ve-xe/danh-sach/" + encodeURIComponent(row.id) + (row.sandbox ? "?nguon=vnpay" : "")}>{row.id}</Link></td>
              <td>{row.route}<small>{formatTravelDate(row.travelDay)} · {row.seats} chỗ</small></td>
              <td>{row.method}<small>{row.channel}</small></td><td>{row.status}</td><td>{money(row.amount)}</td>
            </tr>)}</tbody>
          </table> : <table className={records.table}>
            <thead><tr><th>{byRoute ? "Tuyến" : "Ngày đặt"}</th><th>Nguồn</th><th>Đơn</th><th>Chỗ đã trả</th><th>Chờ thu</th><th>Đã trả</th><th>Đã hoàn</th><th>Sau hoàn</th></tr></thead>
            <tbody>{Array.from(groups, ([key, entries]) => {
              const first = entries[0];
              const sum = summarizeSales(entries);
              return <tr key={key}>
                <td>{byRoute ? first.route : formatTravelDate(first.day)}</td><td>{first.sandbox ? "VNPay Sandbox" : "Vận hành"}</td>
                <td>{sum.orders}</td><td>{sum.sold}</td><td>{money(sum.due)}</td>
                <td>{money(sum.gross)}</td><td>{money(sum.refunded)}</td><td>{money(sum.net)}</td>
              </tr>;
            })}</tbody>
          </table>}
        </div>}
    </section>
  </section>;
}
