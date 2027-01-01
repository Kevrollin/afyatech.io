-- Rules that must hold no matter which screen, function or script writes the data.

-- ---------------------------------------------------------------------------
-- Housekeeping columns
-- ---------------------------------------------------------------------------
create function private.touch_row()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- For tables that also record who made the last change.
create function private.touch_row_with_actor()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end $$;

create trigger touch_facilities before update on public.facilities
  for each row execute function private.touch_row();
create trigger touch_profiles before update on public.profiles
  for each row execute function private.touch_row();
create trigger touch_mothers before update on public.mothers
  for each row execute function private.touch_row();
create trigger touch_pregnancies before update on public.pregnancies
  for each row execute function private.touch_row();
create trigger touch_message_logs before update on public.message_logs
  for each row execute function private.touch_row();
create trigger touch_scheduled_messages before update on public.scheduled_messages
  for each row execute function private.touch_row();
create trigger touch_sms_sessions before update on public.sms_sessions
  for each row execute function private.touch_row();
create trigger touch_message_templates before update on public.message_templates
  for each row execute function private.touch_row_with_actor();
create trigger touch_system_settings before update on public.system_settings
  for each row execute function private.touch_row_with_actor();

-- ---------------------------------------------------------------------------
-- Staff accounts: nobody can raise their own access.
-- ---------------------------------------------------------------------------
create function private.guard_profile_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_access_changed boolean :=
    (new.role, new.facility_id, new.status, new.must_change_password)
    is distinct from (old.role, old.facility_id, old.status, old.must_change_password);
begin
  -- No signed-in user means a migration, a script with the secret key, or the password trigger.
  if (select auth.uid()) is null or not v_access_changed then
    return new;
  end if;
  if not private.is_admin() then
    raise exception 'Only an administrator can change access.'
      using errcode = '42501', hint = 'PROFILE_ADMIN_ONLY';
  end if;
  -- Keeps at least one working administrator account at all times.
  if old.id = (select auth.uid())
     and (new.role, new.status) is distinct from (old.role, old.status) then
    raise exception 'You cannot change your own role or suspend yourself.'
      using errcode = 'P0001', hint = 'PROFILE_SELF_CHANGE';
  end if;
  return new;
end $$;
create trigger guard_profile_update before update on public.profiles
  for each row execute function private.guard_profile_update();

-- The "change your temporary password" flag clears only when the password really changes.
create function private.password_was_changed()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set must_change_password = false
  where id = new.id and must_change_password;
  return null;
end $$;
create trigger password_was_changed after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function private.password_was_changed();

-- ---------------------------------------------------------------------------
-- Consent
-- ---------------------------------------------------------------------------
-- A new record always starts without consent, whatever the insert says.
create function private.start_without_consent()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.consent_status := 'not_recorded';
  new.consent_updated_at := null;
  return new;
end $$;
create trigger start_without_consent before insert on public.mothers
  for each row execute function private.start_without_consent();

-- Depth 1 is a direct update. Depth 2 is the update made by apply_consent_event below.
create function private.guard_consent_status()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if pg_trigger_depth() < 2 then
    raise exception 'Consent can only change by recording a consent event.'
      using errcode = 'P0001', hint = 'CONSENT_EVENT_REQUIRED';
  end if;
  return new;
end $$;
create trigger guard_consent_status before update on public.mothers
  for each row when (old.consent_status is distinct from new.consent_status)
  execute function private.guard_consent_status();

create function private.apply_consent_event()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_current public.consent_status;
  v_next public.consent_status;
begin
  select consent_status into v_current from public.mothers where id = new.mother_id for update;

  if new.channel = 'dashboard' then
    -- An opt-out is the mother's own decision. Only she can undo it, from her phone.
    if v_current = 'opted_out' then
      raise exception 'This mother has opted out. She can restart messages by texting START and then YES.'
        using errcode = 'P0001', hint = 'CONSENT_OPTED_OUT';
    end if;
    if new.event_type = 'decline' and v_current = 'opted_in' then
      raise exception 'Record this as an opt-out, because consent was already given.'
        using errcode = 'P0001', hint = 'CONSENT_USE_OPT_OUT';
    end if;
  end if;

  v_next := case new.event_type
    when 'opt_in' then 'opted_in'
    when 'reactivation_confirmed' then 'opted_in'
    when 'decline' then 'declined'
    when 'opt_out' then 'opted_out'
    else v_current  -- reactivation_requested changes nothing until it is confirmed
  end::public.consent_status;

  if new.event_type <> 'reactivation_requested' then
    update public.mothers
    set consent_status = v_next, consent_updated_at = new.created_at
    where id = new.mother_id;
  end if;
  return new;
end $$;
create trigger apply_consent_event before insert on public.consent_events
  for each row execute function private.apply_consent_event();

create function private.refuse_consent_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  -- Clearing a link because the linked user or message was deleted is allowed.
  if (new.id, new.mother_id, new.event_type, new.channel, new.note, new.created_at)
     is distinct from (old.id, old.mother_id, old.event_type, old.channel, old.note, old.created_at) then
    raise exception 'Consent history cannot be changed.' using errcode = 'P0001', hint = 'CONSENT_APPEND_ONLY';
  end if;
  return new;
end $$;
create trigger refuse_consent_change before update on public.consent_events
  for each row execute function private.refuse_consent_change();

-- ---------------------------------------------------------------------------
-- Pregnancies and visits
-- ---------------------------------------------------------------------------
create function private.prepare_pregnancy()
returns trigger language plpgsql set search_path = ''
as $$
begin
  -- Naegele's rule: 280 days from the first day of the last menstrual period.
  if new.due_date_basis = 'lmp' and new.lmp_date is not null then
    new.due_date := new.lmp_date + 280;
  end if;
  if new.status = 'active' then
    new.ended_on := null;
  end if;
  return new;
end $$;
create trigger prepare_pregnancy before insert or update on public.pregnancies
  for each row execute function private.prepare_pregnancy();

create function private.prepare_appointment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_timezone text := (select timezone from public.system_settings);
begin
  if new.pregnancy_id is not null and not exists (
    select 1 from public.pregnancies p where p.id = new.pregnancy_id and p.mother_id = new.mother_id
  ) then
    raise exception 'The pregnancy belongs to a different mother.' using errcode = 'P0001', hint = 'APPOINTMENT_PREGNANCY';
  end if;

  -- Scripts may load past visits. People book visits in the future.
  if (select auth.uid()) is not null and new.status = 'scheduled'
     and (tg_op = 'INSERT' or new.scheduled_at is distinct from old.scheduled_at)
     and new.scheduled_at <= now() then
    raise exception 'Choose a date and time in the future.' using errcode = 'P0001', hint = 'APPOINTMENT_IN_PAST';
  end if;

  if tg_op = 'UPDATE' then
    if new.scheduled_at is distinct from old.scheduled_at then
      new.reschedule_count := old.reschedule_count + 1;
    end if;
    -- A mother may arrive early, so a visit can be completed on its day. It is only missed afterwards.
    if old.status = 'scheduled' and (
         (new.status = 'missed' and new.scheduled_at > now())
         or (new.status = 'completed' and (new.scheduled_at at time zone v_timezone)::date
                                         > (now() at time zone v_timezone)::date)
       ) then
      raise exception 'This visit has not happened yet.' using errcode = 'P0001', hint = 'APPOINTMENT_IN_FUTURE';
    end if;
    if new.status <> 'cancelled' then
      new.cancel_reason := null;
    end if;
    new.updated_at := now();
    new.updated_by := coalesce((select auth.uid()), new.updated_by);
  end if;
  return new;
end $$;
create trigger prepare_appointment before insert or update on public.appointments
  for each row execute function private.prepare_appointment();

-- ---------------------------------------------------------------------------
-- Reminder planning
-- ---------------------------------------------------------------------------
-- The moment to remind for a visit, moved into the daily sending window.
create function private.reminder_time(
  p_visit timestamptz, p_lead_hours integer, p_timezone text, p_window_start time, p_window_end time
)
returns timestamptz
language plpgsql stable set search_path = ''
as $$
declare
  v_local timestamp := (p_visit - make_interval(hours => p_lead_hours)) at time zone p_timezone;
begin
  if v_local::time < p_window_start then
    v_local := v_local::date + p_window_start;
  elsif v_local::time > p_window_end then
    v_local := v_local::date + p_window_end;
  end if;
  -- With a short lead time, an early visit could start before the window opens. Use the evening before.
  if v_local at time zone p_timezone > p_visit - interval '1 hour' then
    v_local := ((p_visit at time zone p_timezone)::date - 1) + p_window_end;
  end if;
  return v_local at time zone p_timezone;
end $$;

-- The given moment if it is inside the sending window, otherwise the next time the window opens.
create function private.next_send_time(
  p_moment timestamptz, p_timezone text, p_window_start time, p_window_end time
)
returns timestamptz
language plpgsql stable set search_path = ''
as $$
declare
  v_local timestamp := p_moment at time zone p_timezone;
begin
  if v_local::time < p_window_start then
    v_local := v_local::date + p_window_start;
  elsif v_local::time > p_window_end then
    v_local := (v_local::date + 1) + p_window_start;
  end if;
  return v_local at time zone p_timezone;
end $$;

-- Brings the reminders of one visit in line with the visit and the settings.
-- Safe to run again at any time: reminders that were already handled are never reopened.
create function private.plan_reminders(p_appointment_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_visit public.appointments;
  v_settings public.system_settings;
  v_lead integer;
  v_when timestamptz;
begin
  select * into v_visit from public.appointments where id = p_appointment_id;
  select * into v_settings from public.system_settings;
  if v_visit.id is null then return; end if;

  update public.scheduled_messages
  set status = 'cancelled', processed_at = now(),
      outcome_reason = case
        when v_visit.status = 'cancelled' then 'The visit was cancelled.'
        when v_visit.status <> 'scheduled' then 'The visit was closed before the reminder was due.'
        else 'The visit was moved.'
      end
  where appointment_id = v_visit.id and status = 'pending'
    and (v_visit.status <> 'scheduled' or appointment_time <> v_visit.scheduled_at);

  if v_visit.status <> 'scheduled' or v_visit.scheduled_at <= now() then return; end if;

  for v_sequence in 1..2 loop
    v_lead := case v_sequence
      when 1 then v_settings.reminder_lead_hours
      else v_settings.second_reminder_lead_hours
    end;

    if v_lead is null then
      update public.scheduled_messages
      set status = 'cancelled', processed_at = now(), outcome_reason = 'The second reminder was turned off.'
      where appointment_id = v_visit.id and sequence = v_sequence and status = 'pending';
      continue;
    end if;

    -- A visit booked at short notice gets its reminder at the next allowed moment.
    v_when := greatest(
      private.reminder_time(v_visit.scheduled_at, v_lead, v_settings.timezone,
        v_settings.send_window_start, v_settings.send_window_end),
      private.next_send_time(now(), v_settings.timezone,
        v_settings.send_window_start, v_settings.send_window_end)
    );
    -- Less than an hour before the visit, a reminder no longer helps. The second reminder is
    -- also dropped when it would land on top of the first.
    if v_when > v_visit.scheduled_at - interval '1 hour'
       or (v_sequence = 2 and exists (
         select 1 from public.scheduled_messages
         where appointment_id = v_visit.id and sequence = 1 and appointment_time = v_visit.scheduled_at
           and v_when < coalesce(processed_at, scheduled_for) + interval '1 hour')) then
      update public.scheduled_messages
      set status = 'cancelled', processed_at = now(), outcome_reason = 'Too close to the visit.'
      where appointment_id = v_visit.id and sequence = v_sequence and status = 'pending';
      continue;
    end if;

    insert into public.scheduled_messages
      (appointment_id, mother_id, sequence, appointment_time, scheduled_for, idempotency_key)
    values (
      v_visit.id, v_visit.mother_id, v_sequence, v_visit.scheduled_at, v_when,
      v_visit.id || ':' || v_sequence || ':' || extract(epoch from v_visit.scheduled_at)::bigint
    )
    on conflict (idempotency_key) do update
      set scheduled_for = excluded.scheduled_for, status = 'pending',
          outcome_reason = null, processed_at = null
      where scheduled_messages.status = 'cancelled'
         or (scheduled_messages.status = 'pending' and scheduled_messages.attempts = 0);
  end loop;
end $$;

create function private.plan_after_visit_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.plan_reminders(new.id);
  return null;
end $$;
create trigger plan_reminders_on_insert after insert on public.appointments
  for each row execute function private.plan_after_visit_change();
create trigger plan_reminders_on_update after update on public.appointments
  for each row when (
    old.scheduled_at is distinct from new.scheduled_at or old.status is distinct from new.status
  )
  execute function private.plan_after_visit_change();

create function private.plan_after_settings_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.plan_reminders(a.id)
  from public.appointments a
  where a.status = 'scheduled' and a.scheduled_at > now();
  return null;
end $$;
create trigger plan_reminders_on_settings after update on public.system_settings
  for each row when (
    (old.reminder_lead_hours, old.second_reminder_lead_hours, old.send_window_start, old.send_window_end)
    is distinct from
    (new.reminder_lead_hours, new.second_reminder_lead_hours, new.send_window_start, new.send_window_end)
  )
  execute function private.plan_after_settings_change();

-- ---------------------------------------------------------------------------
-- Health content: what is sent is exactly what was approved.
-- ---------------------------------------------------------------------------
create function private.guard_template()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.app_role := private.current_app_role();
  v_text_changed boolean;
begin
  -- Seed scripts use the secret key and set the state themselves.
  if (select auth.uid()) is null then return new; end if;

  if tg_op = 'INSERT' then
    if new.review_status not in ('draft', 'pending_review') then new.review_status := 'draft'; end if;
    new.is_published := false;
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.submitted_at := case when new.review_status = 'pending_review' then now() end;
    return new;
  end if;

  -- Mothers at every facility receive published messages, so one health worker cannot change them
  -- or take them offline.
  if old.is_published and v_role = 'health_worker' then
    raise exception 'Only an administrator or a content reviewer can change published content.'
      using errcode = '42501', hint = 'CONTENT_PUBLISHED_LOCKED';
  end if;

  v_text_changed := (new.body, new.title, new.category) is distinct from (old.body, old.title, old.category);

  -- Editing withdraws any approval. The new text has to be reviewed again.
  if v_text_changed then
    if new.review_status not in ('draft', 'pending_review') then new.review_status := 'draft'; end if;
    new.is_published := false;
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;

  if new.review_status is distinct from old.review_status then
    case new.review_status
      when 'approved', 'changes_requested' then
        if v_role is distinct from 'content_reviewer' then
          raise exception 'Only a content reviewer can do this.' using errcode = '42501', hint = 'CONTENT_REVIEWER_ONLY';
        end if;
        new.reviewed_by := (select auth.uid());
        new.reviewed_at := now();
      when 'demo_approved' then
        if v_role is distinct from 'admin' then
          raise exception 'Only an administrator can allow content for demonstrations.'
            using errcode = '42501', hint = 'CONTENT_ADMIN_ONLY';
        end if;
        if not (select demo_mode from public.system_settings) then
          raise exception 'Demonstration mode is off.' using errcode = 'P0001', hint = 'CONTENT_DEMO_OFF';
        end if;
        new.reviewed_by := (select auth.uid());
        new.reviewed_at := now();
      when 'pending_review' then
        new.submitted_at := now();
        new.review_note := null;
      else null;
    end case;
    if new.review_status not in ('approved', 'demo_approved') then new.is_published := false; end if;
  end if;

  if new.is_published and not old.is_published then
    if v_role not in ('admin', 'content_reviewer') then
      raise exception 'Only an administrator or a content reviewer can publish.'
        using errcode = '42501', hint = 'CONTENT_PUBLISH_ROLE';
    end if;
    if new.review_status not in ('approved', 'demo_approved') then
      raise exception 'This message has to be approved before it can be published.'
        using errcode = 'P0001', hint = 'CONTENT_NOT_APPROVED';
    end if;
  end if;
  return new;
end $$;
create trigger guard_template before insert or update on public.message_templates
  for each row execute function private.guard_template();

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------
-- Records which fields changed. Old and new values are kept only for the harmless fields listed
-- below, so names, phone numbers and notes never end up in the log.
create function private.write_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  v_ignored constant text[] := array[
    'updated_at', 'updated_by', 'consent_status', 'consent_updated_at', 'reschedule_count',
    'submitted_at', 'reviewed_at', 'reviewed_by'
  ];
  v_safe constant text[] := array[
    'status', 'scheduled_at', 'type', 'role', 'facility_id', 'preferred_language', 'review_status',
    'is_published', 'category', 'key', 'language', 'event_type', 'channel', 'demo_mode',
    'default_language', 'reminders_enabled', 'reminder_lead_hours', 'second_reminder_lead_hours',
    'send_window_start', 'send_window_end', 'max_send_attempts', 'message_retention_days'
  ];
  v_changed text[];
  v_details jsonb;
  v_actor public.profiles;
  v_mother_id uuid;
  v_facility_id uuid;
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into v_changed
    from jsonb_each(v_new) n
    where n.value is distinct from v_old -> n.key and n.key <> all (v_ignored);
    if v_changed is null then return null; end if;

    select coalesce(jsonb_object_agg(f, jsonb_build_object('from', v_old -> f, 'to', v_new -> f)), '{}'::jsonb)
    into v_details from unnest(v_changed) f where f = any (v_safe);
  else
    select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) into v_details
    from jsonb_each(v_new) n where n.key = any (v_safe) and n.value <> 'null'::jsonb;
  end if;

  select * into v_actor from public.profiles where id = (select auth.uid());

  v_mother_id := case when tg_table_name = 'mothers' then (v_new ->> 'id')::uuid else (v_new ->> 'mother_id')::uuid end;
  v_facility_id := case
    when tg_table_name = 'facilities' then (v_new ->> 'id')::uuid
    when v_mother_id is not null then (select facility_id from public.mothers where id = v_mother_id)
    else (v_new ->> 'facility_id')::uuid
  end;

  insert into public.audit_logs
    (actor_id, actor_name, actor_role, action, entity, entity_id, facility_id, mother_id, changed_fields, details)
  values (
    v_actor.id,
    coalesce(v_actor.full_name, case when v_new ->> 'channel' = 'sms' then 'Mother, by SMS' else 'System' end),
    v_actor.role,
    case tg_op when 'INSERT' then 'created' else 'updated' end,
    tg_table_name, v_new ->> 'id', v_facility_id, v_mother_id, v_changed, v_details
  );
  return null;
end $$;

create trigger audit_facilities after insert or update on public.facilities
  for each row execute function private.write_audit();
create trigger audit_profiles after insert or update on public.profiles
  for each row execute function private.write_audit();
create trigger audit_mothers after insert or update on public.mothers
  for each row execute function private.write_audit();
create trigger audit_pregnancies after insert or update on public.pregnancies
  for each row execute function private.write_audit();
create trigger audit_appointments after insert or update on public.appointments
  for each row execute function private.write_audit();
create trigger audit_consent_events after insert on public.consent_events
  for each row execute function private.write_audit();
create trigger audit_message_templates after insert or update on public.message_templates
  for each row execute function private.write_audit();
create trigger audit_system_settings after update on public.system_settings
  for each row execute function private.write_audit();

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.current_app_role(), private.current_facility_id(), private.is_staff(), private.is_admin(),
  private.care_facility_id()
to authenticated, service_role;
