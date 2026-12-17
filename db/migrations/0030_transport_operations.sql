-- KSOps migration 0030: operational trips, staff, passenger events and settlement.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.app_user_profiles DROP CONSTRAINT app_user_profiles_role_check,
  ADD CHECK (role IN ('customer','manager','ticket_agent','dispatcher','accountant','driver'));
ALTER TABLE public.branches ADD COLUMN contact_phone text, ADD COLUMN address text;
CREATE TABLE public.staff_members (
  user_id uuid PRIMARY KEY REFERENCES public.app_user_profiles(auth_user_id) ON DELETE CASCADE,
  branch_id varchar(24) NOT NULL REFERENCES public.branches(id),
  driver_id varchar(24) UNIQUE REFERENCES public.drivers(id),
  job text NOT NULL, phone text NOT NULL, hired date NOT NULL, enabled boolean NOT NULL DEFAULT true
);
ALTER TABLE public.vehicles ADD COLUMN retired_at timestamptz, ADD COLUMN branch_id varchar(24) REFERENCES public.branches(id);
ALTER TABLE public.ticket_trips ADD COLUMN branch_id varchar(24) REFERENCES public.branches(id),
  ADD COLUMN accepted_at timestamptz, ADD COLUMN departed_at timestamptz, ADD COLUMN finished_at timestamptz,
  ADD COLUMN settled_at timestamptz, ADD COLUMN final_km integer;
CREATE TABLE public.service_calendar (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  route_id varchar(24) NOT NULL REFERENCES public.ticket_routes(id),
  service_date date NOT NULL, departure time NOT NULL, source_url text NOT NULL,
  trip_id varchar(24) UNIQUE REFERENCES public.ticket_trips(id), UNIQUE(route_id, service_date, departure)
);
CREATE TABLE public.trip_positions (
  trip_id varchar(24) PRIMARY KEY REFERENCES public.ticket_trips(id), latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180), recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.trip_incidents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, trip_id varchar(24) NOT NULL REFERENCES public.ticket_trips(id),
  description text NOT NULL, resolution text, created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz
);
CREATE TABLE public.trip_costs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, trip_id varchar(24) NOT NULL REFERENCES public.ticket_trips(id),
  category text NOT NULL, amount bigint NOT NULL CHECK(amount>0), receipt text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(trip_id,receipt)
);
CREATE TABLE public.cash_sessions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, cashier uuid NOT NULL REFERENCES public.app_user_profiles(auth_user_id),
  opening bigint NOT NULL CHECK (opening>=0), counted bigint CHECK(counted>=0), opened_at timestamptz DEFAULT now() NOT NULL,
  closed_at timestamptz, accepted_at timestamptz, accepted_by uuid, note text
);
CREATE UNIQUE INDEX one_open_cash_session ON public.cash_sessions(cashier) WHERE closed_at IS NULL;
CREATE TABLE public.cash_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, session_id bigint NOT NULL REFERENCES public.cash_sessions(id),
  amount bigint NOT NULL CHECK(amount<>0), reason text NOT NULL, booking_id varchar(32), created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(booking_id,reason)
);
ALTER TABLE public.ticket_bookings DROP CONSTRAINT ticket_booking_refund_check,
  ADD CONSTRAINT ticket_booking_refund_check CHECK (
    (refund_status IS NULL AND refund_amount IS NULL AND refund_reference IS NULL AND refunded_at IS NULL AND refunded_by IS NULL)
    OR (refund_status IS NOT NULL AND status = 'Đã hủy' AND payment_status = 'Đã thanh toán' AND
      ((refund_status = 'pending' AND refund_amount IS NULL AND refund_reference IS NULL AND refunded_at IS NULL AND refunded_by IS NULL)
       OR (refund_status = 'refunded' AND refund_amount IS NOT NULL AND refund_amount > 0 AND refund_amount <= total_amount
       AND nullif(btrim(refund_reference), '') IS NOT NULL AND refunded_at IS NOT NULL AND refunded_by IS NOT NULL)))),
  ADD COLUMN collected_at timestamptz, ADD COLUMN shuttle_status text,
  ADD COLUMN shuttle_vehicle varchar(20) REFERENCES public.vehicles(id),
  ADD COLUMN shuttle_driver varchar(24) REFERENCES public.drivers(id), ADD COLUMN pickup_at timestamptz;
CREATE TABLE public.ops_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor uuid, entity text NOT NULL, item text NOT NULL,
  action text NOT NULL, description text, happened_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.passenger_alerts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES public.app_user_profiles(auth_user_id) ON DELETE CASCADE,
  message text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), seen_at timestamptz, mailed_at timestamptz, dedup text UNIQUE
);
CREATE INDEX passenger_alerts_user ON public.passenger_alerts(user_id,id DESC);
CREATE TABLE public.fare_offers (
  code text PRIMARY KEY CHECK(code ~ '^[A-Z0-9]{4,20}$'),
  starts date NOT NULL, ends date NOT NULL CHECK(ends>=starts),
  percent integer NOT NULL CHECK(percent BETWEEN 1 AND 50),
  max_saving integer NOT NULL CHECK(max_saving>0), min_spend bigint NOT NULL CHECK(min_spend>=0),
  quota integer NOT NULL CHECK(quota>0), enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE public.fare_redemptions (
  code text NOT NULL REFERENCES public.fare_offers(code), user_id uuid NOT NULL REFERENCES public.app_user_profiles(auth_user_id),
  order_id varchar(48) UNIQUE NOT NULL REFERENCES public.passenger_booking_orders(id),
  saved integer NOT NULL CHECK(saved>0), PRIMARY KEY(code,user_id)
);
CREATE TABLE public.trip_reviews (
  booking_id varchar(32) PRIMARY KEY REFERENCES public.ticket_bookings(id), scores smallint[] NOT NULL
  CHECK (cardinality(scores) IN (5,6) AND 1 <= ALL(scores) AND 5 >= ALL(scores)),
  comment text, created_at timestamptz DEFAULT now()
);
CREATE TABLE public.parcel_waybills (
  code text PRIMARY KEY, trip_id varchar(24) NOT NULL REFERENCES public.ticket_trips(id), sender text NOT NULL,
  sender_phone text NOT NULL, recipient text NOT NULL, recipient_phone text NOT NULL, contents text NOT NULL,
  weight numeric(9,2) NOT NULL CHECK (weight>0), charge bigint NOT NULL CHECK(charge>=0), cod bigint NOT NULL CHECK(cod>=0),
  stage text NOT NULL CHECK(stage IN ('received','loaded','delivered','settled')), created_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz
);
DO $$
DECLARE tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['staff_members','service_calendar','trip_positions','trip_incidents','trip_costs','cash_sessions',
      'cash_movements','fare_offers','fare_redemptions','ops_history','passenger_alerts','trip_reviews','parcel_waybills']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tab);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',tab);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated',tab);
  END LOOP;
END $$;

CREATE FUNCTION public.log_operating_change() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  data jsonb := coalesce(to_jsonb(NEW),to_jsonb(OLD));
  previous jsonb := to_jsonb(OLD);
  actor_id uuid := nullif(current_setting('ksops.actor',true),'')::uuid;
  fields text;
BEGIN
  SELECT string_agg(k, ', ' ORDER BY k) INTO fields FROM jsonb_object_keys(data) AS k
    WHERE previous -> k IS DISTINCT FROM data -> k AND k NOT IN ('updated_at','created_at','boarding_token');
  INSERT INTO public.ops_history(actor,entity,item,action,description)
  VALUES (coalesce(actor_id,(data->>'checked_in_by')::uuid,(data->>'refunded_by')::uuid,(data->>'resolved_by')::uuid,
                   (data->>'customer_auth_user_id')::uuid,(data->>'auth_user_id')::uuid),
          TG_TABLE_NAME,coalesce(data->>'id',data->>'code',data->>'user_id',data->>'booking_id',data->>'reference','—'),
          TG_OP,fields);
  RETURN NULL;
END $$;
DO $$
DECLARE tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['ticket_trips','ticket_bookings','driver_shifts','drivers','vehicles','customers','invoices',
      'transport_orders','contract_requests','customer_support_requests','staff_members','branches','cash_sessions','cash_movements',
      'trip_incidents','trip_costs','fare_offers','fare_redemptions','parcel_waybills','passenger_order_payments','booking_seats','maintenance_orders','dispatch_tasks']
  LOOP
    EXECUTE format('CREATE TRIGGER ops_log AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_operating_change()',tab);
  END LOOP;
END $$;

CREATE FUNCTION public.passenger_ticket_event() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog, public AS $$
DECLARE locked_at timestamptz; msg text; cash bigint; till bigint; actor uuid := nullif(current_setting('ksops.actor',true),'')::uuid;
BEGIN
  IF TG_OP='UPDATE' AND (NEW.status,NEW.payment_status,NEW.total_amount,NEW.trip_id,NEW.refund_status)
      IS DISTINCT FROM (OLD.status,OLD.payment_status,OLD.total_amount,OLD.trip_id,OLD.refund_status) THEN
    SELECT settled_at INTO locked_at FROM public.ticket_trips WHERE id=OLD.trip_id FOR SHARE;
    IF locked_at IS NOT NULL THEN
      RAISE EXCEPTION 'TRIP_SETTLED' USING ERRCODE='P4102';
    END IF;
    IF (NEW.trip_id,NEW.total_amount) IS DISTINCT FROM (OLD.trip_id,OLD.total_amount)
       AND EXISTS(SELECT FROM public.fare_redemptions WHERE order_id=OLD.customer_order_id) THEN
      RAISE EXCEPTION 'OFFER_LOCKED' USING ERRCODE='P4103';
    END IF;
  END IF;
  IF NEW.payment_status='Đã thanh toán' AND OLD.payment_status IS DISTINCT FROM NEW.payment_status THEN
    NEW.collected_at := now(); msg := 'Đã ghi nhận thanh toán'; cash := NEW.total_amount;
  ELSIF NEW.refund_status='refunded' AND OLD.refund_status IS DISTINCT FROM NEW.refund_status THEN
    msg := 'Đã ghi nhận hoàn tiền'; cash := -NEW.refund_amount;
  ELSIF TG_OP='INSERT' THEN msg := 'Đã giữ chỗ';
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN msg := NEW.status;
  ELSIF NEW.trip_id IS DISTINCT FROM OLD.trip_id THEN msg := 'Đã đổi chuyến';
  ELSIF NEW.shuttle_status IS DISTINCT FROM OLD.shuttle_status THEN msg := 'Trung chuyển · ' || NEW.shuttle_status;
  END IF;
  IF actor IS NOT NULL AND NEW.payment_method='Tiền mặt' AND cash<>0 THEN
    SELECT id INTO till FROM public.cash_sessions WHERE cashier=actor AND closed_at IS NULL FOR UPDATE;
    IF till IS NULL THEN RAISE EXCEPTION 'CASH_SESSION_REQUIRED' USING ERRCODE='P4101'; END IF;
    INSERT INTO public.cash_movements(session_id,amount,reason,booking_id) VALUES(till,cash,msg,NEW.id);
  END IF;
  IF NEW.customer_auth_user_id IS NOT NULL AND msg IS NOT NULL THEN
    INSERT INTO public.passenger_alerts(user_id,message) VALUES(NEW.customer_auth_user_id,msg||' · '||NEW.id||' · '||NEW.route_label);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER passenger_ticket_event BEFORE INSERT OR UPDATE ON public.ticket_bookings
  FOR EACH ROW EXECUTE FUNCTION public.passenger_ticket_event();

CREATE FUNCTION public.trip_message() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog, public AS $$
DECLARE msg text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    msg := CASE NEW.status WHEN 'boarding' THEN 'Đang đón khách' WHEN 'departed' THEN 'Xe đã khởi hành'
      WHEN 'completed' THEN 'Đã đến nơi. Mời bạn đánh giá chuyến đi' WHEN 'cancelled' THEN 'Chuyến đã hủy' END;
  ELSIF NEW.crew_vehicle_id IS DISTINCT FROM OLD.crew_vehicle_id THEN msg := 'Xe được phân công · '||NEW.crew_vehicle_id;
  ELSIF NEW.sales_suspended_at IS DISTINCT FROM OLD.sales_suspended_at THEN
    msg := CASE WHEN NEW.sales_suspended_at IS NULL THEN 'Chuyến đã mở lại' ELSE 'Chuyến tạm ngưng nhận đặt vé. Vui lòng theo dõi thông báo' END;
  END IF;
  IF msg IS NOT NULL THEN
    INSERT INTO public.passenger_alerts (user_id,message)
    SELECT DISTINCT customer_auth_user_id, msg||' · '||route_label||' · '||NEW.service_date||' '||to_char(NEW.departure_time,'HH24:MI')
    FROM public.ticket_bookings WHERE trip_id=NEW.id AND status='Đã giữ chỗ' AND customer_auth_user_id IS NOT NULL;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER trip_message AFTER UPDATE ON public.ticket_trips FOR EACH ROW EXECUTE FUNCTION public.trip_message();
CREATE FUNCTION public.support_message() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog, public AS $$
BEGIN
  IF NEW.auth_user_id IS NOT NULL AND NEW.reply IS DISTINCT FROM OLD.reply AND NEW.reply IS NOT NULL AND NEW.contact_mode <> 'anonymous' THEN
    INSERT INTO public.passenger_alerts(user_id,message) VALUES(NEW.auth_user_id,'Bộ phận hỗ trợ đã phản hồi yêu cầu '||NEW.id);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER support_message AFTER UPDATE ON public.customer_support_requests FOR EACH ROW EXECUTE FUNCTION public.support_message();
COMMIT;
