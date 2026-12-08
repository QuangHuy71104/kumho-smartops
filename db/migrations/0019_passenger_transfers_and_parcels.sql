-- KSOps migration 0019: record passenger shuttle requests and parcels.
BEGIN;

ALTER TABLE public.ticket_bookings
  ADD COLUMN customer_email varchar(320) NOT NULL DEFAULT '',
  ADD COLUMN transfer_address varchar(300),
  ADD COLUMN transfer_fee integer NOT NULL DEFAULT 0,
  ADD COLUMN parcel_quantity integer NOT NULL DEFAULT 0 CHECK (parcel_quantity BETWEEN 0 AND 99),
  ADD COLUMN parcel_note varchar(500) NOT NULL DEFAULT '',
  ADD CONSTRAINT ticket_bookings_transfer_details_check CHECK (
    (transfer_address IS NULL AND transfer_fee = 0)
    OR (transfer_address IS NOT NULL AND length(btrim(transfer_address)) >= 5 AND transfer_fee = 30000)
  ),
  ADD CONSTRAINT ticket_bookings_parcel_note_check CHECK (parcel_quantity > 0 OR parcel_note = '');

COMMIT;
