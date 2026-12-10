"use client";

import { useMemo, useState } from "react";
import PortalPageLink from "../../_components/PortalPageLink";
import tableStyles from "../../_components/PortalRecords.module.css";
import { availabilityOptions, filterDrivers, shiftOptions } from "../_lib/drivers";
import type { Driver, DriverAvailability } from "../_lib/drivers";
import type { DriverCompliance } from "../_lib/compliance";
import styles from "../page.module.css";

const availabilityClass: Record<DriverAvailability, string> = {
  "Sẵn sàng": styles.available,
  "Đang làm việc": styles.working,
  "Nghỉ phép": styles.leave,
  "Chờ xác minh": styles.review,
};

export default function DriversDashboard({ drivers }: { drivers: (Driver & { score: DriverCompliance })[] }) {
  const [search, setSearch] = useState("");
  const [availability, setAvailability] = useState("Tất cả");
  const [shift, setShift] = useState("Tất cả");

  const filteredDrivers = useMemo(
    () => filterDrivers(drivers, search, availability, shift),
    [availability, drivers, search, shift],
  );
  const driverSummary = {
    total: drivers.length,
    ready: drivers.filter((driver) => driver.availability === "Sẵn sàng").length,
    working: drivers.filter((driver) => driver.availability === "Đang làm việc").length,
    review: drivers.filter((driver) => driver.availability === "Chờ xác minh").length,
  };

  function resetFilters() {
    setSearch("");
    setAvailability("Tất cả");
    setShift("Tất cả");
  }

  return (
    <div className={styles.page}>
      <section className={styles.metrics} aria-label="Chỉ số tài xế">
        <article><span>TX</span><div><p>Tổng tài xế</p><strong>{driverSummary.total}</strong><small>Hồ sơ trong hệ thống</small></div></article>
        <article><span className={styles.green}>✓</span><div><p>Sẵn sàng nhận ca</p><strong>{driverSummary.ready}</strong><small>Có thể phân công ngay</small></div></article>
        <article><span className={styles.blue}>→</span><div><p>Đang làm việc</p><strong>{driverSummary.working}</strong><small>Trên chuyến hoặc lệnh hàng</small></div></article>
        <article><span className={styles.amber}>HS</span><div><p>Chờ xác minh</p><strong>{driverSummary.review}</strong><small>Không tự động phân công</small></div></article>
      </section>

        <section className={styles.directory} aria-labelledby="driver-list-title">
          <div className={styles.sectionHeading}><div><span>Danh bạ vận hành</span><h2 id="driver-list-title">Tài xế & khả năng sẵn sàng</h2><p>Tìm kiếm theo mã nhân viên, công việc, xe hoặc bãi xe.</p></div><b role="status" aria-live="polite">{filteredDrivers.length} kết quả</b></div>
          <div className={styles.filters} role="search" aria-label="Tìm và lọc tài xế">
            <label className={styles.searchField} htmlFor="driver-search"><span aria-hidden="true">⌕</span><span className={styles.srOnly}>Tìm tài xế</span><input id="driver-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Mã, công việc, biển số xe..." /></label>
            <label><span className={styles.srOnly}>Khả năng sẵn sàng</span><select value={availability} onChange={(event) => setAvailability(event.target.value)}><option>Tất cả</option>{availabilityOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label><span className={styles.srOnly}>Ca làm</span><select value={shift} onChange={(event) => setShift(event.target.value)}><option>Tất cả</option>{shiftOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
            <button type="button" onClick={resetFilters}>Đặt lại</button>
          </div>
          {filteredDrivers.length > 0 && <div className={tableStyles.tableWrap}>
            <table className={tableStyles.table} aria-labelledby="driver-list-title">
              <thead><tr>{["Tài xế", "Ca làm", "Phân công", "Trạng thái", "Tuân thủ", "Thao tác"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{filteredDrivers.map((driver) => <tr key={driver.id}>
                <td><strong>{driver.name}</strong><small>{driver.id}</small><small className={tableStyles.mobileInfo}>{driver.shift} · {driver.availability}</small></td>
                <td>{driver.shift}<small>{driver.shiftWindow}</small></td>
                <td>{driver.assignment}<small>{driver.vehicle}</small></td>
                <td><span className={`${styles.availability} ${availabilityClass[driver.availability]}`}>{driver.availability}</span></td>
                <td>{driver.score.total === null ? <>
                  <strong>Chưa đủ dữ liệu</strong><small>Giấy tờ {driver.score.documentPoints}/50</small>
                </> : <>
                  <strong>{driver.score.total}/100</strong><small>Đã chấm {driver.score.marked}/{driver.score.marked + driver.score.pending} ca</small>
                </>}</td>
                <td><PortalPageLink href={`/tai-xe/${driver.id}`} label={`Xem thêm tài xế ${driver.name}`}>Xem thêm</PortalPageLink></td>
              </tr>)}</tbody>
            </table>
          </div>}
          {filteredDrivers.length === 0 ? <div className={styles.empty} role="status"><strong>Không có tài xế phù hợp</strong><p>Thử đổi điều kiện tìm kiếm.</p><button type="button" onClick={resetFilters}>Xóa bộ lọc</button></div> : null}
        </section>

    </div>
  );
}
