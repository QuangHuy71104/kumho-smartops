-- KSOps migration 0029: staff roles and history of portal access changes.
BEGIN;

SET LOCAL lock_timeout = '5s';
ALTER TABLE public.app_user_profiles
  DROP CONSTRAINT app_user_profiles_role_check,
  ADD CONSTRAINT app_user_profiles_role_check
    CHECK (role IN ('customer', 'manager', 'ticket_agent', 'dispatcher', 'accountant'));

-- Preserve the audit trail independently of later Supabase Auth account deletions.
CREATE TABLE public.staff_role_changes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL,
  target_id uuid NOT NULL,
  old_role varchar(16) NOT NULL,
  new_role varchar(16) NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (actor_id <> target_id AND old_role <> new_role)
);
ALTER TABLE public.staff_role_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_role_changes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_role_changes FROM PUBLIC, anon, authenticated;

COMMIT;
