-- Run once on the primary Supabase project after setting the server and Vault secrets.
-- Re-running this named job updates its schedule. Deleting the Vault secret stops delivery.
BEGIN;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name='ksops_alert_job_secret'
                 AND length(decrypted_secret)>=32) THEN
    RAISE EXCEPTION 'Missing ksops_alert_job_secret in Vault';
  END IF;
END $$;
SELECT cron.schedule('ksops-ticket-notifications','*/5 * * * *',$job$
 SELECT net.http_post(
   url := 'https://kumho-smartops.vercel.app/api/internal/alerts',
   headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||decrypted_secret),
   body := '{}'::jsonb, timeout_milliseconds := 90000
 )
 FROM vault.decrypted_secrets WHERE name='ksops_alert_job_secret' AND length(decrypted_secret)>=32;
$job$);
COMMIT;
