-- KSOps migration 0013: editable passenger profile fields and a private avatar.

BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.app_user_profiles
  ADD COLUMN preferred_name varchar(100) CHECK (char_length(btrim(preferred_name)) >= 2),
  ADD COLUMN gender varchar(16) CHECK (gender IN ('male', 'female', 'other', 'undisclosed')),
  ADD COLUMN birth_date date,
  ADD COLUMN address varchar(300),
  ADD COLUMN occupation varchar(100),
  ADD COLUMN avatar_webp bytea CHECK (octet_length(avatar_webp) BETWEEN 1 AND 262144);

COMMIT;
