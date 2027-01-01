-- Live updates and scheduled jobs.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Realtime: Row Level Security also decides who receives these changes.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.mothers, public.appointments, public.message_logs, public.scheduled_messages;

-- ---------------------------------------------------------------------------
-- Reminder job
-- ---------------------------------------------------------------------------
-- Calls the process-reminders Edge Function, but only when there is something to do.
-- The address and the secret come from Vault (see db.vault in supabase/config.jsonc).
-- The secret opens this one function only. It is not a Supabase API key, because pg_net keeps
-- request headers in a table until the request has been sent.
create function private.run_due_reminders()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not (select reminders_enabled from public.system_settings) then return; end if;

  if not exists (
    select 1 from public.scheduled_messages
    where (status = 'pending' and scheduled_for <= now())
       or (status = 'processing' and locked_at < now() - interval '10 minutes')
  ) then return; end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then
    raise exception 'Vault secrets project_url and cron_secret are missing. See docs/DEPLOYMENT.md.';
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/process-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := '{"trigger":"cron"}'::jsonb,
    timeout_milliseconds := 60000
  );
end $$;

-- ---------------------------------------------------------------------------
-- Daily clean-up: keeps message content no longer than the settings allow.
-- ---------------------------------------------------------------------------
create function private.run_housekeeping()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_days integer := (select message_retention_days from public.system_settings);
begin
  update public.message_logs
  set body = null, body_erased_at = now()
  where body is not null and created_at < now() - make_interval(days => v_days);

  delete from public.webhook_events where received_at < now() - make_interval(days => v_days);
  delete from public.sms_sessions where expires_at < now() - interval '7 days';
  delete from public.reminder_runs where started_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '14 days';
end $$;

select cron.schedule('afyatech-reminders', '*/5 * * * *', 'select private.run_due_reminders()');
-- 00:20 UTC is 03:20 in Nairobi.
select cron.schedule('afyatech-housekeeping', '20 0 * * *', 'select private.run_housekeeping()');

-- What pg_cron itself recorded about the reminder job, for the settings page.
create function public.scheduler_status()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.is_admin() then
    raise exception 'Only an administrator can view this.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'scheduled', true,
    'active', j.active,
    'schedule', j.schedule,
    'last_run_at', d.start_time,
    'last_run_status', d.status,
    'last_run_message', d.return_message,
    'secrets_ready', (
      select count(*) = 2 from vault.decrypted_secrets
      where name in ('project_url', 'cron_secret') and coalesce(decrypted_secret, '') <> ''
    )
  ) into v_result
  from cron.job j
  left join lateral (
    select start_time, status, return_message from cron.job_run_details
    where jobid = j.jobid order by start_time desc limit 1
  ) d on true
  where j.jobname = 'afyatech-reminders';
  return coalesce(v_result, jsonb_build_object('scheduled', false));
end $$;

revoke execute on function private.run_due_reminders(), private.run_housekeeping() from public, anon, authenticated;
revoke execute on function public.scheduler_status() from public, anon;
grant execute on function public.scheduler_status() to authenticated;
