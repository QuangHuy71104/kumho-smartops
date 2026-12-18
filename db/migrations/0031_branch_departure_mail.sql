-- KSOps migration 0031: scoped staff access, departure reconciliation and delivery outbox.
BEGIN;
SET LOCAL lock_timeout = '4s';
CREATE ROLE ksops_branch NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT ksops_branch TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO ksops_branch;

CREATE FUNCTION public.ksops_branch_id() RETURNS text LANGUAGE sql STABLE
 SET search_path=pg_catalog AS $$ SELECT nullif(current_setting('ksops.branch',true),'') $$;
REVOKE ALL ON FUNCTION public.ksops_branch_id() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksops_branch_id() TO ksops_branch;

ALTER TABLE public.booking_seats ADD COLUMN absent_at timestamptz, ADD COLUMN absent_by uuid,
 ADD CONSTRAINT seat_presence CHECK ((absent_at IS NULL) = (absent_by IS NULL) AND (absent_at IS NULL OR checked_in_at IS NULL));
ALTER TABLE public.ticket_trips ALTER COLUMN branch_id SET DEFAULT nullif(current_setting('ksops.branch',true),'');
ALTER TABLE public.vehicles ALTER COLUMN branch_id SET DEFAULT nullif(current_setting('ksops.branch',true),'');
DO $$
DECLARE tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['drivers','customers','customer_support_requests','transport_orders','contract_requests',
    'invoices','maintenance_schedule','dispatch_tasks','cash_sessions']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN branch_id varchar(24) REFERENCES public.branches(id)',tab);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN branch_id SET DEFAULT nullif(current_setting(''ksops.branch'',true),'''')',tab);
  END LOOP;
END $$;
-- Preserve unknown ownership. Only an exact and unique name is suitable for automatic linking.
UPDATE public.vehicles v SET branch_id=b.id FROM public.branches b WHERE v.branch_id IS NULL AND v.depot=b.name
 AND v.organization_id=b.organization_id AND (SELECT count(*) FROM public.branches x WHERE x.name=v.depot)=1;
UPDATE public.drivers d SET branch_id=b.id FROM public.branches b WHERE d.home_base=b.name
 AND d.organization_id=b.organization_id AND (SELECT count(*) FROM public.branches x WHERE x.name=d.home_base)=1;
UPDATE public.dispatch_tasks a SET branch_id=v.branch_id FROM public.vehicles v WHERE v.id=a.vehicle_id AND v.branch_id IS NOT NULL;
UPDATE public.cash_sessions c SET branch_id=m.branch_id FROM public.staff_members m WHERE m.user_id=c.cashier;

DO $$
DECLARE tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['drivers','vehicles','ticket_trips','customers','customer_support_requests','transport_orders',
  'contract_requests','invoices','maintenance_schedule','dispatch_tasks','cash_sessions','staff_members']
  LOOP
    EXECUTE format('CREATE INDEX ON public.%I(branch_id)',tab);
    EXECUTE format('CREATE POLICY branch_records ON public.%I TO ksops_branch USING (branch_id=public.ksops_branch_id()) WITH CHECK (branch_id=public.ksops_branch_id())',tab);
  END LOOP;
  FOREACH tab IN ARRAY ARRAY['ticket_bookings','trip_reserved_seats','trip_incidents','trip_positions','trip_costs','parcel_waybills','passenger_booking_order_items']
  LOOP
    EXECUTE format('CREATE POLICY branch_trips ON public.%I TO ksops_branch USING (EXISTS(SELECT FROM public.ticket_trips t WHERE t.id=trip_id))',tab);
  END LOOP;
  FOREACH tab IN ARRAY ARRAY['driver_shifts','driver_documents','driver_schedules']
  LOOP
    EXECUTE format('CREATE POLICY branch_drivers ON public.%I TO ksops_branch USING (EXISTS(SELECT FROM public.drivers d WHERE d.id=driver_id))',tab);
  END LOOP;
  FOREACH tab IN ARRAY ARRAY['customer_tags','customer_phone_numbers','customer_orders','customer_service_feedback']
  LOOP
    EXECUTE format('CREATE POLICY branch_clients ON public.%I TO ksops_branch USING (EXISTS(SELECT FROM public.customers c WHERE c.id=customer_id))',tab);
  END LOOP;
END $$;
CREATE POLICY linked_customers ON public.customers FOR SELECT TO ksops_branch USING
 (EXISTS(SELECT FROM public.ticket_bookings b WHERE b.customer_profile_id=customers.id OR b.customer_auth_user_id=customers.auth_user_id));
CREATE POLICY branch_account ON public.app_user_profiles TO ksops_branch USING
 (EXISTS(SELECT FROM public.customers c WHERE c.auth_user_id=app_user_profiles.auth_user_id)
  OR EXISTS(SELECT FROM public.staff_members m WHERE m.user_id=app_user_profiles.auth_user_id));
CREATE POLICY branch_station ON public.branches FOR SELECT TO ksops_branch USING (id=public.ksops_branch_id());
CREATE POLICY branch_maintenance ON public.maintenance_orders TO ksops_branch USING (EXISTS(SELECT FROM public.vehicles v WHERE v.id=vehicle_id));
CREATE POLICY branch_checklist ON public.maintenance_checklist_items TO ksops_branch USING (EXISTS(SELECT FROM public.maintenance_orders o WHERE o.id=maintenance_order_id));
CREATE POLICY branch_orders ON public.passenger_booking_orders TO ksops_branch USING
 (EXISTS(SELECT FROM public.ticket_bookings b WHERE b.customer_order_id=passenger_booking_orders.id));
CREATE POLICY branch_payments ON public.passenger_order_payments TO ksops_branch USING
 (EXISTS(SELECT FROM public.passenger_booking_orders o WHERE o.id=order_id));
CREATE POLICY branch_seats ON public.booking_seats TO ksops_branch USING
 (EXISTS(SELECT FROM public.ticket_bookings b WHERE b.id=booking_id));
CREATE POLICY branch_reviews ON public.trip_reviews FOR SELECT TO ksops_branch USING
 (EXISTS(SELECT FROM public.ticket_bookings b WHERE b.id=booking_id));
CREATE POLICY branch_cash ON public.cash_movements TO ksops_branch USING (EXISTS(SELECT FROM public.cash_sessions c WHERE c.id=session_id));
CREATE POLICY branch_redemptions ON public.fare_redemptions FOR SELECT TO ksops_branch USING
 (EXISTS(SELECT FROM public.passenger_booking_orders o WHERE o.id=order_id));
CREATE POLICY branch_routes ON public.ticket_routes FOR SELECT TO ksops_branch USING (true);
CREATE POLICY branch_add_routes ON public.ticket_routes FOR INSERT TO ksops_branch WITH CHECK (true);
CREATE POLICY branch_calendar ON public.service_calendar TO ksops_branch USING
 (trip_id IS NULL OR EXISTS(SELECT FROM public.ticket_trips t WHERE t.id=trip_id));
CREATE POLICY staff_audit ON public.ops_history FOR INSERT TO ksops_branch WITH CHECK (actor=nullif(current_setting('ksops.actor',true),'')::uuid);
CREATE POLICY staff_alert ON public.passenger_alerts FOR INSERT TO ksops_branch WITH CHECK (true);

GRANT SELECT ON public.branches,public.staff_members,public.app_user_profiles,public.passenger_order_payments,
 public.customer_orders,public.fare_redemptions,public.maintenance_schedule,public.maintenance_orders,public.trip_reviews,
 public.driver_schedules,public.report_snapshots,public.route_performance,public.service_performance TO ksops_branch;
GRANT UPDATE(phone,updated_at) ON public.app_user_profiles TO ksops_branch;
-- FOR SHARE needs an UPDATE privilege, but this role must never edit a staff assignment.
GRANT UPDATE(enabled) ON public.staff_members TO ksops_branch;
CREATE POLICY no_staff_edit ON public.staff_members AS RESTRICTIVE FOR UPDATE TO ksops_branch USING (true) WITH CHECK (false);
GRANT DELETE ON public.booking_seats, public.transport_orders, public.contract_requests TO ksops_branch;
GRANT SELECT,INSERT ON public.ticket_routes TO ksops_branch;
GRANT SELECT,UPDATE ON public.service_calendar,public.passenger_booking_orders,public.passenger_booking_order_items,
 public.invoices,public.maintenance_checklist_items,public.customer_support_requests TO ksops_branch;
GRANT SELECT,INSERT,UPDATE ON public.ticket_trips,public.ticket_bookings,public.booking_seats,public.trip_incidents,
 public.trip_costs,public.parcel_waybills,public.cash_sessions,public.cash_movements,public.vehicles,public.drivers,
 public.driver_shifts,public.driver_documents,public.customers,public.customer_phone_numbers,public.customer_service_feedback,
 public.contract_requests,public.transport_orders TO ksops_branch;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.dispatch_tasks,public.trip_reserved_seats,public.trip_positions,public.customer_tags TO ksops_branch;
GRANT INSERT ON public.ops_history,public.passenger_alerts TO ksops_branch;
GRANT EXECUTE ON FUNCTION public.ticket_trip_crew_available(public.ticket_trips) TO ksops_branch;

-- An order paid as a unit cannot be finalized using only a branch's subset of tickets.
CREATE FUNCTION public.ksops_whole_order(ref text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path=pg_catalog,public AS $$
 SELECT NOT EXISTS(SELECT FROM public.ticket_bookings b JOIN public.ticket_trips t ON t.id=b.trip_id
   WHERE b.customer_order_id=ref AND t.branch_id IS DISTINCT FROM public.ksops_branch_id())
$$;
REVOKE ALL ON FUNCTION public.ksops_whole_order(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksops_whole_order(text) TO ksops_branch;

CREATE FUNCTION public.check_departure() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.status='departed' AND OLD.status IS DISTINCT FROM NEW.status AND (
  EXISTS(SELECT FROM public.ticket_bookings b JOIN public.booking_seats s ON s.booking_id=b.id
    WHERE b.trip_id=NEW.id AND b.status='Đã giữ chỗ' AND s.checked_in_at IS NULL AND s.absent_at IS NULL)
  OR EXISTS(SELECT FROM public.parcel_waybills w WHERE w.trip_id=NEW.id AND w.stage='received')
 ) THEN RAISE EXCEPTION 'DEPARTURE_INCOMPLETE' USING ERRCODE='P4104'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_departure BEFORE UPDATE OF status ON public.ticket_trips FOR EACH ROW EXECUTE FUNCTION public.check_departure();

CREATE TABLE public.ticket_mail (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id varchar(32) NOT NULL REFERENCES public.ticket_bookings(id) ON DELETE CASCADE,
 event text NOT NULL CHECK(event IN ('paid','changed','cancelled','reminder','refund')),
 trip_id varchar(24) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), next_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0, delivered_at timestamptz, skipped_at timestamptz, last_error text
);
ALTER TABLE public.ticket_mail ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_mail FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.ticket_mail FROM PUBLIC,anon,authenticated;
CREATE UNIQUE INDEX one_reminder ON public.ticket_mail(booking_id,trip_id) WHERE event='reminder';
CREATE INDEX mail_ready ON public.ticket_mail(next_at) WHERE delivered_at IS NULL AND skipped_at IS NULL;
CREATE FUNCTION public.queue_ticket_mail() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE kind text;
BEGIN
 IF NEW.customer_auth_user_id IS NULL OR NEW.customer_order_id IS NULL THEN RETURN NULL; END IF;
 kind:=CASE
  WHEN NEW.refund_status='refunded' AND OLD.refund_status IS DISTINCT FROM NEW.refund_status THEN 'refund'
  WHEN NEW.status='Đã hủy' AND OLD.status IS DISTINCT FROM NEW.status THEN 'cancelled'
  WHEN NEW.payment_status='Đã thanh toán' AND OLD.payment_status IS DISTINCT FROM NEW.payment_status THEN 'paid'
  WHEN OLD.trip_id IS DISTINCT FROM NEW.trip_id AND TG_OP='UPDATE' THEN 'changed' END;
 IF kind IS NOT NULL THEN INSERT INTO public.ticket_mail(booking_id,event,trip_id) VALUES(NEW.id,kind,NEW.trip_id); END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.queue_ticket_mail() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER queue_mail AFTER INSERT OR UPDATE ON public.ticket_bookings FOR EACH ROW EXECUTE FUNCTION public.queue_ticket_mail();
CREATE FUNCTION public.queue_itinerary_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.status IN ('scheduled','boarding') AND (NEW.service_date, NEW.departure_time, NEW.pickup_point, NEW.dropoff_point)
 IS DISTINCT FROM (OLD.service_date, OLD.departure_time, OLD.pickup_point, OLD.dropoff_point) THEN
   INSERT INTO public.ticket_mail(booking_id,event,trip_id)
   SELECT b.id,'changed',NEW.id FROM public.ticket_bookings b WHERE b.trip_id=NEW.id AND b.status='Đã giữ chỗ'
   AND b.customer_auth_user_id IS NOT NULL AND b.customer_order_id IS NOT NULL;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.queue_itinerary_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER itinerary_mail AFTER UPDATE OF service_date,departure_time,pickup_point,dropoff_point ON public.ticket_trips
 FOR EACH ROW EXECUTE FUNCTION public.queue_itinerary_change();
COMMIT;
