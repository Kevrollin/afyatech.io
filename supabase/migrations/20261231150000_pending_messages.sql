-- "Pending" on the overview counts messages that wait to be sent, and nothing else. Before, messages
-- with an unknown outcome were counted too, but the list behind the figure did not show them. They
-- have their own place under "Needs attention".
create or replace function public.dashboard_summary()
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
      count(*) filter (where status = 'queued') as pending,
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
