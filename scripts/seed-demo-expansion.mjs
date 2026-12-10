import { readFile } from "node:fs/promises";
import { ticketRoutes } from "../app/ve-xe/_lib/ticket-data.ts";

export async function seedDemoExpansion(client, { refreshRoutes = false } = {}) {
  await client.query(await readFile(new URL("../db/seeds/dev/002_demo_driver_profiles.sql", import.meta.url), "utf8"));
  await client.query(
    `INSERT INTO public.ticket_routes (id, origin, destination, duration_label)
     SELECT route.id, route.origin, route.destination, route.duration
     FROM jsonb_to_recordset($1::jsonb) AS route(id varchar, origin varchar, destination varchar, duration varchar)
     ON CONFLICT (id) DO UPDATE SET origin = EXCLUDED.origin, destination = EXCLUDED.destination,
       duration_label = EXCLUDED.duration_label, updated_at = now() WHERE $2::boolean`,
    [JSON.stringify(ticketRoutes), refreshRoutes],
  );
  // Existing Cần Thơ trips already board at Bến xe Miền Tây.
  const canTho = ticketRoutes.find((route) => route.id === "RT-SG-CT");
  await client.query(
    `UPDATE public.ticket_routes SET origin = $1, updated_at = now()
      WHERE id = $2 AND origin = 'Bến xe Miền Đông Mới' AND destination = $3`,
    [canTho.origin, canTho.id, canTho.destination],
  );
}
