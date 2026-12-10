import { demoMonthBounds, planDemoDriverMonth } from "./plan-demo-driver-month.mjs";

// Match only the established demo drivers. Manager-created profiles use a different ID format.
const demoDriverIds = "SELECT 'NVTX-' || lpad(number::text, 4, '0') FROM generate_series(1, 30) AS fixture(number)";

export async function seedDemoDriverMonth(client, month) {
  const { first, until } = demoMonthBounds(month);
  const organization = "KSO-TRANSPORT";
  await client.query("SELECT pg_advisory_xact_lock(hashtext('ksops-demo-driver-month'))");
  const statuses = await client.query(
    `UPDATE public.drivers SET availability = 'Sẵn sàng', updated_at = now()
     WHERE organization_id = $1 AND id IN (${demoDriverIds}) AND availability = 'Chờ xác minh'`,
    [organization],
  );
  await client.query(
    `UPDATE public.drivers SET current_assignment = CASE
        WHEN license_expiry < $2::date THEN 'Hỗ trợ tại bến'
        WHEN home_base = 'Kho trung chuyển Sóng Thần' THEN 'Trực kho theo lịch tháng'
        ELSE 'Trực bến theo lịch tháng' END,
      updated_at = now()
     WHERE organization_id = $1 AND id IN (${demoDriverIds}) AND availability = 'Sẵn sàng'
       AND current_assignment IN ('Chưa phân công', 'Tạm khóa phân công', 'Chờ tái xác minh hồ sơ')`,
    [organization, first],
  );
  const { rows: drivers } = await client.query(
    `SELECT id, availability, shift, shift_window, home_base, license_expiry::text
     FROM public.drivers WHERE organization_id = $1 AND id IN (${demoDriverIds}) ORDER BY id`,
    [organization],
  );
  const { rows: existingWork } = await client.query(
    `WITH limits AS (
       SELECT $2::date - 7 AS first, $3::date + 7 AS until
     ), dispatch AS (
       SELECT task.driver_id, task.service_date, regexp_match(task.time_range,
         '^((?:[01][0-9]|2[0-3]):[0-5][0-9]) *[–—-] *((?:[01][0-9]|2[0-3]):[0-5][0-9])$') AS times
       FROM public.dispatch_tasks task, limits
       WHERE task.organization_id = $1 AND task.service_date >= limits.first AND task.service_date < limits.until
       AND task.driver_id IN (${demoDriverIds})
     )
     SELECT shift.driver_id, shift.starts_at, shift.ends_at
     FROM public.driver_shifts shift
     JOIN public.drivers driver ON driver.id = shift.driver_id CROSS JOIN limits
     WHERE driver.organization_id = $1 AND driver.id IN (${demoDriverIds})
       AND shift.ends_at > limits.first::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
       AND shift.starts_at < limits.until::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
     UNION ALL
     SELECT driver_id, (service_date + times[1]::time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (service_date + times[2]::time + CASE WHEN times[2] < times[1] THEN interval '1 day' ELSE interval '0' END)
         AT TIME ZONE 'Asia/Ho_Chi_Minh'
     FROM dispatch WHERE times[1] <> times[2]`,
    [organization, first, until],
  );
  const plan = planDemoDriverMonth(month, drivers, existingWork);
  const inserted = await client.query(
    `INSERT INTO public.driver_shifts (id, driver_id, shift, starts_at, ends_at, location, duties, note)
     SELECT id, driver_id, shift, starts_at, ends_at, location, duties, note
     FROM jsonb_to_recordset($1::jsonb)
       AS plan(id varchar, driver_id varchar, shift varchar, starts_at timestamptz, ends_at timestamptz,
         location varchar, duties varchar, note varchar)
     ORDER BY driver_id, starts_at ON CONFLICT DO NOTHING`,
    [JSON.stringify(plan)],
  );
  return { statuses: statuses.rowCount, shifts: inserted.rowCount };
}
