-- One-time intake of advertised times. No dated inventory is implied.
-- https://kumhosamco.com.vn/xe-khach-sai-gon-buon-ma-thuot/
BEGIN;
INSERT INTO public.ticket_routes(id,origin,destination,duration_label) VALUES
 ('RT-MDC-LD','Bến xe Miền Đông cũ (TP.HCM)','Văn phòng Lê Duẩn (Buôn Ma Thuột)','7 giờ 30 phút – 8 giờ'),
 ('RT-LD-MDC','Văn phòng Lê Duẩn (Buôn Ma Thuột)','Bến xe Miền Đông cũ (TP.HCM)','7 giờ 30 phút – 8 giờ')
ON CONFLICT(id) DO NOTHING;
WITH timetable(route_id,departure) AS (VALUES
  ('RT-MDC-LD','09:00'),('RT-MDC-LD','14:00'),('RT-MDC-LD','21:30'),
  ('RT-MDC-LD','22:00'),('RT-MDC-LD','22:15'),('RT-MDC-LD','22:30'),
  ('RT-LD-MDC','09:00'),('RT-LD-MDC','12:30'),('RT-LD-MDC','21:00'),
  ('RT-LD-MDC','22:15'),('RT-LD-MDC','22:30'),('RT-LD-MDC','22:45'))
INSERT INTO public.service_calendar(route_id,service_date,departure,source_url)
SELECT route_id,day::date,departure::time,'https://kumhosamco.com.vn/xe-khach-sai-gon-buon-ma-thuot/'
FROM timetable CROSS JOIN generate_series(timestamp '2026-12-15',timestamp '2026-12-31',interval '1 day') day
ON CONFLICT(route_id,service_date,departure) DO NOTHING;
COMMIT;
