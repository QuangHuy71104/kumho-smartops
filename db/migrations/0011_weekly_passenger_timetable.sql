-- KSOps migration 0011: generate passenger trips from the weekly timetable.
-- The existing cron job still advances trip, dispatch, and fleet statuses.

BEGIN;

CREATE OR REPLACE FUNCTION public.refresh_live_transport_operations()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  local_now timestamp := now() AT TIME ZONE 'Asia/Ho_Chi_Minh';
  local_day date := local_now::date;
  local_clock time := local_now::time;
  target_day date;
  task_template_day date;
  template_task record;
  new_task_id varchar(32);
  template_index integer;
BEGIN
  SELECT min(service_date) INTO task_template_day
  FROM public.dispatch_tasks
  WHERE service_date >= local_day;

  IF task_template_day IS NOT NULL THEN
    FOR target_day IN
      SELECT generate_series(local_day, local_day + 6, interval '1 day')::date
    LOOP
      template_index := 0;
      FOR template_task IN
        SELECT * FROM public.dispatch_tasks
        WHERE service_date = task_template_day
        ORDER BY shift, time_range, route_code
      LOOP
        template_index := template_index + 1;
        IF NOT EXISTS (
          SELECT 1 FROM public.dispatch_tasks
          WHERE service_date = target_day
            AND route_code = template_task.route_code
            AND time_range = template_task.time_range
        ) THEN
          new_task_id := format('DP-%s-%s', to_char(target_day, 'YYMMDD'), lpad(template_index::text, 2, '0'));
          INSERT INTO public.dispatch_tasks
            (id, organization_id, service_date, shift, time_range, dispatch_type, route_code,
             origin, destination, vehicle_id, driver_id, vehicle_display, driver_display,
             capacity_label, used_capacity, total_capacity, capacity_unit, status,
             risk_level, warnings, note)
          VALUES
            (new_task_id, template_task.organization_id, target_day, template_task.shift,
             template_task.time_range, template_task.dispatch_type, template_task.route_code,
             template_task.origin, template_task.destination, template_task.vehicle_id,
             template_task.driver_id, template_task.vehicle_display, template_task.driver_display,
             template_task.capacity_label, template_task.used_capacity, template_task.total_capacity,
             template_task.capacity_unit,
             CASE WHEN template_task.vehicle_id IS NULL OR template_task.driver_id IS NULL
               THEN 'Chờ điều phối' ELSE 'Sẵn sàng' END,
             template_task.risk_level, template_task.warnings, template_task.note);
        END IF;
      END LOOP;
    END LOOP;
  END IF;

  UPDATE public.ticket_trips AS trip
  SET status = next_status.status, updated_at = now()
  FROM (
    SELECT id, CASE
      WHEN local_now >= service_date + arrival_time
           + CASE WHEN arrival_time < departure_time THEN interval '1 day' ELSE interval '0 days' END
        THEN 'completed'
      WHEN local_now >= service_date + departure_time THEN 'departed'
      WHEN local_now >= service_date + departure_time - interval '30 minutes' THEN 'boarding'
      ELSE 'scheduled'
    END AS status
    FROM public.ticket_trips
    WHERE status <> 'cancelled'
  ) AS next_status
  WHERE trip.id = next_status.id AND trip.status NOT IN ('cancelled', next_status.status);

  UPDATE public.dispatch_tasks
  SET status = CASE
      WHEN vehicle_id IS NULL OR driver_id IS NULL THEN
        CASE WHEN service_date < local_day OR (
          service_date = local_day AND local_clock > split_part(time_range, '–', 2)::time
        ) THEN 'Có xung đột' ELSE 'Chờ điều phối' END
      WHEN service_date < local_day THEN 'Hoàn tất'
      WHEN service_date > local_day THEN 'Sẵn sàng'
      WHEN local_clock < split_part(time_range, '–', 1)::time THEN 'Sẵn sàng'
      WHEN local_clock <= split_part(time_range, '–', 2)::time THEN 'Đang chạy'
      ELSE 'Hoàn tất'
    END,
    risk_level = CASE
      WHEN (vehicle_id IS NULL OR driver_id IS NULL)
        AND (service_date < local_day OR (
          service_date = local_day AND local_clock > split_part(time_range, '–', 2)::time
        )) THEN 'Cao'
      ELSE risk_level
    END,
    updated_at = now()
  WHERE status <> 'Có xung đột' OR vehicle_id IS NULL OR driver_id IS NULL;

  UPDATE public.vehicles AS vehicle
  SET operational_status = CASE
      WHEN vehicle.operational_status = 'Bảo dưỡng' THEN 'Bảo dưỡng'
      WHEN EXISTS (
        SELECT 1 FROM public.dispatch_tasks AS task
        WHERE task.vehicle_id = vehicle.id
          AND task.service_date = local_day
          AND task.status = 'Đang chạy'
      ) THEN 'Đang chạy'
      ELSE 'Sẵn sàng'
    END,
    current_assignment = COALESCE((
      SELECT task.route_code FROM public.dispatch_tasks AS task
      WHERE task.vehicle_id = vehicle.id
        AND task.service_date = local_day
        AND task.status = 'Đang chạy'
      ORDER BY task.time_range
      LIMIT 1
    ), CASE WHEN vehicle.operational_status = 'Bảo dưỡng'
      THEN vehicle.current_assignment ELSE 'Chờ lượt điều phối tiếp theo' END),
    next_milestone = CASE
      WHEN vehicle.operational_status = 'Bảo dưỡng' THEN vehicle.next_milestone
      WHEN EXISTS (
        SELECT 1 FROM public.dispatch_tasks AS task
        WHERE task.vehicle_id = vehicle.id
          AND task.service_date = local_day
          AND task.status = 'Đang chạy'
      ) THEN 'Đang cập nhật vị trí theo hành trình'
      ELSE 'Sẵn sàng nhận chuyến mới'
    END,
    updated_at = now();
END;
$function$;

COMMENT ON FUNCTION public.refresh_live_transport_operations() IS
  'Rolls dispatch tasks forward and derives live trip, dispatch, and vehicle states in Vietnam time.';

COMMIT;
