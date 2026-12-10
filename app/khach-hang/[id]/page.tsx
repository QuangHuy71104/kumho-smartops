import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomerProfile } from "../../../lib/server/db/customer-crm";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import PortalShell from "../../_components/PortalShell";
import CustomerSurveyInvite from "../_components/CustomerSurveyInvite";
import ChangeCustomerPhone from "../_components/ChangeCustomerPhone";
import { formatContactPhone, phoneLink } from "../../../lib/passenger-contact";
import { formatCustomerValue } from "../_lib/customer-data";
import { CRM_RULES } from "../_lib/customer-insights";
import styles from "../Customers.module.css";

export const metadata: Metadata = { title: "Chi tiết khách hàng" };
const score = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });
const dateLabel = (date: string) => date.split("-").reverse().join("/");

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await getCurrentAppUser())?.role !== "manager") redirect("/quan-tri/dang-nhap");
  const { id } = await params;
  const customer = await getCustomerProfile(id);
  if (!customer) notFound();
  const { insights, transactions } = customer;
  const rules = CRM_RULES;
  const phoneHref = phoneLink(customer.phone);
  const gender = customer.gender === "male" ? "Nam" : customer.gender === "female" ? "Nữ"
    : customer.gender === "other" ? "Khác" : customer.gender === "undisclosed" ? "Không muốn cung cấp" : "";
  const fields = [
    ["Email", customer.email ? <a href={`mailto:${encodeURIComponent(customer.email).replace("%40", "@")}`}>{customer.email}</a> : ""],
    ["Số điện thoại hiện tại", phoneHref ? <a href={phoneHref}>{formatContactPhone(customer.phone)}</a> : customer.phone], ["Địa chỉ", customer.address],
    ...(customer.source === "google" ? [["Ngày sinh", customer.birthDate ? dateLabel(customer.birthDate) : ""], ["Giới tính", gender], ["Nghề nghiệp", customer.occupation]] : []),
    ["Phụ trách", customer.owner], ["Dịch vụ ưu tiên", customer.servicePreference],
    ["Hoạt động gần nhất", dateLabel(customer.lastActivity)],
  ];

  return (
    <PortalShell activePath="/khach-hang" eyebrow="Hồ sơ khách hàng" title={customer.displayName} subtitle={`${id} · ${customer.type} · ${id.startsWith("KH-DEMO-") ? "Hồ sơ mẫu" : customer.source === "google" ? "Tài khoản Google" : "Hồ sơ do nhân viên tạo"}`}
      headerActions={<div className={styles.actions}><Link className={styles.secondary} href="/khach-hang">← Danh sách</Link>{customer.source === "staff" &&
        <Link className={styles.primary} href={`/khach-hang/${id}/chinh-sua`}>Chỉnh sửa hồ sơ</Link>}</div>}>
      <div className={styles.module}>
        <section className={styles.metrics} aria-label="Chỉ số khách hàng">
          <article><span>Phân khúc</span><strong>{insights.segment}</strong><small>{insights.completedCount} giao dịch hoàn tất · {formatCustomerValue(insights.completedValue)} trong {rules.segmentDays} ngày</small></article>
          <article><span>Rủi ro</span><strong data-status={insights.risk}>{insights.risk}</strong><small>{insights.overdueCount} hóa đơn quá hạn · {insights.cancellations} đơn hủy trong {rules.riskDays} ngày</small></article>
          <article><span>Mức hài lòng</span><strong>{insights.satisfaction === null ? "Chưa có phản hồi" : `${score.format(insights.satisfaction)}/5`}</strong><small>{insights.feedbackCount} phản hồi trong {rules.riskDays} ngày</small></article>
        </section>

        <section className={`${styles.panel} ${styles.section}`} aria-labelledby="thong-tin-ho-so">
          <h2 id="thong-tin-ho-so">Thông tin hồ sơ</h2>
          {customer.source === "google" && <p className={styles.muted}>Khách cập nhật hồ sơ trên KumhoGo. Nhân viên có thể đổi số điện thoại sau khi xác nhận với khách.</p>}
          <dl className={styles.profileGrid}>{fields.map(([label, value]) => <div key={String(label)}><dt>{label}</dt><dd>{value || "Chưa cập nhật"}</dd></div>)}</dl>
          <ChangeCustomerPhone id={id} />
          {customer.phoneHistory.some(({ phone }) => phone !== customer.phone) && <div className={styles.phoneHistory}>
            <h3>Số điện thoại đã dùng</h3>
            <ul>{customer.phoneHistory.filter(({ phone }) => phone !== customer.phone).map(({ phone, addedDate }) => (
              <li key={phone}>{phone}<small>Đã lưu {dateLabel(addedDate)}</small></li>
            ))}</ul>
          </div>}
          {customer.tags.length > 0 && <ul className={styles.tags} aria-label="Thẻ hồ sơ">{customer.tags.map((tag) => <li key={tag} className={styles.badge}>{tag}</li>)}</ul>}
          {customer.note && <div className={styles.note}><h3>Ghi chú nội bộ</h3><p>{customer.note}</p></div>}
        </section>

        <details className={`${styles.panel} ${styles.section} ${styles.rules}`}>
          <summary>Cách tính chỉ số</summary>
          <div className={styles.rulesBody}>
            <article><h3>Phân khúc</h3><p>Trong {rules.segmentDays} ngày, khách đạt <b>Chiến lược</b> khi có từ {rules.strategicOrders} giao dịch hoàn tất và tổng giá trị từ {formatCustomerValue(rules.strategicValue)}. Khách có từ {rules.frequentOrders} giao dịch hoàn tất là <b>Thường xuyên</b> nếu chưa đạt mức Chiến lược. Hồ sơ có giao dịch dưới các ngưỡng trên là <b>Tiềm năng</b>. Hồ sơ chưa có giao dịch là <b>Mới</b>.</p></article>
            <article><h3>Rủi ro</h3><p>Mức <b>Cao</b> khi có hóa đơn quá hạn từ {rules.highOverdueDays} ngày, hoặc trong {rules.riskDays} ngày có ít nhất {rules.highCancelCount} đơn hủy chiếm từ {percent.format(rules.highCancelRate)}, hoặc điểm hài lòng dưới {rules.lowScore}/5 với ít nhất {rules.minimumLowScores} phản hồi. Mức <b>Theo dõi</b> khi có quá hạn, có đơn hủy gần đây hoặc điểm dưới {rules.watchScore}/5 mà chưa đạt mức Cao. Mức <b>Thấp</b> khi có dữ liệu và không có các tín hiệu trên.</p>
              <p className={styles.muted}>Hồ sơ này có {insights.cancellations}/{insights.recentOrderCount} giao dịch hủy trong {rules.riskDays} ngày{insights.recentOrderCount > 0 ? ` (${percent.format(insights.cancelRate)})` : ""} và {insights.overdueCount} hóa đơn chưa thanh toán đã quá hạn{insights.overdueDays > 0 ? ` (lâu nhất ${insights.overdueDays} ngày)` : ""}.</p></article>
            <article><h3>Mức hài lòng</h3><p>Điểm trung bình từ phản hồi của khách trong {rules.riskDays} ngày gần nhất, theo thang 1–5. Mỗi giao dịch hoàn tất nhận một phản hồi qua liên kết khảo sát.</p></article>
          </div>
        </details>

        <section className={styles.panel} aria-labelledby="lich-su-giao-dich">
          <header className={styles.panelHead}><h2 id="lich-su-giao-dich">Lịch sử giao dịch</h2><p>{transactions.length} giao dịch</p></header>
          {transactions.length ? <div className={styles.tableWrap}>
            <table className={styles.transactionTable} aria-labelledby="lich-su-giao-dich">
              <thead><tr>{["Giao dịch", "Ngày", "Giá trị", "Trạng thái", "Khảo sát"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{transactions.map((order) => <tr key={order.key}>
                <td><strong>{order.service}</strong><small>{order.id} · {order.route}</small></td>
                <td>{dateLabel(order.date)}</td><td>{formatCustomerValue(order.value)}</td>
                <td><span className={styles.badge} data-status={order.status}>{order.status}</span></td>
                <td>{order.rating !== null ? `${order.rating}/5` : order.status === "Hoàn tất" ? <CustomerSurveyInvite id={id} transaction={order.key} /> : "—"}</td>
              </tr>)}</tbody>
            </table>
          </div> : <p className={styles.empty}>Hồ sơ này chưa có giao dịch.</p>}
        </section>
      </div>
    </PortalShell>
  );
}
