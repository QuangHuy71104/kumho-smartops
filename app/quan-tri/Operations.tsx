import type { ReactNode } from "react";
import records from "../_components/PortalRecords.module.css";
import form from "../ve-xe/lich-chay/timetable.module.css";
import styles from "./operations.module.css";

export type Query = { loi?: string; luu?: string };
export function Result({ query }: { query: Query }) {
  return query.loi ? (
    <div role="alert" className={form.error}>
      {query.loi === "1" ? "Kiểm tra các trường bắt buộc và định dạng đã nhập." : query.loi.slice(0, 200)}
    </div>
  ) : query.luu ? (
    <div role="status" className={form.success}>
      Đã lưu thay đổi.
    </div>
  ) : null;
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={records.panel + " " + records.detail + " " + styles.panel}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function Grid({ names, rows }: { names: string[]; rows: ReactNode[][] }) {
  return rows.length ? (
    <div className={styles.wrap}>
      <table>
        <thead>
          <tr>
            {names.map((n) => (
              <th key={n}>{n}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className={records.empty}>Chưa có dữ liệu.</p>
  );
}
export function Select({
  name,
  label,
  options,
  value,
  optional = false,
}: {
  name: string;
  label: string;
  options: readonly (string | { id: string; name: string })[];
  value?: string;
  optional?: boolean;
}) {
  return (
    <label>
      {label}
      <select name={name} required={!optional} defaultValue={value ?? ""}>
        <option value="">{optional ? "Không chọn" : "Chọn " + label.toLocaleLowerCase("vi")}</option>
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o}>{o}</option>
          ) : (
            <option value={o.id} key={o.id}>
              {o.name}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
export function Fields({
  children,
  save,
  button,
  hidden = {},
}: {
  children?: ReactNode;
  save: (form: FormData) => Promise<void>;
  button: string;
  hidden?: Record<string, string>;
}) {
  return (
    <form action={save} className={form.form}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <div>
        <button type="submit">{button}</button>
      </div>
    </form>
  );
}
