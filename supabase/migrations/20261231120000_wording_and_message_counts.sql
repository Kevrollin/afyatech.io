-- 1. The dashboard always says "appointment", so the messages of the database do too.
--    (SMS to mothers say "visit", which is the shorter and more familiar word.)
-- 2. The chart of messages by day counts only messages that really went out. Before, blocked and
--    failed ones were counted as well.

create or replace function private.prepare_appointment()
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
      raise exception 'This appointment has not taken place yet.' using errcode = 'P0001', hint = 'APPOINTMENT_IN_FUTURE';
    end if;
    if new.status <> 'cancelled' then
      new.cancel_reason := null;
    end if;
    new.updated_at := now();
    new.updated_by := coalesce((select auth.uid()), new.updated_by);
  end if;
  return new;
end $$;

create or replace function private.plan_reminders(p_appointment_id uuid)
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
        when v_visit.status = 'cancelled' then 'The appointment was cancelled.'
        when v_visit.status <> 'scheduled' then 'The appointment was closed before the reminder was due.'
        else 'The appointment was moved.'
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
      set status = 'cancelled', processed_at = now(), outcome_reason = 'Too close to the appointment.'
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

create or replace function public.report_summary(p_from date, p_to date, p_facility_id uuid default null)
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
            count(*) filter (where status in ('submitted', 'sent', 'delivered', 'simulated')) as o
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
