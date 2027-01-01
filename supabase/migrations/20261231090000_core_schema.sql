-- AfyaTech core schema: types, tables, constraints and indexes.
-- Access rules are in the next migration, behaviour (triggers) in the one after.

create schema if not exists private;
comment on schema private is 'Internal helper functions. Not exposed through the Data API.';

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'health_worker', 'content_reviewer');
create type public.account_status as enum ('active', 'suspended');
create type public.record_status as enum ('active', 'inactive');
create type public.language_code as enum ('en', 'sw');

create type public.consent_status as enum ('not_recorded', 'opted_in', 'declined', 'opted_out');
create type public.consent_event_type as enum (
  'opt_in', 'decline', 'opt_out', 'reactivation_requested', 'reactivation_confirmed'
);
create type public.consent_channel as enum ('dashboard', 'sms');

create type public.pregnancy_status as enum ('active', 'completed', 'ended');
create type public.due_date_basis as enum ('lmp', 'ultrasound', 'facility_record');

create type public.appointment_type as enum (
  'antenatal_visit', 'ultrasound', 'laboratory', 'vaccination', 'postnatal_visit', 'other'
);
create type public.appointment_status as enum ('scheduled', 'completed', 'missed', 'cancelled');

create type public.sms_provider as enum ('simulator', 'africastalking');
create type public.message_direction as enum ('inbound', 'outbound');
create type public.message_kind as enum ('command', 'reply', 'reminder', 'staff_message');
create type public.message_status as enum (
  'received',   -- inbound
  'queued',     -- waiting to be handed to the provider
  'submitted',  -- the provider accepted the request; says nothing about the handset
  'sent',       -- the provider reports it passed the message to the mobile network
  'delivered',  -- the provider reports delivery to the handset
  'failed',
  'unknown',    -- the outcome could not be established, for example after a timeout
  'simulated',  -- handled by the internal simulator, never left the system
  'blocked'     -- stopped by a consent rule
);

create type public.content_category as enum (
  'antenatal_care', 'pregnancy_education', 'maternal_wellbeing', 'warning_signs',
  'referral_information', 'facility_information', 'appointment_reminder'
);
create type public.review_status as enum (
  'draft', 'pending_review', 'changes_requested', 'demo_approved', 'approved'
);
comment on type public.review_status is
  'demo_approved: allowed for demonstrations with fictional records only. It is not a clinical approval.';

create type public.reminder_status as enum (
  'pending', 'processing', 'sent', 'simulated', 'failed', 'skipped', 'cancelled'
);
create type public.webhook_event_type as enum ('incoming_sms', 'delivery_report');
create type public.webhook_event_status as enum ('received', 'processed', 'failed', 'rejected');

-- ---------------------------------------------------------------------------
-- Facilities and staff
-- ---------------------------------------------------------------------------
create table public.facilities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  county text check (char_length(county) <= 60),
  location text check (char_length(location) <= 160),
  phone text check (phone ~ '^\+254[0-9]{8,9}$'),
  opening_hours text check (char_length(opening_hours) <= 80),
  opening_hours_sw text check (char_length(opening_hours_sw) <= 80),
  sms_note_en text check (char_length(sms_note_en) <= 160),
  sms_note_sw text check (char_length(sms_note_sw) <= 160),
  status public.record_status not null default 'active',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.facilities is 'Participating health facilities. Contact details here are sent to mothers by SMS.';
create unique index facilities_name_key on public.facilities (lower(name));

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  email text not null check (char_length(email) <= 254),
  role public.app_role not null default 'health_worker',
  facility_id uuid references public.facilities (id) on delete restrict,
  status public.account_status not null default 'active',
  must_change_password boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint health_worker_needs_facility check (role <> 'health_worker' or facility_id is not null)
);
comment on table public.profiles is 'Dashboard users. An Auth account without a profile has no access to anything.';
create index profiles_facility_idx on public.profiles (facility_id);

alter table public.facilities
  add constraint facilities_created_by_fkey
  foreign key (created_by) references public.profiles (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Mothers, pregnancies and visits
-- ---------------------------------------------------------------------------
create table public.mothers (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities (id) on delete restrict,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone text not null check (phone ~ '^\+254[17][0-9]{8}$'),
  preferred_language public.language_code not null default 'en',
  consent_status public.consent_status not null default 'not_recorded',
  consent_updated_at timestamptz,
  status public.record_status not null default 'active',
  registered_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.mothers is 'Minimum registration details. No ID numbers and no clinical notes.';
comment on column public.mothers.consent_status is 'Set only by adding a row to consent_events.';
-- An incoming SMS is matched by phone number, so two active records cannot share one.
create unique index mothers_active_phone_key on public.mothers (phone) where status = 'active';
create index mothers_facility_created_idx on public.mothers (facility_id, created_at desc);
create index mothers_name_idx on public.mothers (full_name);

create table public.pregnancies (
  id uuid primary key default gen_random_uuid(),
  mother_id uuid not null references public.mothers (id) on delete cascade,
  lmp_date date,
  due_date date not null,
  due_date_basis public.due_date_basis not null,
  status public.pregnancy_status not null default 'active',
  ended_on date,
  recorded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lmp_required_for_lmp_basis check (due_date_basis <> 'lmp' or lmp_date is not null),
  constraint due_date_plausible check (
    lmp_date is null or (due_date > lmp_date and due_date <= lmp_date + 310)
  ),
  constraint ended_on_only_when_over check (status <> 'active' or ended_on is null)
);
comment on column public.pregnancies.due_date is
  'Estimated. When the basis is lmp it is the first day of the last period plus 280 days.';
create unique index pregnancies_one_active_key on public.pregnancies (mother_id) where status = 'active';
create index pregnancies_mother_idx on public.pregnancies (mother_id, created_at desc);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  mother_id uuid not null references public.mothers (id) on delete cascade,
  pregnancy_id uuid references public.pregnancies (id) on delete set null,
  facility_id uuid not null references public.facilities (id) on delete restrict,
  scheduled_at timestamptz not null,
  type public.appointment_type not null default 'antenatal_visit',
  notes text check (char_length(notes) <= 500),
  status public.appointment_status not null default 'scheduled',
  cancel_reason text check (char_length(cancel_reason) <= 200),
  reschedule_count integer not null default 0,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.appointments.notes is 'For staff only. Never included in an SMS.';
create unique index appointments_no_double_booking on public.appointments (mother_id, scheduled_at)
  where status = 'scheduled';
create index appointments_mother_idx on public.appointments (mother_id, scheduled_at desc);
create index appointments_status_time_idx on public.appointments (status, scheduled_at);
create index appointments_facility_idx on public.appointments (facility_id);
create index appointments_pregnancy_idx on public.appointments (pregnancy_id);

-- ---------------------------------------------------------------------------
-- Health content
-- ---------------------------------------------------------------------------
create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null check (key ~ '^[a-z0-9_]{3,60}$'),
  category public.content_category not null,
  language public.language_code not null,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text not null check (char_length(btrim(body)) between 10 and 459),
  review_status public.review_status not null default 'draft',
  is_published boolean not null default false,
  sort_order integer not null default 100,
  review_note text check (char_length(review_note) <= 500),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint message_templates_key_language_key unique (key, language),
  constraint published_needs_approval check (
    not is_published or review_status in ('approved', 'demo_approved')
  )
);
comment on table public.message_templates is
  'Bilingual SMS content. The English and Kiswahili versions of one message share a key.';
comment on column public.message_templates.body is '459 characters is three SMS parts.';
create index message_templates_lookup_idx
  on public.message_templates (category, language, sort_order) where is_published;

-- ---------------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------------
create table public.message_logs (
  id uuid primary key default gen_random_uuid(),
  direction public.message_direction not null,
  kind public.message_kind not null,
  provider public.sms_provider not null,
  status public.message_status not null,
  mother_id uuid references public.mothers (id) on delete cascade,
  phone text not null check (char_length(phone) <= 20),
  body text check (char_length(body) <= 1600),
  body_erased_at timestamptz,
  language public.language_code,
  command text check (char_length(command) <= 30),
  segments smallint,
  template_id uuid references public.message_templates (id) on delete set null,
  appointment_id uuid references public.appointments (id) on delete set null,
  reply_to_id uuid references public.message_logs (id) on delete set null,
  sent_by uuid references public.profiles (id) on delete set null,
  provider_message_id text check (char_length(provider_message_id) <= 120),
  provider_status text check (char_length(provider_status) <= 80),
  error_message text check (char_length(error_message) <= 300),
  delivered_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint inbound_is_received check ((direction = 'inbound') = (status = 'received'))
);
comment on column public.message_logs.mother_id is 'Empty when the sender is not registered.';
comment on column public.message_logs.command is 'What the engine recognised, for example MENU. UNKNOWN when it recognised nothing.';
comment on column public.message_logs.body is 'Erased after the retention period. The rest of the row stays.';
create index message_logs_created_idx on public.message_logs (created_at desc);
create index message_logs_mother_idx on public.message_logs (mother_id, created_at desc);
create index message_logs_phone_idx on public.message_logs (phone, created_at desc);
create index message_logs_provider_id_idx on public.message_logs (provider, provider_message_id)
  where provider_message_id is not null;
create index message_logs_reply_idx on public.message_logs (reply_to_id) where reply_to_id is not null;
create index message_logs_template_idx on public.message_logs (template_id) where template_id is not null;
create index message_logs_appointment_idx on public.message_logs (appointment_id) where appointment_id is not null;
create index message_logs_sent_by_idx on public.message_logs (sent_by) where sent_by is not null;

create table public.consent_events (
  id uuid primary key default gen_random_uuid(),
  mother_id uuid not null references public.mothers (id) on delete cascade,
  event_type public.consent_event_type not null,
  channel public.consent_channel not null,
  message_id uuid references public.message_logs (id) on delete set null,
  recorded_by uuid references public.profiles (id) on delete set null,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default clock_timestamp()
);
comment on table public.consent_events is 'Append-only consent history. Rows are never changed.';
create index consent_events_mother_idx on public.consent_events (mother_id, created_at desc);
create index consent_events_message_idx on public.consent_events (message_id) where message_id is not null;

create table public.sms_sessions (
  phone text primary key check (char_length(phone) <= 20),
  mother_id uuid references public.mothers (id) on delete cascade,
  state text not null default 'idle' check (state in ('idle', 'awaiting_reactivation')),
  last_education_key text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.sms_sessions is
  'Short-lived conversation state: a pending START, and which education message was sent last.';
create index sms_sessions_mother_idx on public.sms_sessions (mother_id);

create table public.scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  mother_id uuid not null references public.mothers (id) on delete cascade,
  sequence smallint not null default 1 check (sequence in (1, 2)),
  appointment_time timestamptz not null,
  scheduled_for timestamptz not null,
  status public.reminder_status not null default 'pending',
  attempts smallint not null default 0,
  last_attempt_at timestamptz,
  locked_at timestamptz,
  outcome_reason text check (char_length(outcome_reason) <= 300),
  message_id uuid references public.message_logs (id) on delete set null,
  idempotency_key text not null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scheduled_messages_idempotency_key unique (idempotency_key)
);
comment on column public.scheduled_messages.idempotency_key is
  'Visit, sequence and visit time. One reminder of each sequence can exist for one visit time.';
create index scheduled_messages_due_idx on public.scheduled_messages (scheduled_for) where status = 'pending';
create index scheduled_messages_appointment_idx on public.scheduled_messages (appointment_id);
create index scheduled_messages_mother_idx on public.scheduled_messages (mother_id);
create index scheduled_messages_message_idx on public.scheduled_messages (message_id) where message_id is not null;

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider public.sms_provider not null,
  event_type public.webhook_event_type not null,
  dedupe_key text not null check (char_length(dedupe_key) <= 200),
  provider_event_id text check (char_length(provider_event_id) <= 120),
  status public.webhook_event_status not null default 'received',
  payload jsonb not null default '{}'::jsonb,
  error text check (char_length(error) <= 500),
  duplicate_count integer not null default 0,
  message_id uuid references public.message_logs (id) on delete set null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  constraint webhook_events_dedupe_key unique (provider, event_type, dedupe_key)
);
comment on column public.webhook_events.payload is 'Metadata for troubleshooting. The message text is not copied here.';
create index webhook_events_received_idx on public.webhook_events (received_at desc);
create index webhook_events_message_idx on public.webhook_events (message_id) where message_id is not null;

-- ---------------------------------------------------------------------------
-- Configuration and operations
-- ---------------------------------------------------------------------------
create table public.system_settings (
  id boolean primary key default true check (id),
  demo_mode boolean not null default true,
  default_language public.language_code not null default 'en',
  timezone text not null default 'Africa/Nairobi',
  reminders_enabled boolean not null default true,
  reminder_lead_hours smallint not null default 24 check (reminder_lead_hours between 1 and 168),
  second_reminder_lead_hours smallint check (second_reminder_lead_hours between 1 and 168),
  send_window_start time not null default '08:00',
  send_window_end time not null default '20:00',
  max_send_attempts smallint not null default 3 check (max_send_attempts between 1 and 5),
  message_retention_days smallint not null default 90 check (message_retention_days between 7 and 365),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint send_window_order check (send_window_start < send_window_end),
  constraint second_reminder_is_later check (
    second_reminder_lead_hours is null or second_reminder_lead_hours < reminder_lead_hours
  )
);
comment on table public.system_settings is 'One row of configuration. Holds no secrets.';
comment on column public.system_settings.demo_mode is
  'On: the simulator works and demo_approved content may be sent. Turn off before using real records.';
insert into public.system_settings default values;

create table public.reminder_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null check (trigger in ('cron', 'manual')),
  started_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  claimed integer not null default 0,
  sent integer not null default 0,
  simulated integer not null default 0,
  skipped integer not null default 0,
  failed integer not null default 0,
  retried integer not null default 0,
  error text check (char_length(error) <= 500)
);
comment on table public.reminder_runs is 'One row for each time the reminder function ran.';
create index reminder_runs_started_idx on public.reminder_runs (started_at desc);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text,
  actor_role public.app_role,
  action text not null check (char_length(action) <= 40),
  entity text not null check (char_length(entity) <= 40),
  entity_id text,
  facility_id uuid references public.facilities (id) on delete set null,
  mother_id uuid references public.mothers (id) on delete set null,
  changed_fields text[],
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
comment on table public.audit_logs is
  'Who changed what and when. Names, phone numbers and notes are never copied here.';
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_facility_idx on public.audit_logs (facility_id, created_at desc);
create index audit_logs_mother_idx on public.audit_logs (mother_id) where mother_id is not null;
