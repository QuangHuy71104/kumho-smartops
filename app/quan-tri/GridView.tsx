"use client";

import { useId, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import styles from "./operations.module.css";

export function SaveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending}>
      {pending ? "Đang lưu…" : label}
    </button>
  );
}
function fold(value: string) {
  return value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
}
export default function GridView({
  names,
  rows,
  searchable,
}: {
  names: string[];
  rows: ReactNode[][];
  searchable: string[];
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const id = useId();
  const terms = fold(query).split(/\s+/);
  const matches = rows
    .map((_, i) => i)
    .filter((i) => {
      const label = fold(searchable[i]);
      return terms.every((term) => label.includes(term));
    });
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const current = Math.min(page, pages);
  const offset = (current - 1) * size;
  return (
    <div className={styles.data}>
      {rows.length > 5 && (
        <div className={styles.tools}>
          <label>
            Tìm trong bảng
            <input
              type="search"
              aria-controls={id}
              placeholder="Tên, mã, trạng thái…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Số dòng
            <select
              value={size}
              onChange={(e) => {
                setSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {[10, 25, 50].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <span role="status">
            {matches.length ? offset + 1 : 0}–{Math.min(offset + size, matches.length)} / {matches.length} kết quả
          </span>
        </div>
      )}
      <div className={styles.wrap} id={id}>
        {matches.length ? (
          <table>
            <thead>
              <tr>
                {names.map((n, i) => (
                  <th scope="col" key={i}>
                    {n || "Thao tác"}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matches.slice(offset, offset + size).map((i) => (
                <tr key={i}>
                  {rows[i].map((v, j) => (
                    <td key={j} data-label={names[j] || "Thao tác"}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>
            Không tìm thấy kết quả.{" "}
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setPage(1);
              }}
            >
              Xóa tìm kiếm
            </button>
          </p>
        )}
      </div>
      {pages > 1 && (
        <nav aria-label="Phân trang" className={styles.paging}>
          <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)}>
            ← Trước
          </button>
          <span>
            Trang {current} / {pages}
          </span>
          <button type="button" disabled={current >= pages} onClick={() => setPage(current + 1)}>
            Sau →
          </button>
        </nav>
      )}
    </div>
  );
}
