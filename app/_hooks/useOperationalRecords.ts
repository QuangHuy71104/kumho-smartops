"use client";

import { bookingPath } from "../../lib/booking-demo-path";
import { useCallback, useEffect, useState } from "react";

export async function operationRequest<T>(path: string, method: "GET" | "POST" | "PATCH" = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(bookingPath(path), { method, cache: "no-store", signal,
    ...(data ? { headers: { "content-type": "application/json" }, body: JSON.stringify(data) } : {}) });
  if (response.status === 204) return undefined as T;
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.detail ?? "Không thể kết nối hệ thống. Vui lòng thử lại.");
  return result as T;
}

export function useOperationalRecords<T>(path: string, enabled = true) {
  const [records, setRecords] = useState<T[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const reload = useCallback((signal?: AbortSignal) =>
    operationRequest<{ data: T[] }>(path, "GET", undefined, signal).then(({ data }) => {
      if (!signal?.aborted) { setRecords(data); setLoadError(""); }
    }).catch((error: unknown) => {
      if (!signal?.aborted) setLoadError(error instanceof Error ? error.message : "Chưa tải được dữ liệu.");
    }).finally(() => {
      if (!signal?.aborted) setLoaded(true);
    }), [path]);
  useEffect(() => {
    if (!enabled) return;
    const request = new AbortController();
    void reload(request.signal);
    return () => request.abort();
  }, [enabled, reload]);
  return { records, setRecords, loaded, loadError, reload };
}
