"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { normalizeBookingPhone } from "../../../lib/customer-orders";
import { formatContactPhone, validPassengerPhone } from "../../../lib/passenger-contact";
import { CUSTOMER_SEGMENTS, CUSTOMER_TYPES } from "../_lib/customer-data";
import { CRM_RISKS, type CustomerListItem } from "../_lib/customer-insights";
import styles from "../Customers.module.css";

const score = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const names = new Intl.Collator("vi-VN", { sensitivity: "accent" });
const pageSize = 25;

function searchable(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{Mark}/gu, "").replaceAll("đ", "d");
}

export default function CustomerList({ customers }: { customers: CustomerListItem[] }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [segment, setSegment] = useState("");
  const [risk, setRisk] = useState("");
  const [page, setPage] = useState(1);
  const sortedCustomers = useMemo(() => [...customers].sort((left, right) =>
    names.compare(left.displayName, right.displayName) || left.id.localeCompare(right.id)), [customers]);
  const query = searchable(search.trim());
  const phoneQuery = validPassengerPhone(search) ? normalizeBookingPhone(search) : "";
  const visible = sortedCustomers.filter((customer) => (!type || customer.type === type)
    && (!segment || customer.segment === segment) && (!risk || customer.risk === risk)
    && (searchable([customer.displayName, customer.id, customer.email, customer.phone, customer.owner,
      ...customer.phoneHistory.map(({ phone }) => phone)].join(" ")).includes(query) ||
      !!phoneQuery && (customer.phone === phoneQuery || customer.phoneHistory.some(({ phone }) => phone === phoneQuery))));
  const replies = customers.reduce((total, item) => total + item.feedbackCount, 0);
  const satisfaction = replies ? customers.reduce((total, item) => total + item.feedbackTotal, 0) / replies : null;
  const totalPages = Math.ceil(visible.length / pageSize);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  const shown = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className={styles.module}>
      <section className={styles.metrics} aria-label="Tổng quan khách hàng">
        <article><span>Tổng hồ sơ</span><strong>{customers.length}</strong></article>
        <article><span>Khách hàng chiến lược</span><strong>{customers.filter(({ segment }) => segment === "Chiến lược").length}</strong></article>
        <article><span>Rủi ro cao</span><strong>{customers.filter(({ risk }) => risk === "Cao").length}</strong></article>
        <article><span>Hài lòng trong 90 ngày</span><strong>{satisfaction === null ? "Chưa có phản hồi" : `${score.format(satisfaction)}/5`}</strong>{replies > 0 && <small>{replies} phản hồi</small>}</article>
      </section>

      <section className={styles.panel} aria-labelledby="danh-sach-khach-hang">
        <header className={styles.panelHead}>
          <h2 id="danh-sach-khach-hang">Danh sách khách hàng</h2>
          <p aria-live="polite">{visible.length} / {customers.length} hồ sơ</p>
        </header>
        <div className={styles.filters} onChange={() => setPage(1)}>
          <label>Tìm khách hàng<input type="search" placeholder="Số điện thoại hiện tại hoặc số cũ, tên, email" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label>Loại khách hàng<select value={type} onChange={(event) => setType(event.target.value)}><option value="">Tất cả</option>{CUSTOMER_TYPES.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Phân khúc<select value={segment} onChange={(event) => setSegment(event.target.value)}><option value="">Tất cả</option>{CUSTOMER_SEGMENTS.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Rủi ro<select value={risk} onChange={(event) => setRisk(event.target.value)}><option value="">Tất cả</option>{CRM_RISKS.map((value) => <option key={value}>{value}</option>)}</select></label>
        </div>
        {visible.length ? (<>
          <div className={styles.tableWrap}>
            <table aria-labelledby="danh-sach-khach-hang" className={styles.customerTable}>
              <thead><tr>
                <th scope="col" aria-sort="ascending">Khách hàng</th>
                {["Liên hệ", "Phân khúc", "Rủi ro", "Hài lòng", "Thao tác"].map((label) => <th key={label} scope="col">{label}</th>)}
              </tr></thead>
              <tbody>
                {shown.map((customer) => (
                  <tr key={customer.id}>
                    <td><strong>{customer.displayName}</strong><small>{customer.id} · {customer.id.startsWith("KH-DEMO-") ? "Hồ sơ mẫu" : customer.source === "google" ? "Google" : customer.type}</small>
                      <span className={styles.mobileInfo}><span className={styles.badge}>{customer.segment}</span><span className={styles.badge} data-status={customer.risk}>Rủi ro {customer.risk.toLowerCase()}</span></span>
                    </td>
                    <td>{formatContactPhone(customer.phone) || customer.email || "Chưa cập nhật"}{customer.phone && customer.email && <small>{customer.email}</small>}</td>
                    <td><span className={styles.badge}>{customer.segment}</span></td>
                    <td><span className={styles.badge} data-status={customer.risk}>{customer.risk}</span></td>
                    <td>{customer.satisfaction === null ? "Chưa có phản hồi" : `${score.format(customer.satisfaction)}/5`}</td>
                    <td><Link className={styles.detailLink} href={`/khach-hang/${customer.id}`} aria-label={`Xem thêm về ${customer.displayName}`}>Xem thêm <span aria-hidden="true">→</span></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && <nav className={styles.pagination} aria-label="Phân trang khách hàng">
            <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trang trước</button>
            <span aria-live="polite">Trang {currentPage}/{totalPages}</span>
            <button disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Trang sau</button>
          </nav>}
        </>
        ) : <p className={styles.empty}>{customers.length ? "Không có khách hàng phù hợp với bộ lọc." : "Chưa có hồ sơ. Bấm Thêm khách hàng để tạo hồ sơ đầu tiên."}</p>}
      </section>
    </div>
  );
}
