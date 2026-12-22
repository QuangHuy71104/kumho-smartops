import { readFile } from "node:fs/promises";
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("begin");
  await db.query("select pg_advisory_xact_lock(672142)");
  await db.query("set local timezone = 'Asia/Ho_Chi_Minh'");
  const { rows: [schema] } = await db.query(
    "select obj_description(oid,'pg_namespace') as marker from pg_namespace where nspname='ksops_practice'");
  if (schema?.marker !== "KSOps isolated synthetic snapshot v1") throw Error("Expected the KSOps practice workspace");
  for (const name of ["advance", "rolling-roster", "reference-roster", "roster-exceptions", "schedule-roster"]) {
    await db.query(await readFile(new URL(`../db/practice/${name}.sql`, import.meta.url), "utf8"));
  }
  await db.query("set constraints all immediate");
  await db.query(await readFile(new URL("../db/practice/verify-roster.sql", import.meta.url), "utf8"));
  await db.query("savepoint driver_change");
  await db.query(await readFile(new URL("../db/practice/test-roster-change.sql", import.meta.url), "utf8"));
  await db.query("rollback to driver_change");
  console.table((await db.query(`select min(service_date)::text as first,max(service_date)::text as last,
    count(*) as trips,count(distinct route_id) as routes,count(distinct crew_vehicle_id) as coaches,
    count(distinct driver_id) as drivers from ksops_practice.ticket_trips t join ksops_practice.driver_shifts s on s.id=t.crew_shift_id
    where t.service_date between current_date and current_date+59`)).rows);
  await db.query(process.argv.includes("--apply") ? "commit" : "rollback");
} catch (e) {
  await db.query("rollback");
  throw e;
} finally {
  await db.end();
}
