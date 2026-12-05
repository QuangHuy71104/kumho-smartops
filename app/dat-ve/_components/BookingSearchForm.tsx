"use client";

import { translator } from "../../(public)/_lib/language";
import { usePublicLanguage } from "../../(public)/_components/PublicPreferences";
import type { FormEvent } from "react";
import type { TicketRoute } from "../../ve-xe/_lib/ticket-data";
import type { BookingSearch } from "../_lib/booking-search";
import BookingRouteFields from "./BookingRouteFields";
import styles from "../customer-booking.module.css";

export default function BookingSearchForm({ routes, search, today, pending, onSearch }: {
  routes: TicketRoute[];
  search: BookingSearch;
  today: string;
  pending: boolean;
  onSearch: (search: BookingSearch) => void;
}) {
  const t = translator(usePublicLanguage());
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const routeId = String(fields.get("tuyen") ?? "");
    const date = String(fields.get("ngay") ?? "");
    if (routeId && date) onSearch({ routeId, date });
  }

  return <form className={styles.searchForm} onSubmit={submit}>
    <BookingRouteFields routes={routes} initialRouteId={search.routeId} />
    <label><span>{t("Ngày đi")}</span><input name="ngay" type="date" min={today} defaultValue={search.date} required /></label>
    <button className={styles.action} type="submit" disabled={!routes.length || pending}>{pending ? t("Đang tìm…") : t("Tìm chuyến xe")}</button>
  </form>;
}
