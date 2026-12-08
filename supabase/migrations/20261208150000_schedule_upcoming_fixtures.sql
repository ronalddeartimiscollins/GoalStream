-- Keep GoalStream's global upcoming fixture window populated with one quota-aware
-- API-Football request per day. The cron secret and project URL stay in Vault.
do $$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'goalstream-upcoming-fixtures';

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'goalstream-upcoming-fixtures',
    '0 3 * * *',
    $cron$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'goalstream_project_url') || '/functions/v1/sync-football',
        body := '{"mode":"upcoming"}'::jsonb,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'goalstream_publishable_key'),
          'x-goalstream-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'goalstream_cron_secret')
        ),
        timeout_milliseconds := 120000
      );
    $cron$
  );
end
$$;
