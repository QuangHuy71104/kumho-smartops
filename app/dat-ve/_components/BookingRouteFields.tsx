"use client";

import { useState } from "react";
import type { TicketRoute } from "../../ve-xe/_lib/ticket-data";

export default function BookingRouteFields({ routes, initialRouteId, className }: {
  routes: TicketRoute[];
  initialRouteId: string;
  className?: string;
}) {
  const initial = routes.find((route) => route.id === initialRouteId);
  const origins = [...new Set(routes.map((route) => route.origin))];
  const [origin, setOrigin] = useState(initial?.origin ?? "");
  const [routeId, setRouteId] = useState(initialRouteId);
  const destinations = routes.filter((route) => route.origin === origin);

  return <>
    <label className={className}><span>Điểm đi</span><select value={origin} onChange={(event) => {
      const next = event.target.value;
      setOrigin(next);
      setRouteId(routes.find((route) => route.origin === next)?.id ?? "");
    }} required>
      {!origins.length ? <option value="">Chưa có điểm đi</option> : null}
      {origins.map((item) => <option key={item}>{item}</option>)}
    </select></label>
    <label className={className}><span>Điểm đến</span><select name="tuyen" value={routeId} onChange={(event) => setRouteId(event.target.value)} required>
      {!destinations.length ? <option value="">Chưa có điểm đến</option> : null}
      {destinations.map((route) => <option key={route.id} value={route.id}>{route.destination}</option>)}
    </select></label>
  </>;
}
