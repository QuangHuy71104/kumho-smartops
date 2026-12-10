-- KSOps migration 0024: operations contacts and editable driver schedules with attendance.
BEGIN;

ALTER TABLE public.transport_orders ADD COLUMN contact jsonb;
ALTER TABLE public.contract_requests ADD COLUMN contact jsonb;

UPDATE public.transport_orders orders SET contact = jsonb_build_object(
  'name', coalesce(account.preferred_name, account.display_name, customer.display_name),
  'phone', customer.contact_phone, 'email', coalesce(account.email, customer.contact_email)
)
FROM public.customers customer LEFT JOIN public.app_user_profiles account ON account.auth_user_id = customer.auth_user_id
WHERE orders.customer_id = customer.id AND customer.contact_phone <> '';

ALTER TABLE public.drivers
  ADD COLUMN phone varchar(32),
  ADD COLUMN email varchar(254),
  ADD COLUMN birth_date date,
  ADD COLUMN address varchar(300),
  ADD COLUMN license_number varchar(32);
CREATE UNIQUE INDEX drivers_license_number_idx ON public.drivers (organization_id, license_number) WHERE license_number IS NOT NULL;

CREATE TABLE public.driver_shifts (
  id varchar(32) PRIMARY KEY,
  driver_id varchar(24) NOT NULL REFERENCES public.drivers(id),
  shift varchar(20) NOT NULL CHECK (shift IN ('Ca sáng', 'Ca chiều', 'Ca đêm', 'Linh hoạt')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  location varchar(160) NOT NULL,
  duties varchar(250) NOT NULL,
  note varchar(500) NOT NULL DEFAULT '',
  attendance varchar(16) NOT NULL DEFAULT 'pending' CHECK (attendance IN ('pending', 'present', 'absent', 'leave')),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  attendance_note varchar(500) NOT NULL DEFAULT '',
  attendance_by uuid REFERENCES public.app_user_profiles(auth_user_id),
  attendance_updated_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at AND ends_at <= starts_at + interval '24 hours'),
  CHECK (
    (attendance <> 'present' AND checked_in_at IS NULL AND checked_out_at IS NULL)
    OR (attendance = 'present' AND checked_in_at IS NOT NULL AND
      (checked_out_at IS NULL OR (checked_out_at > checked_in_at AND checked_out_at <= checked_in_at + interval '24 hours')))
  ),
  EXCLUDE USING gist (driver_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
);
CREATE INDEX driver_shifts_starts_at_idx ON public.driver_shifts (starts_at);
ALTER TABLE public.driver_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_shifts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.driver_shifts FROM PUBLIC, anon, authenticated;

-- A dispatch task with an assigned driver and a precise window is an existing planned shift.
-- Import available windows without creating attendance or assigning overlapping work.
WITH dispatch AS (
  SELECT task.*, regexp_match(task.time_range, '^([0-2][0-9]:[0-5][0-9])\s*[–—-]\s*([0-2][0-9]:[0-5][0-9])$') AS times
  FROM public.dispatch_tasks task WHERE driver_id IS NOT NULL
    AND task.time_range ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]\s*[–—-]\s*(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'
), windows AS (
  SELECT dispatch.*, times[1]::time AS starts, times[2]::time AS ends
  FROM dispatch WHERE times IS NOT NULL AND times[1] <> times[2]
)
INSERT INTO public.driver_shifts (id, driver_id, shift, starts_at, ends_at, location, duties)
SELECT 'CL-' || upper(left(md5(id), 20)), driver_id, CASE WHEN shift = 'Ca tối' THEN 'Ca đêm' ELSE shift END,
  (service_date + starts) AT TIME ZONE 'Asia/Ho_Chi_Minh',
  (service_date + ends + CASE WHEN ends < starts THEN interval '1 day' ELSE interval '0' END) AT TIME ZONE 'Asia/Ho_Chi_Minh',
  origin, left(route_code || ' · ' || origin || ' → ' || destination, 250)
FROM windows ORDER BY service_date, starts, id ON CONFLICT DO NOTHING;

COMMIT;
