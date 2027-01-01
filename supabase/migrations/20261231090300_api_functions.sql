-- Functions called through the Data API.
-- The first group runs with the caller's own rights, so Row Level Security still applies.
-- The second group is for Edge Functions only (service_role).

-- ---------------------------------------------------------------------------
-- For signed-in staff
-- ---------------------------------------------------------------------------

-- Registers a mother together with her consent decision and pregnancy dates: all of it, or nothing.
create function public.register_mother(
  p_full_name text,
  p_phone text,
  p_preferred_language public.language_code,
  p_facility_id uuid,
  p_consent_given boolean,
  p_consent_note text default null,
  p_due_date_basis public.due_date_basis default null,
  p_lmp_date date default null,
  p_due_date date default null
)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  -- Made here because "returning" would need the row to be readable before the insert finishes.
  v_mother_id uuid := gen_random_uuid();
begin
  insert into public.mothers (id, facility_id, full_name, phone, preferred_language)
  values (v_mother_id, p_facility_id, btrim(p_full_name), p_phone, p_preferred_language);

  if p_consent_given is not null then
    insert into public.consent_events (mother_id, event_type, channel, recorded_by, note)
    values (
      v_mother_id,
      case when p_consent_given then 'opt_in' else 'decline' end::public.consent_event_type,
      'dashboard', (select auth.uid()), nullif(btrim(p_consent_note), '')
    );
  end if;

  if p_due_date_basis is not null then
    insert into public.pregnancies (mother_id, lmp_date, due_date, due_date_basis)
    values (v_mother_id, p_lmp_date, coalesce(p_due_date, p_lmp_date + 280), p_due_date_basis);
  end if;

  return v_mother_id;
end $$;

-- Figures for the overview page.
create function public.dashboard_summary()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with clock as (
    select s.timezone as tz,
      date_trunc('day', now() at time zone s.timezone) at time zone s.timezone as today
    from public.system_settings s
  ),
  m as (
    select count(*) as total,
      count(*) filter (where status = 'active') as active,
      count(*) filter (where status = 'active' and consent_status = 'opted_in') as opted_in
    from public.mothers
  ),
  a as (
    select
      count(*) filter (where status = 'scheduled' and scheduled_at >= now()) as upcoming,
      count(*) filter (where status = 'scheduled' and scheduled_at >= now()
        and scheduled_at < c.today + interval '7 days') as next_7_days,
      count(*) filter (where status <> 'cancelled' and scheduled_at >= c.today
        and scheduled_at < c.today + interval '1 day') as today,
      count(*) filter (where status = 'scheduled' and scheduled_at < now()) as needs_outcome
    from public.appointments, clock c
  ),
  l as (
    select
      count(*) filter (where direction = 'inbound') as received,
      count(*) filter (where status in ('submitted', 'sent', 'delivered', 'simulated')) as sent,
      count(*) filter (where status in ('queued', 'unknown')) as pending,
      count(*) filter (where status = 'failed') as failed
    from public.message_logs, clock c
    where created_at >= c.today - interval '29 days'
  ),
  r as (
    select count(*) as reminders_pending from public.scheduled_messages where status = 'pending'
  )
  select jsonb_build_object(
    'mothers', jsonb_build_object('total', m.total, 'active', m.active, 'opted_in', m.opted_in),
    'appointments', jsonb_build_object('upcoming', a.upcoming, 'next_7_days', a.next_7_days,
      'today', a.today, 'needs_outcome', a.needs_outcome),
    'messages', jsonb_build_object('received', l.received, 'sent', l.sent, 'pending', l.pending, 'failed', l.failed),
    'reminders_pending', r.reminders_pending
  )
  from m, a, l, r
$$;

-- Figures for the reports page. Counts only, no personal details.
create function public.report_summary(p_from date, p_to date, p_facility_id uuid default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_tz text := (select timezone from public.system_settings);
  v_start timestamptz := p_from::timestamp at time zone v_tz;
  v_end timestamptz := (p_to + 1)::timestamp at time zone v_tz;
begin
  if p_to < p_from or p_to - p_from > 366 then
    raise exception 'Choose a period of up to one year.' using errcode = 'P0001', hint = 'REPORT_PERIOD';
  end if;

  return (
    with m as (
      select * from public.mothers where p_facility_id is null or facility_id = p_facility_id
    ),
    a as (
      select ap.* from public.appointments ap join m on m.id = ap.mother_id
      where ap.scheduled_at >= v_start and ap.scheduled_at < v_end
    ),
    l as (
      select ml.* from public.message_logs ml
      where ml.created_at >= v_start and ml.created_at < v_end
        and (p_facility_id is null or ml.mother_id in (select id from m))
    ),
    e as (
      select ce.* from public.consent_events ce join m on m.id = ce.mother_id
      where ce.created_at >= v_start and ce.created_at < v_end
    ),
    days as (
      select d::date as day from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
    )
    select jsonb_build_object(
      'mothers_total', (select count(*) from m where created_at < v_end),
      'mothers_registered', (select count(*) from m where created_at >= v_start and created_at < v_end),
      'registrations_by_day', (
        select jsonb_agg(jsonb_build_object('day', days.day, 'count', coalesce(c.n, 0)) order by days.day)
        from days left join (
          select (created_at at time zone v_tz)::date as day, count(*) as n from m
          where created_at >= v_start and created_at < v_end group by 1
        ) c using (day)
      ),
      'messages_by_day', (
        select jsonb_agg(jsonb_build_object('day', days.day, 'inbound', coalesce(c.i, 0),
          'outbound', coalesce(c.o, 0)) order by days.day)
        from days left join (
          select (created_at at time zone v_tz)::date as day,
            count(*) filter (where direction = 'inbound') as i,
            count(*) filter (where direction = 'outbound') as o
          from l group by 1
        ) c using (day)
      ),
      'appointments_by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from a group by 1) s),
      'appointments_by_type', (select coalesce(jsonb_object_agg(type, n), '{}') from (select type, count(*) n from a group by 1) s),
      'outbound_by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from l where direction = 'outbound' group by 1) s),
      'commands', (select coalesce(jsonb_object_agg(command, n), '{}') from (select command, count(*) n from l where direction = 'inbound' and command is not null group by 1) s),
      'message_languages', (select coalesce(jsonb_object_agg(language, n), '{}') from (select language, count(*) n from l where direction = 'outbound' and language is not null group by 1) s),
      'mothers_by_language', (select coalesce(jsonb_object_agg(preferred_language, n), '{}') from (select preferred_language, count(*) n from m where status = 'active' group by 1) s),
      'mothers_by_consent', (select coalesce(jsonb_object_agg(consent_status, n), '{}') from (select consent_status, count(*) n from m where status = 'active' group by 1) s),
      'consent_events', (select coalesce(jsonb_object_agg(event_type, n), '{}') from (select event_type, count(*) n from e group by 1) s)
    )
  );
end $$;

grant execute on function
  public.register_mother(text, text, public.language_code, uuid, boolean, text, public.due_date_basis, date, date),
  public.dashboard_summary(),
  public.report_summary(date, date, uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- For Edge Functions only
-- ---------------------------------------------------------------------------

-- Records an incoming SMS exactly once. A second call with the same provider message ID returns
-- is_new = false, unless the first attempt failed, in which case it may be processed again.
-- recent_count is how many messages this number sent in the last ten minutes, so the caller can stop
-- answering a phone that answers back automatically.
create function public.register_inbound_sms(
  p_provider public.sms_provider,
  p_dedupe_key text,
  p_provider_message_id text,
  p_phone text,
  p_body text,
  p_command text,
  p_payload jsonb default '{}'::jsonb,
  p_sent_by uuid default null
)
returns table (is_new boolean, event_id uuid, message_id uuid, mother_id uuid, recent_count integer)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_event public.webhook_events;
  v_mother_id uuid;
  v_message_id uuid;
  v_recent integer;
begin
  insert into public.webhook_events (provider, event_type, dedupe_key, provider_event_id, payload)
  values (p_provider, 'incoming_sms', p_dedupe_key, p_provider_message_id, p_payload)
  on conflict (provider, event_type, dedupe_key) do nothing
  returning * into v_event;

  select m.id into v_mother_id from public.mothers m where m.phone = p_phone and m.status = 'active';
  select count(*) into v_recent from public.message_logs l
  where l.phone = p_phone and l.direction = 'inbound' and l.created_at > now() - interval '10 minutes';

  if v_event.id is null then
    -- Locks the row, so two repeats arriving together cannot both claim a failed event.
    select * into v_event from public.webhook_events w
    where w.provider = p_provider and w.event_type = 'incoming_sms' and w.dedupe_key = p_dedupe_key
    for update;

    update public.webhook_events w
    set duplicate_count = w.duplicate_count + 1,
        status = case when w.status = 'failed' then 'received' else w.status end
    where w.id = v_event.id;

    return query select v_event.status = 'failed', v_event.id, v_event.message_id, v_mother_id, v_recent;
    return;
  end if;

  insert into public.message_logs
    (direction, kind, provider, status, mother_id, phone, body, command, provider_message_id, sent_by)
  values
    ('inbound', 'command', p_provider, 'received', v_mother_id, p_phone, left(p_body, 1600), p_command,
     p_provider_message_id, p_sent_by)
  returning id into v_message_id;

  update public.webhook_events w set message_id = v_message_id where w.id = v_event.id;

  return query select true, v_event.id, v_message_id, v_mother_id, v_recent + 1;
end $$;

-- Moves a message to a new status, but only forward: a late "sent" cannot undo "delivered".
create function private.advance_message_status(
  p_message_id uuid, p_status public.message_status, p_provider_status text, p_error_message text
)
returns void
language plpgsql set search_path = ''
as $$
declare
  v_rank constant jsonb := '{"queued":0,"unknown":0,"submitted":1,"sent":2,"delivered":3,"failed":3}';
begin
  update public.message_logs l
  set status = p_status,
      provider_status = left(p_provider_status, 80),
      error_message = left(p_error_message, 300),
      delivered_at = case when p_status = 'delivered' then now() else l.delivered_at end
  where l.id = p_message_id
    and (v_rank ->> p_status::text)::int > (v_rank ->> l.status::text)::int;
end $$;

-- Saves what the provider answered to a send request. A delivery report can arrive before this
-- runs, so reports that were waiting for this message ID are applied now.
create function public.record_send_result(
  p_message_id uuid,
  p_status public.message_status,
  p_provider_message_id text default null,
  p_provider_status text default null,
  p_error_message text default null
)
returns public.message_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_report record;
begin
  update public.message_logs
  set status = p_status, provider_message_id = p_provider_message_id,
      provider_status = left(p_provider_status, 80), error_message = left(p_error_message, 300)
  where id = p_message_id and direction = 'outbound';

  if p_provider_message_id is not null then
    for v_report in
      update public.webhook_events w
      set status = 'processed', processed_at = now(), message_id = p_message_id, error = null
      from public.message_logs l
      where l.id = p_message_id and w.provider = l.provider and w.event_type = 'delivery_report'
        and w.provider_event_id = p_provider_message_id and w.message_id is null
      returning w.payload
    loop
      perform private.advance_message_status(
        p_message_id, (v_report.payload ->> 'mapped_status')::public.message_status,
        v_report.payload ->> 'status', v_report.payload ->> 'failure_reason');
    end loop;
  end if;

  return (select status from public.message_logs where id = p_message_id);
end $$;

-- Applies a delivery report, once.
create function public.apply_delivery_report(
  p_provider public.sms_provider,
  p_provider_message_id text,
  p_status public.message_status,
  p_provider_status text,
  p_error_message text default null,
  p_payload jsonb default '{}'::jsonb
)
returns table (is_new boolean, matched boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_event public.webhook_events;
  v_message_id uuid;
begin
  insert into public.webhook_events (provider, event_type, dedupe_key, provider_event_id, payload)
  values (p_provider, 'delivery_report', p_provider_message_id || ':' || p_provider_status,
          p_provider_message_id, p_payload || jsonb_build_object(
            'status', p_provider_status, 'mapped_status', p_status, 'failure_reason', p_error_message))
  on conflict (provider, event_type, dedupe_key)
    do update set duplicate_count = webhook_events.duplicate_count + 1
  returning * into v_event;

  if v_event.duplicate_count > 0 then
    return query select false, v_event.message_id is not null;
    return;
  end if;

  select l.id into v_message_id from public.message_logs l
  where l.provider = p_provider and l.provider_message_id = p_provider_message_id and l.direction = 'outbound';

  if v_message_id is null then
    -- Left open: record_send_result picks it up if the message is still being saved.
    update public.webhook_events w set error = 'No message with this ID yet.' where w.id = v_event.id;
  else
    perform private.advance_message_status(v_message_id, p_status, p_provider_status, p_error_message);
    update public.webhook_events w
    set status = 'processed', processed_at = now(), message_id = v_message_id where w.id = v_event.id;
  end if;

  return query select true, v_message_id is not null;
end $$;

-- Hands out due reminders. "skip locked" means two runs at the same moment never get the same one.
create function public.claim_due_reminders(p_limit integer default 50, p_reminder_id uuid default null)
returns table (
  reminder_id uuid, attempts smallint, appointment_id uuid, appointment_time timestamptz,
  appointment_status public.appointment_status, visit_unchanged boolean,
  mother_id uuid, mother_status public.record_status, consent_status public.consent_status,
  phone text, preferred_language public.language_code,
  facility_name text, facility_phone text, facility_location text
)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  -- A run that died halfway may or may not have sent the message. Sending again could make it a
  -- duplicate, so the reminder is closed and left for staff to see.
  update public.scheduled_messages s
  set status = 'failed', locked_at = null, processed_at = now(),
      outcome_reason = 'Interrupted while sending. Not repeated, to avoid a duplicate.'
  where s.status = 'processing' and s.locked_at < now() - interval '10 minutes';

  if p_reminder_id is null and not (select reminders_enabled from public.system_settings) then
    return;
  end if;

  return query
  with due as (
    select s.id from public.scheduled_messages s
    where s.status = 'pending'
      and case when p_reminder_id is null then s.scheduled_for <= now() else s.id = p_reminder_id end
    order by s.scheduled_for
    limit least(greatest(p_limit, 1), 200)
    for update skip locked
  ),
  claimed as (
    update public.scheduled_messages s
    set status = 'processing', locked_at = now(), last_attempt_at = now(), attempts = s.attempts + 1
    from due where s.id = due.id
    returning s.*
  )
  select c.id, c.attempts, a.id, a.scheduled_at, a.status, a.scheduled_at = c.appointment_time,
    m.id, m.status, m.consent_status, m.phone, m.preferred_language, f.name, f.phone, f.location
  from claimed c
  join public.appointments a on a.id = c.appointment_id
  join public.mothers m on m.id = c.mother_id
  join public.facilities f on f.id = a.facility_id;
end $$;

-- Records the outcome of a claimed reminder. With p_retry_at it goes back in the queue.
create function public.finish_reminder(
  p_reminder_id uuid,
  p_status public.reminder_status,
  p_reason text default null,
  p_message_id uuid default null,
  p_retry_at timestamptz default null
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.scheduled_messages
  set status = case when p_retry_at is null then p_status else 'pending' end,
      scheduled_for = coalesce(p_retry_at, scheduled_for),
      outcome_reason = left(p_reason, 300),
      message_id = coalesce(p_message_id, message_id),
      locked_at = null,
      processed_at = case when p_retry_at is null then now() end
  where id = p_reminder_id and status = 'processing';
  return found;
end $$;

revoke execute on function
  public.register_inbound_sms(public.sms_provider, text, text, text, text, text, jsonb, uuid),
  public.record_send_result(uuid, public.message_status, text, text, text),
  public.apply_delivery_report(public.sms_provider, text, public.message_status, text, text, jsonb),
  public.claim_due_reminders(integer, uuid),
  public.finish_reminder(uuid, public.reminder_status, text, uuid, timestamptz)
from public, anon, authenticated;
grant execute on function
  public.register_inbound_sms(public.sms_provider, text, text, text, text, text, jsonb, uuid),
  public.record_send_result(uuid, public.message_status, text, text, text),
  public.apply_delivery_report(public.sms_provider, text, public.message_status, text, text, jsonb),
  public.claim_due_reminders(integer, uuid),
  public.finish_reminder(uuid, public.reminder_status, text, uuid, timestamptz)
to service_role;

revoke execute on function private.advance_message_status(uuid, public.message_status, text, text)
from public, anon, authenticated;
revoke execute on function
  public.register_mother(text, text, public.language_code, uuid, boolean, text, public.due_date_basis, date, date),
  public.dashboard_summary(),
  public.report_summary(date, date, uuid)
from public, anon;
