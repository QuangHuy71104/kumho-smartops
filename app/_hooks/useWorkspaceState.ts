"use client";

import { bookingPath } from "../../lib/booking-demo-path";
import { type SetStateAction, useCallback, useEffect, useState } from "react";
import type { WorkspaceStateKey } from "../../lib/workspace-state";

type WorkspaceStateOptions<T> = {
  stateKey: WorkspaceStateKey;
  cacheKey: string;
  initialValue: T;
  decode: (value: unknown) => T | null;
};

const writeQueues = new Map<WorkspaceStateKey, Promise<void>>();
const revisions = new Map<WorkspaceStateKey, number>();

async function writeWorkspaceState<T>(stateKey: WorkspaceStateKey, data: T) {
  revisions.set(stateKey, (revisions.get(stateKey) ?? 0) + 1);
  const previous = writeQueues.get(stateKey) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      const response = await fetch(bookingPath(`/api/v1/workspace-state/${encodeURIComponent(stateKey)}`), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data }),
      });
      if (!response.ok) throw new Error(`WORKSPACE_STATE_WRITE_${response.status}`);
    });
  writeQueues.set(stateKey, next);
  try {
    await next;
  } finally {
    if (writeQueues.get(stateKey) === next) writeQueues.delete(stateKey);
  }
}

export function useWorkspaceState<T>({ stateKey, cacheKey, initialValue, decode }: WorkspaceStateOptions<T>) {
  const [value, setCachedValue] = useState(initialValue);
  const [revisionKey, reload] = useState(0);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // Discard legacy data on shared terminals. Never hydrate a new session from another branch.
    try {
      window.localStorage.removeItem(cacheKey);
    } catch { /* Storage can be disabled by the browser. */ }
    const controller = new AbortController();
    async function refresh() {
      const revision = revisions.get(stateKey);
      await writeQueues.get(stateKey)?.catch(() => undefined);
      if (controller.signal.aborted) return;
      const response = await fetch(bookingPath(`/api/v1/workspace-state/${encodeURIComponent(stateKey)}`), {
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("workspace read");
      const body = (await response.json()) as { data?: unknown };
      if (controller.signal.aborted || revisions.get(stateKey) !== revision) return;
      const decoded = decode(body.data);
      if (decoded === null) throw new Error("workspace format");
      setCachedValue(decoded);
      setError("");
      setLoaded(true);
    }
    void refresh().catch(() => {
      if (!controller.signal.aborted) setError("Không tải được dữ liệu. Vui lòng tải lại trang.");
    });
    return () => controller.abort();
  }, [cacheKey, decode, revisionKey, stateKey]);

  const setValue = useCallback(
    (nextValue: SetStateAction<T>) => {
      if (!loaded) return;
      const resolved = typeof nextValue === "function" ? (nextValue as (value: T) => T)(value) : nextValue;
      if (resolved === value) return;
      setCachedValue(resolved);
      setError("");
      const payload =
        stateKey === "dispatch" && Array.isArray(resolved) && Array.isArray(value)
          ? resolved.filter((row, index) => row !== value[index])
          : resolved;
      if (stateKey === "dispatch" && Array.isArray(payload) && !payload.length) return;
      void writeWorkspaceState(stateKey, payload).catch(() => {
        setLoaded(false);
        setCachedValue(initialValue);
        setError("Chưa lưu được thay đổi. Kiểm tra chi nhánh và tải lại trang.");
      });
    },
    [initialValue, loaded, stateKey, value],
  );

  const resetValue = useCallback(() => {
    setLoaded(false);
    setCachedValue(initialValue);
    reload((n) => n + 1);
  }, [initialValue]);
  return [value, setValue, resetValue, loaded, error] as const;
}
