-- Expand the KumhoGo demo roster and complete its existing seeded profiles.
WITH roster (number, full_name, shift, home_base) AS (
  VALUES
    (13, 'Nguyễn Gia Khánh', 'Ca sáng', 'Bến xe Miền Đông Mới'),
    (14, 'Trần Hữu Phong', 'Ca đêm', 'Bến xe Miền Đông Mới'),
    (15, 'Lê Quang Duy', 'Ca chiều', 'Bãi xe Bình Tân'),
    (16, 'Phạm Nhật Minh', 'Ca sáng', 'Bến xe Miền Tây'),
    (17, 'Võ Thanh Bình', 'Ca chiều', 'Bến xe Miền Tây'),
    (18, 'Đỗ Anh Vũ', 'Ca đêm', 'Bến xe Miền Tây'),
    (19, 'Bùi Quốc Đạt', 'Linh hoạt', 'Kho trung chuyển Sóng Thần'),
    (20, 'Huỳnh Tuấn Kiệt', 'Ca sáng', 'Bến xe Liên tỉnh Đà Lạt'),
    (21, 'Nguyễn Văn Khôi', 'Ca đêm', 'Bến xe Liên tỉnh Đà Lạt'),
    (22, 'Phan Minh Tài', 'Ca sáng', 'Bến xe Bắc Phan Thiết'),
    (23, 'Hoàng Thành Nhân', 'Ca chiều', 'Bến xe Bắc Phan Thiết'),
    (24, 'Đặng Duy Cường', 'Ca đêm', 'Bến xe phía Nam Buôn Ma Thuột'),
    (25, 'Vũ Hoàng Lâm', 'Ca sáng', 'Bến xe Trung tâm Cần Thơ'),
    (26, 'Dương Quốc Thịnh', 'Ca chiều', 'Bến xe Trung tâm Cần Thơ'),
    (27, 'Trương Đức Hải', 'Ca đêm', 'Bến xe Rạch Giá'),
    (28, 'Mai Thanh Hải', 'Ca sáng', 'Bến xe Hà Tiên'),
    (29, 'Lý Minh Tân', 'Ca chiều', 'Bến xe Kiên Lương'),
    (30, 'Hồ Trọng Nghĩa', 'Ca đêm', 'Bến xe Kiên Lương')
), new_drivers AS (
  INSERT INTO public.drivers (id, organization_id, full_name, availability, shift, shift_window, license_class,
    license_expiry, compliance_percent, hours_this_week, current_assignment, home_base)
  SELECT 'NVTX-' || lpad(number::text, 4, '0'), org.id, full_name, 'Chờ xác minh', shift,
    CASE shift WHEN 'Ca sáng' THEN '06:00–14:00' WHEN 'Ca chiều' THEN '14:00–22:00'
      WHEN 'Ca đêm' THEN '22:00–06:00' ELSE 'Theo điều phối' END,
    CASE WHEN shift = 'Linh hoạt' THEN 'Hạng C' ELSE 'Hạng D' END,
    make_date(2028 + number % 3, number % 12 + 1, number % 27 + 1), 0, 0, 'Chưa phân công', home_base
  FROM roster CROSS JOIN public.organizations org WHERE org.id = 'KSO-TRANSPORT'
  ON CONFLICT (id) DO NOTHING
  RETURNING id
)
INSERT INTO public.driver_documents (driver_id, document_name, verification_state, note, sort_order)
SELECT driver.id, document.name, 'Cần bổ sung', 'Chờ nộp giấy tờ để xác minh', document.position
FROM new_drivers driver CROSS JOIN (VALUES
  ('Giấy phép lái xe', 1), ('Giấy khám sức khỏe', 2), ('Chứng nhận an toàn', 3)
) AS document(name, position)
ON CONFLICT (driver_id, document_name) DO NOTHING;

-- Use reserved contact details. Update only missing fields of the known fixture IDs.
WITH fixtures AS (
  SELECT number, 'NVTX-' || lpad(number::text, 4, '0') AS id FROM generate_series(1, 30) AS numbers(number)
)
UPDATE public.drivers driver SET
  phone = CASE WHEN nullif(btrim(driver.phone), '') IS NULL
    THEN '+1202555' || lpad((100 + fixture.number)::text, 4, '0') ELSE driver.phone END,
  email = CASE WHEN nullif(btrim(driver.email), '') IS NULL
    THEN lower(driver.id) || '@example.invalid' ELSE driver.email END,
  birth_date = coalesce(driver.birth_date, make_date(1974 + (fixture.number * 7 % 23), fixture.number % 12 + 1, fixture.number * 3 % 27 + 1)),
  address = CASE WHEN nullif(btrim(driver.address), '') IS NULL
    THEN 'Khu vực ' || driver.home_base || ' (địa chỉ mẫu)' ELSE driver.address END,
  license_number = CASE WHEN nullif(btrim(driver.license_number), '') IS NULL
    THEN 'DEMO-' || driver.id ELSE driver.license_number END,
  updated_at = now()
FROM fixtures fixture
WHERE driver.id = fixture.id AND driver.organization_id = 'KSO-TRANSPORT'
  AND (nullif(btrim(driver.phone), '') IS NULL OR nullif(btrim(driver.email), '') IS NULL OR driver.birth_date IS NULL
    OR nullif(btrim(driver.address), '') IS NULL OR nullif(btrim(driver.license_number), '') IS NULL);
