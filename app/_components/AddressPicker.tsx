"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CircleMarker, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { bookingPath } from "../../lib/booking-demo-path";
import { mapPoint, type MapPoint } from "../../lib/passenger-contact";
import styles from "./AddressPicker.module.css";

export type AddressSelection = { address: string; point: MapPoint | null };
type Location = MapPoint & { label: string };
const initialCenter: MapPoint = { lat: 10.78644, lng: 106.70472 };

function AddressMap({ point, onPick, t }: { point: MapPoint | null; onPick: (point: MapPoint) => void; t: (text: string) => string }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<CircleMarker | null>(null);
  const lastPoint = useRef(point);
  const onPickRef = useRef(onPick);
  const [failed, setFailed] = useState(false);

  useEffect(() => { onPickRef.current = onPick; }, [onPick]);
  useEffect(() => {
    lastPoint.current = point;
    if (point && mapRef.current && markerRef.current) {
      markerRef.current.setLatLng(point).setStyle({ opacity: 1, fillOpacity: .9 });
      mapRef.current.setView(point, Math.max(16, mapRef.current.getZoom()));
    } else {
      markerRef.current?.setStyle({ opacity: 0, fillOpacity: 0 });
    }
  }, [point]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let stopped = false;
    void import("leaflet").then(({ map, tileLayer, circleMarker }) => {
      if (stopped) return;
      const selected = lastPoint.current;
      const instance = map(element, { scrollWheelZoom: false, worldCopyJump: true })
        .setView(selected ?? initialCenter, selected ? 16 : 11);
      mapRef.current = instance;
      tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(instance);
      markerRef.current = circleMarker(selected ?? initialCenter, {
        radius: 9, color: "#fff", weight: 3, fillColor: "#8b203b",
        opacity: selected ? 1 : 0, fillOpacity: selected ? .9 : 0, interactive: false,
      }).addTo(instance);
      instance.on("click", ({ latlng }) => {
        const { lat, lng } = latlng.wrap();
        const selectedPoint = mapPoint(lat, lng);
        if (selectedPoint) onPickRef.current(selectedPoint);
      });
    }).catch(() => { if (!stopped) setFailed(true); });
    return () => {
      stopped = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  function pickCenter() {
    const center = mapRef.current?.getCenter().wrap();
    const selected = center && mapPoint(center.lat, center.lng);
    if (selected) onPick(selected);
  }

  return <div className={styles.mapFrame}>
    {failed ? <p role="status">{t("Chưa tải được bản đồ. Bạn có thể nhập địa chỉ đầy đủ.")}</p> :
      <div className={styles.map} ref={container} aria-label={t("Bản đồ chọn vị trí")} />}
    {!failed && <button type="button" onClick={pickCenter}>{t("Chọn tâm bản đồ")}</button>}
  </div>;
}

export default function AddressPicker({ label, value, onChange, t = (message) => message, name, maxLength = 300, minLength = 8, required = true }: {
  label: string; value: AddressSelection; onChange: (selection: AddressSelection) => void;
  t?: (message: string) => string; name?: string; maxLength?: number; minLength?: number; required?: boolean;
}) {
  const inputId = useId();
  const [showMap, setShowMap] = useState(false);
  const [locations, setLocations] = useState<Location[]>([]);
  const [status, setStatus] = useState<"loading" | "empty" | "error" | "short" | null>(null);
  const searchRef = useRef<AbortController | null>(null);
  useEffect(() => () => searchRef.current?.abort(), []);

  function changeAddress(address: string) {
    searchRef.current?.abort();
    setStatus(null);
    setLocations([]);
    onChange({ address, point: null });
  }

  async function search() {
    const query = value.address.trim();
    if (query.length < 3 || query.length > 140) {
      setStatus("short");
      return;
    }
    searchRef.current?.abort();
    const controller = new AbortController();
    searchRef.current = controller;
    setLocations([]);
    setStatus("loading");
    try {
      const response = await fetch(bookingPath("/api/customer/address-search"), {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ query }), signal: controller.signal,
      });
      if (!response.ok) throw new Error("Address search failed");
      const { locations }: { locations: Location[] } = await response.json();
      if (!controller.signal.aborted) {
        setLocations(locations);
        setStatus(locations.length ? null : "empty");
        setShowMap(true);
      }
    } catch {
      if (!controller.signal.aborted) {
        setStatus("error");
        setShowMap(true);
      }
    }
  }

  function pickLocation(location: Location) {
    onChange({ address: location.label.slice(0, maxLength), point: { lat: location.lat, lng: location.lng } });
    setLocations([]);
    setShowMap(true);
  }

  return <div className={styles.picker}>
    <label htmlFor={inputId}>{label}</label>
    <input id={inputId} name={name} value={value.address} onChange={(event) => changeAddress(event.target.value)}
      autoComplete="street-address" required={required} minLength={minLength} maxLength={maxLength}
      aria-describedby={`${inputId}-hint`} />
    <small id={`${inputId}-hint`}>{t("Nhập tên đường hoặc địa điểm để tìm gợi ý, rồi chạm bản đồ để chỉnh ghim.")}</small>
    <div className={styles.actions}>
      <button type="button" disabled={status === "loading"} onClick={() => void search()}>{t(status === "loading" ? "Đang tìm…" : "Tìm địa chỉ")}</button>
      <button type="button" aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>{t(showMap ? "Ẩn bản đồ" : "Chọn trên bản đồ")}</button>
    </div>
    {status === "short" && <p role="status">{t("Nhập từ 3 đến 140 ký tự để tìm địa chỉ.")}</p>}
    {status === "empty" && <p role="status">{t("Chưa có gợi ý phù hợp. Bạn có thể nhập địa chỉ đầy đủ và chọn điểm trên bản đồ.")}</p>}
    {status === "error" && <p role="status">{t("Tìm địa chỉ đang gián đoạn. Bạn có thể chọn điểm trên bản đồ.")}</p>}
    {!!locations.length && <ul className={styles.options} aria-label={t("Địa chỉ gợi ý")}>
      {locations.map((location, index) => <li key={`${location.lat},${location.lng}-${index}`}>
        <button type="button" onClick={() => pickLocation(location)}>{location.label}</button>
      </li>)}
    </ul>}
    {showMap && <AddressMap point={value.point} onPick={(point) => onChange({ ...value, point })} t={t} />}
    {value.point && <div className={styles.actions}>
      <small role="status">{t("Đã ghim vị trí")} · {value.point.lat.toFixed(5)}, {value.point.lng.toFixed(5)}</small>
      <button type="button" onClick={() => onChange({ ...value, point: null })}>{t("Bỏ ghim")}</button>
    </div>}
  </div>;
}
