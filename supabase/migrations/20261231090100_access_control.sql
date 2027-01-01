-- Access control: who can reach which rows.
--
-- Two layers work together:
--   1. Grants decide which columns a signed-in user may touch at all.
--   2. Row Level Security decides which rows.
-- The service_role used by Edge Functions bypasses layer 2, so it never reaches the browser.

-- ---------------------------------------------------------------------------
-- Who is asking? Suspended users and accounts without a profile get null.
-- Security definer, so that these lookups do not depend on the policies that call them.
-- ---------------------------------------------------------------------------
create function private.current_app_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid()) and status = 'active'
$$;

create function private.current_facility_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select facility_id from public.profiles where id = (select auth.uid()) and status = 'active'
$$;

create function private.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.current_app_role() is not null
$$;

create function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'admin', false)
$$;

-- The facility whose maternal records the caller may use. Only health workers have one:
-- administrators are handled by is_admin(), and content reviewers get no access.
create function private.care_facility_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select facility_id from public.profiles
  where id = (select auth.uid()) and status = 'active' and role = 'health_worker'
$$;

revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;
revoke execute on all functions in schema private from public;
grant execute on function
  private.current_app_role(), private.current_facility_id(), private.is_staff(), private.is_admin(),
  private.care_facility_id()
to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants. Start from nothing, so the result does not depend on project defaults.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant select on public.facilities, public.profiles, public.mothers, public.pregnancies,
  public.appointments, public.message_templates, public.message_logs, public.consent_events,
  public.scheduled_messages, public.webhook_events, public.system_settings, public.reminder_runs,
  public.audit_logs
to authenticated;

grant insert (name, county, location, phone, opening_hours, opening_hours_sw, sms_note_en, sms_note_sw, status),
  update (name, county, location, phone, opening_hours, opening_hours_sw, sms_note_en, sms_note_sw, status)
on public.facilities to authenticated;

grant insert (id, full_name, email, role, facility_id, status, must_change_password, created_by),
  update (full_name, role, facility_id, status, must_change_password)
on public.profiles to authenticated;

-- consent_status is missing on purpose: it only changes through consent_events.
grant insert (id, facility_id, full_name, phone, preferred_language),
  update (facility_id, full_name, phone, preferred_language, status)
on public.mothers to authenticated;

grant insert (mother_id, lmp_date, due_date, due_date_basis, status, ended_on),
  update (lmp_date, due_date, due_date_basis, status, ended_on)
on public.pregnancies to authenticated;

grant insert (mother_id, pregnancy_id, facility_id, scheduled_at, type, notes),
  update (pregnancy_id, facility_id, scheduled_at, type, notes, status, cancel_reason)
on public.appointments to authenticated;

grant insert (mother_id, event_type, channel, recorded_by, note) on public.consent_events to authenticated;

grant insert (key, category, language, title, body, review_status, sort_order),
  update (category, title, body, review_status, is_published, sort_order, review_note)
on public.message_templates to authenticated;

grant update (demo_mode, default_language, reminders_enabled, reminder_lead_hours,
  second_reminder_lead_hours, send_window_start, send_window_end, max_send_attempts, message_retention_days)
on public.system_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security. A table with RLS on and no policy refuses everything.
-- There are no policies for anon and no delete policies at all.
--
-- "(select f())" makes Postgres work out the answer once per query instead of once per row.
-- ---------------------------------------------------------------------------
alter table public.facilities enable row level security;
alter table public.profiles enable row level security;
alter table public.mothers enable row level security;
alter table public.pregnancies enable row level security;
alter table public.appointments enable row level security;
alter table public.message_templates enable row level security;
alter table public.message_logs enable row level security;
alter table public.consent_events enable row level security;
alter table public.sms_sessions enable row level security;
alter table public.scheduled_messages enable row level security;
alter table public.webhook_events enable row level security;
alter table public.system_settings enable row level security;
alter table public.reminder_runs enable row level security;
alter table public.audit_logs enable row level security;

-- Facilities: names and contact details are operational, so every staff member can read them.
create policy "Staff can view facilities" on public.facilities
  for select to authenticated using ((select private.is_staff()));
create policy "Administrators can add facilities" on public.facilities
  for insert to authenticated with check ((select private.is_admin()));
create policy "Administrators can update facilities" on public.facilities
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Profiles: your own, your colleagues', or everyone's for an administrator.
create policy "Staff can view their own and their colleagues' profiles" on public.profiles
  for select to authenticated using (
    id = (select auth.uid())
    or (select private.is_admin())
    or facility_id = (select private.current_facility_id())
  );
create policy "Administrators can add profiles" on public.profiles
  for insert to authenticated with check ((select private.is_admin()));
-- Which columns a person may change on their own row is checked by a trigger.
create policy "Staff can update their own profile, administrators any" on public.profiles
  for update to authenticated
  using ((select private.is_admin()) or (id = (select auth.uid()) and (select private.is_staff())))
  with check ((select private.is_admin()) or (id = (select auth.uid()) and (select private.is_staff())));

-- Mothers: administrators, and health workers of the same facility.
create policy "Staff can view mothers of their facility" on public.mothers
  for select to authenticated
  using ((select private.is_admin()) or facility_id = (select private.care_facility_id()));
create policy "Staff can register mothers at their facility" on public.mothers
  for insert to authenticated
  with check ((select private.is_admin()) or facility_id = (select private.care_facility_id()));
create policy "Staff can update mothers of their facility" on public.mothers
  for update to authenticated
  using ((select private.is_admin()) or facility_id = (select private.care_facility_id()))
  with check ((select private.is_admin()) or facility_id = (select private.care_facility_id()));

-- Everything below hangs off a mother. The inner query is itself limited by the policy above,
-- so it reads as: you can reach a record if you can reach its mother.
create policy "Staff can view pregnancies of their mothers" on public.pregnancies
  for select to authenticated using (mother_id in (select id from public.mothers));
create policy "Staff can add pregnancies for their mothers" on public.pregnancies
  for insert to authenticated with check (mother_id in (select id from public.mothers));
create policy "Staff can update pregnancies of their mothers" on public.pregnancies
  for update to authenticated
  using (mother_id in (select id from public.mothers)) with check (mother_id in (select id from public.mothers));

create policy "Staff can view visits of their mothers" on public.appointments
  for select to authenticated using (mother_id in (select id from public.mothers));
create policy "Staff can book visits for their mothers" on public.appointments
  for insert to authenticated with check (mother_id in (select id from public.mothers));
create policy "Staff can update visits of their mothers" on public.appointments
  for update to authenticated
  using (mother_id in (select id from public.mothers)) with check (mother_id in (select id from public.mothers));

create policy "Staff can view consent history of their mothers" on public.consent_events
  for select to authenticated using (mother_id in (select id from public.mothers));
-- Reactivation events can only come from the SMS flow, so staff cannot write them.
create policy "Staff can record consent decisions made in person" on public.consent_events
  for insert to authenticated with check (
    mother_id in (select id from public.mothers)
    and channel = 'dashboard'
    and recorded_by = (select auth.uid())
    and event_type in ('opt_in', 'decline', 'opt_out')
  );

-- Messages are written by Edge Functions only. A message from an unregistered number has no
-- facility, so it is visible to administrators and to the person who simulated it.
create policy "Staff can view messages of their mothers" on public.message_logs
  for select to authenticated using (
    mother_id in (select id from public.mothers)
    or (mother_id is null and ((select private.is_admin())
        or (sent_by = (select auth.uid()) and (select private.is_staff()))))
  );

create policy "Staff can view reminders of their mothers" on public.scheduled_messages
  for select to authenticated using (mother_id in (select id from public.mothers));

-- Content holds no personal data. Who may approve and publish is checked by a trigger.
create policy "Staff can view content" on public.message_templates
  for select to authenticated using ((select private.is_staff()));
create policy "Staff can draft content" on public.message_templates
  for insert to authenticated with check ((select private.is_staff()));
create policy "Staff can update content" on public.message_templates
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff can view settings" on public.system_settings
  for select to authenticated using ((select private.is_staff()));
create policy "Administrators can change settings" on public.system_settings
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Staff can view reminder runs" on public.reminder_runs
  for select to authenticated using ((select private.is_staff()));

create policy "Administrators can view webhook events" on public.webhook_events
  for select to authenticated using ((select private.is_admin()));

create policy "Staff can view the activity of their facility" on public.audit_logs
  for select to authenticated using (
    (select private.is_admin())
    or ((select private.current_app_role()) = 'health_worker'
        and facility_id = (select private.current_facility_id()))
  );
