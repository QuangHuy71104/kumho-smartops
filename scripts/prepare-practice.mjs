// Dedicated, reproducible snapshot. Never copy customer, login, payment or booking data.
import pg from "pg";
import { readFile } from "node:fs/promises";

const apply = process.argv.includes("--apply");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const tables = `organizations branches ticket_routes vehicles drivers driver_documents driver_schedules
 driver_shifts app_user_profiles staff_members staff_role_changes customers customer_tags customer_phone_numbers
 customer_orders customer_service_feedback customer_support_requests transport_orders contract_requests
 invoices maintenance_orders maintenance_schedule maintenance_checklist_items dispatch_tasks ticket_trips
 ticket_bookings booking_seats trip_reserved_seats service_calendar passenger_booking_orders
 passenger_booking_order_items passenger_order_payments passenger_ticket_changes trip_reviews trip_costs
 trip_positions trip_incidents parcel_waybills cash_sessions cash_movements fare_offers fare_redemptions
 ops_history ticket_mail report_snapshots route_performance service_performance`.split(/\s+/);
const marker = "KSOps isolated synthetic snapshot v1";
await db.connect();
try {
  await db.query("begin");
  await db.query("set local timezone = 'Asia/Ho_Chi_Minh'");
  await db.query("set local lock_timeout = '4s'");
  await db.query("select pg_advisory_xact_lock(672142)");
  const { rows: [existing] } = await db.query(
    "select obj_description(oid,'pg_namespace') as marker from pg_namespace where nspname='ksops_practice'");
  if (existing && existing.marker !== marker) throw Error("Unknown schema owner");
  if (!existing) {
    await db.query(`create schema ksops_practice;
      comment on schema ksops_practice is '${marker}';
      revoke all on schema ksops_practice from public,anon,authenticated;`);
    await db.query(tables.map(t => `create table ksops_practice.${t} (like public.${t} including all);`).join("\n"));
    await db.query("set local search_path = ksops_practice,pg_catalog");
    const keys = await db.query(`select a.relname,pg_get_constraintdef(c.oid) as def
      from pg_constraint c join pg_class a on a.oid=c.conrelid join pg_class b on b.oid=c.confrelid
      where c.contype='f' and a.relnamespace='public'::regnamespace and b.relnamespace=a.relnamespace
      and a.relname=any($1) and b.relname=any($1)`,[tables]);
    await db.query(keys.rows.map(({relname,def}) =>
      `alter table ksops_practice.${relname} add ${def.replaceAll("public.", "ksops_practice.").replace(/ DEFERRABLE.*/, "")} deferrable initially deferred;`).join("\n"));
  } else {
    await db.query("drop table if exists ksops_practice.roster_cycle");
    await db.query("truncate " + tables.map(t=>"ksops_practice."+t).join(",") + " restart identity");
  }
  await db.query("set local search_path = ksops_practice,pg_catalog");
  const { rows: [crew] } = await db.query(`select pg_get_functiondef(oid) as ddl from pg_proc
    where pronamespace='public'::regnamespace and proname='ticket_trip_crew_available' and pronargs=1`);
  await db.query(crew.ddl.replaceAll("public.", "ksops_practice.").replace("'public'", "'ksops_practice'"));
  for (const file of ["fleet", "sales", "operations", "advance", "verify", "rolling-roster", "reference-roster", "roster-exceptions", "schedule-roster"]) {
    const sql = await readFile(new URL("../db/practice/"+file+".sql",import.meta.url),"utf8");
    try {
      const result = await db.query(sql);
      if (file === "verify") console.table(result.at(-1).rows);
    } catch (err) {
      console.error(file, err.position && "line "+sql.slice(0, Number(err.position)).split("\n").length);
      throw err;
    }
  }
  await db.query("set constraints all immediate");
  await db.query(apply ? "commit" : "rollback");
  console.log(apply ? "Committed ksops_practice" : "Validation only, rolled back");
} catch (err) {
  await db.query("rollback");
  console.error(err.message, err.detail, err.where);
  process.exitCode = 1;
} finally {
  await db.end();
}
