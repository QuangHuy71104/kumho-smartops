import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { assignTrip, transitionTrip } from "../lib/server/db/operate-trip.ts";

test(
  "trip lifecycle, assignment conflicts, cash settlement and alerts on temporary PostgreSQL tables",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.SUPABASE_DB_CA ? { ca: process.env.SUPABASE_DB_CA.replaceAll("\\n", "\n") } : undefined,
    });
    await c.connect();
    try {
      await c.query("BEGIN");
      for (const table of [
        "ticket_bookings",
        "ticket_trips",
        "passenger_alerts",
        "cash_sessions",
        "cash_movements",
        "ops_history",
        "fare_redemptions",
        "service_calendar",
        "ticket_routes",
        "branches",
        "staff_members",
        "driver_shifts",
        "drivers",
        "vehicles",
        "trip_incidents",
        "trip_positions",
        "parcel_waybills",
      ]) {
        await c.query(
          "CREATE TEMP TABLE " +
            table +
            " (LIKE public." +
            table +
            " INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES INCLUDING IDENTITY) ON COMMIT DROP",
        );
      }
      const ddl = await readFile(
        new URL("../db/migrations/0030_transport_operations.sql", import.meta.url),
        "utf8",
      );
      for (const fn of ["log_operating_change", "passenger_ticket_event", "trip_message"]) {
        const start = ddl.indexOf("CREATE FUNCTION public." + fn + "(");
        assert.ok(start > 0);
        await c.query(ddl.slice(start, ddl.indexOf("END $$;", start) + 7).replaceAll("public.", "pg_temp."));
      }
      await c.query(`CREATE TRIGGER audit AFTER INSERT OR UPDATE ON pg_temp.ticket_bookings FOR EACH ROW EXECUTE FUNCTION pg_temp.log_operating_change();
 CREATE TRIGGER alerts BEFORE INSERT OR UPDATE ON pg_temp.ticket_bookings FOR EACH ROW EXECUTE FUNCTION pg_temp.passenger_ticket_event();
 CREATE TRIGGER notify_trip AFTER UPDATE ON pg_temp.ticket_trips FOR EACH ROW EXECUTE FUNCTION pg_temp.trip_message();
 SELECT set_config('ksops.actor','00000000-0000-4000-b000-000000000001',true);
 INSERT INTO pg_temp.ticket_trips(id,route_id,service_date,departure_time,arrival_time,vehicle_display,service_class,pickup_point,dropoff_point,seat_capacity,ticket_price)
 VALUES ('QA','R',current_date,'10:00','18:00','bus','cabin','A','B',22,420000);
 INSERT INTO pg_temp.ticket_bookings(id,trip_id,route_label,service_date,departure_time,total_amount,status,created_at,payment_method,customer_auth_user_id)
 VALUES ('QA-BOOK','QA','A - B',current_date,'10:00',420000,'Đã giữ chỗ',now(),'Tiền mặt','00000000-0000-4000-b000-000000000002');`);
      const pay = "UPDATE pg_temp.ticket_bookings SET payment_status='Đã thanh toán'";
      await c.query("SAVEPOINT no_session");
      await assert.rejects(c.query(pay), { code: "P4101" });
      await c.query("ROLLBACK TO no_session");
      await c.query(
        "INSERT INTO pg_temp.cash_sessions(cashier,opening) VALUES (current_setting('ksops.actor')::uuid,0)",
      );
      await c.query(pay);
      await c.query(pay);
      await c.query("UPDATE pg_temp.ticket_trips SET sales_suspended_at=now()");
      await c.query("UPDATE pg_temp.ticket_bookings SET status='Đã hủy', refund_status='pending'");
      await c.query(
        "UPDATE pg_temp.ticket_bookings SET refund_status='refunded',refund_amount=420000,refund_reference='QA',refunded_at=now(),refunded_by=current_setting('ksops.actor')::uuid",
      );
      assert.deepEqual(
        (await c.query("SELECT amount::int FROM pg_temp.cash_movements ORDER BY id")).rows.map((v) => v.amount),
        [420000, -420000],
      );
      assert.equal((await c.query("SELECT * FROM pg_temp.passenger_alerts")).rowCount, 5);
      assert.equal((await c.query("SELECT * FROM pg_temp.ops_history")).rowCount, 5);
      const sql = (await readFile(new URL("../db/imports/2026-12-kumho.sql", import.meta.url), "utf8"))
        .replaceAll("public.", "pg_temp.")
        .replace("BEGIN;", "")
        .replace("COMMIT;", "");
      for (const expected of [204, 0]) assert.equal((await c.query(sql))[1].rowCount, expected);
      const crew = await readFile(
        new URL("../db/migrations/0025_demo_activity_and_trip_crews.sql", import.meta.url),
        "utf8",
      );
      await c.query(
        crew
          .slice(crew.indexOf("CREATE FUNCTION public.ticket_trip_crew_available"), crew.indexOf("REVOKE ALL"))
          .replaceAll("public.", "pg_temp."),
      );
      await c.query(`SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';
 INSERT INTO pg_temp.branches(id,organization_id,code,name,branch_type,city) VALUES ('BR','KSO-TRANSPORT','BR','Branch','station','City');
 INSERT INTO pg_temp.drivers(id,organization_id,full_name,availability,shift,shift_window,license_class,license_expiry,compliance_percent,hours_this_week,current_assignment,home_base)
 VALUES ('D','KSO-TRANSPORT','QA','Sẵn sàng','Ca sáng','QA','D',current_date+30,100,0,'QA','QA');
 INSERT INTO pg_temp.driver_shifts(id,driver_id,shift,starts_at,ends_at,location,duties) VALUES ('SH','D','Ca sáng',now()-interval '30 minutes',now()+interval '10 hours','QA','QA');
 INSERT INTO pg_temp.vehicles(id,organization_id,name,vehicle_type,operational_status,depot,current_driver_name,current_assignment,next_milestone,odometer_km,service_remaining_km,readiness_percent,capacity_label,last_inspection)
 VALUES ('BUS','KSO-TRANSPORT','QA','Xe giường nằm','Sẵn sàng','QA','QA','QA','QA',100,1000,100,'22 phòng','QA');
 INSERT INTO pg_temp.staff_members(user_id,branch_id,driver_id,job,phone,hired) VALUES ('00000000-0000-4000-b000-000000000003','BR','D','QA','0000000000',current_date);
 TRUNCATE pg_temp.service_calendar;
 INSERT INTO pg_temp.service_calendar(route_id,service_date,departure,source_url)
 SELECT 'RT-MDC-LD',dt::date,dt::time,'QA' FROM (SELECT now()+interval '60 minutes' AS dt UNION ALL SELECT now()+interval '70 minutes') h;`);
      const slots = (
        await c.query(
          "SELECT id,to_char(departure+interval '8 hours','HH24:MI') AS arrival FROM pg_temp.service_calendar ORDER BY id",
        )
      ).rows;
      const db = { query: (s, params) => c.query(s.replaceAll("public.", "pg_temp."), params) };
      const manager = { role: "manager", id: "00000000-0000-4000-b000-000000000001" };
      const driver = { role: "driver", id: "00000000-0000-4000-b000-000000000003" };
      const assign = (slot) =>
        assignTrip(
          db,
          {
            shift: "SH",
            vehicle: "BUS",
            branch: "BR",
            calendar: slot.id,
            arrival: slot.arrival,
            fare: "22",
            confirmed: "on",
          },
          manager,
        );
      await assign(slots[0]);
      const trip = (await c.query("SELECT trip_id FROM pg_temp.service_calendar WHERE trip_id IS NOT NULL"))
        .rows[0].trip_id;
      await c.query("SAVEPOINT conflict");
      await assert.rejects(assign(slots[1]), /đã được phân công/);
      await c.query("ROLLBACK TO conflict");
      await assert.rejects(
        transitionTrip(db, { trip, action: "accept" }, { ...driver, id: manager.id }),
        /không thuộc phân công/,
      );
      await transitionTrip(db, { trip, action: "accept" }, driver);
      await transitionTrip(db, { trip, action: "boarding" }, driver);
      await assert.rejects(transitionTrip(db, { trip, action: "departed" }, driver), /Chưa đến giờ/);
      await c.query(
        "UPDATE pg_temp.ticket_trips SET service_date=current_date, departure_time=localtime,arrival_time=localtime+interval '8 hours' WHERE id=$1",
        [trip],
      );
      await transitionTrip(db, { trip, action: "departed" }, driver);
      await transitionTrip(db, { trip, action: "completed", km: 400 }, driver);
      assert.equal(
        (await c.query("SELECT service_remaining_km FROM pg_temp.vehicles WHERE id='BUS'")).rows[0]
          .service_remaining_km,
        700,
      );
      await c.query("UPDATE pg_temp.ticket_trips SET settled_at=now()");
      await assert.rejects(c.query("UPDATE pg_temp.ticket_bookings SET total_amount=500000"), { code: "P4102" });
    } finally {
      await c.query("ROLLBACK");
      await c.end();
    }
  },
);
