# Database

PostgreSQL 17, hosted by Supabase. The whole structure is defined by the files in `supabase/migrations/`, which are applied in order with `npm run db:push`. Nothing is changed by hand.

## Entity-relationship diagram

The diagram shows the tables with their most important columns. Times such as "created at" and "changed at" are left out. A circle at the end of a line means that the link may be missing: a message from an unknown number belongs to no mother, and an administrator to no facility.

```mermaid
erDiagram
  facilities |o--o{ profiles : "employs"
  facilities ||--o{ mothers : "registers"
  facilities ||--o{ appointments : "hosts"
  profiles |o--o{ mothers : "registered"
  mothers ||--o{ pregnancies : "has"
  mothers ||--o{ appointments : "attends"
  mothers ||--o{ consent_events : "decides"
  mothers |o--o{ message_logs : "sends and receives"
  mothers ||--o{ scheduled_messages : "is reminded"
  mothers |o--o{ sms_sessions : "is texting"
  pregnancies |o--o{ appointments : "belongs to"
  appointments ||--o{ scheduled_messages : "plans"
  scheduled_messages |o--o| message_logs : "results in"
  message_templates |o--o{ message_logs : "is the text of"
  message_logs |o--o{ consent_events : "caused"
  message_logs |o--o{ webhook_events : "arrived as"
  profiles |o--o{ audit_logs : "acted"

  facilities {
    uuid id PK
    text name UK
    text location
    text phone
    text opening_hours
    text sms_note_en
    record_status status
  }
  profiles {
    uuid id PK "the Auth user"
    text full_name
    text email
    app_role role
    uuid facility_id FK
    account_status status
    boolean must_change_password
  }
  mothers {
    uuid id PK
    uuid facility_id FK
    text full_name
    text phone "unique while active"
    language_code preferred_language
    consent_status consent_status "follows from consent_events"
    record_status status
  }
  pregnancies {
    uuid id PK
    uuid mother_id FK
    date lmp_date
    date due_date
    due_date_basis due_date_basis
    pregnancy_status status "one active per mother"
    date ended_on
  }
  appointments {
    uuid id PK
    uuid mother_id FK
    uuid pregnancy_id FK
    uuid facility_id FK
    timestamptz scheduled_at
    appointment_type type
    text notes "never sent by SMS"
    appointment_status status
  }
  consent_events {
    uuid id PK
    uuid mother_id FK
    consent_event_type event_type
    consent_channel channel
    uuid message_id FK
    uuid recorded_by FK
    timestamptz created_at
  }
  message_templates {
    uuid id PK
    text key "same for both languages"
    language_code language
    content_category category
    text body
    review_status review_status
    boolean is_published
    uuid reviewed_by FK
  }
  message_logs {
    uuid id PK
    message_direction direction
    message_kind kind
    sms_provider provider
    message_status status
    uuid mother_id FK "empty for unknown numbers"
    text phone
    text body "erased after the retention period"
    text command
    uuid template_id FK
    text provider_message_id
    text error_message
  }
  scheduled_messages {
    uuid id PK
    uuid appointment_id FK
    smallint sequence
    timestamptz scheduled_for
    reminder_status status
    smallint attempts
    text outcome_reason
    text idempotency_key UK
  }
  sms_sessions {
    text phone PK
    uuid mother_id FK
    text state
    text last_education_key
    timestamptz expires_at
  }
  webhook_events {
    uuid id PK
    webhook_event_type event_type
    text dedupe_key UK
    webhook_event_status status
    integer duplicate_count
    text error
  }
  audit_logs {
    bigint id PK
    uuid actor_id FK
    text action
    text entity
    text entity_id
    text_array changed_fields
    jsonb details
  }
  reminder_runs {
    uuid id PK
    text trigger
    integer claimed
    integer simulated
    integer failed
    text error
  }
  system_settings {
    boolean id PK "only one row"
    boolean demo_mode
    smallint reminder_lead_hours
    time send_window_start
    time send_window_end
    smallint message_retention_days
  }
```

## Tables

| Table | Purpose |
| --- | --- |
| `facilities` | Health facilities. Their contact details are sent to mothers by SMS. |
| `profiles` | Staff accounts: role, facility, status. An Auth account without a profile has no access to anything. |
| `mothers` | The smallest useful record: name, phone, language, facility, consent. No ID number, no clinical notes. |
| `pregnancies` | Dates only. At most one active pregnancy for each mother. |
| `appointments` | Visits, with type, status and an optional note for staff. |
| `consent_events` | The history of every decision about SMS. Rows can be added, never changed. |
| `message_templates` | Health texts in English and Kiswahili, with their review status. |
| `message_logs` | Every SMS in both directions, with its real status. |
| `scheduled_messages` | One row for each planned reminder, with its outcome. |
| `sms_sessions` | Short memory of a conversation: a START that waits for YES, and which education text came last. Expires after 24 hours. |
| `webhook_events` | Every event from an SMS provider. Recognises repeats and keeps errors. Holds no message text. |
| `audit_logs` | Who changed what, and when. Names, phone numbers and notes are never copied into it. |
| `reminder_runs` | One row for each run of the reminders. |
| `system_settings` | One row with the settings of the system. Holds no secrets. |

The first twelve are the entities of the SRS (5.1). The last two were added to run the system.

## Rules that the database enforces

These rules hold for the dashboard, the Edge Functions and every script. No screen can go around them.

| Rule | How |
| --- | --- |
| A mother's consent changes only when an event is recorded | Trigger `guard_consent_status` refuses a direct change, even with the server key |
| Staff cannot undo an opt-out | Trigger `apply_consent_event` |
| Consent history cannot be changed | Trigger `refuse_consent_change`, no right to update or delete |
| A phone number belongs to one active record only | Unique index `mothers_active_phone_key` |
| The due date is the first day of the last period plus 280 days when that is the basis | Trigger `prepare_pregnancy` |
| Appointments are booked in the future, for the right pregnancy, and not twice at the same time | Trigger `prepare_appointment`, unique index `appointments_no_double_booking` |
| An appointment cannot be completed before its day or missed before its time | Trigger `prepare_appointment` |
| Every change of an appointment updates its reminder | Trigger `plan_reminders_on_update` |
| One reminder for each visit time | Unique `idempotency_key` |
| A reminder is given to one run only | `claim_due_reminders()` with `for update skip locked` |
| Only approved texts are published, and a changed text loses its approval | Trigger `guard_template`, constraint `published_needs_approval` |
| Nobody raises their own rights | Trigger `guard_profile_update` |
| A message status never moves backwards | `advance_message_status()` |
| Changes are written to the activity log | Trigger `write_audit` on eight tables |

## Who may do what

Two layers work together: *grants* decide which columns a signed-in person may touch at all, *Row Level Security* decides which rows. There are no rules for visitors who are not signed in, so they reach nothing. Nobody who uses the dashboard can delete a record.

| Table | Health worker | Administrator | Content reviewer |
| --- | --- | --- | --- |
| `mothers`, `pregnancies`, `appointments` | read, add, change: own facility | read, add, change: all | no access |
| `consent_events` | read; add decisions made in person: own facility | same, all facilities | no access |
| `message_logs`, `scheduled_messages` | read: own facility | read: all | no access |
| `message_templates` | read; write drafts; change unpublished texts | same; publish; allow for demonstration | read; write; approve; publish |
| `facilities` | read | read, add, change | read |
| `profiles` | own, and colleagues of the facility; change own name | read, add, change: all | own; change own name |
| `system_settings`, `reminder_runs` | read | read; change settings | read |
| `audit_logs` | read: own facility | read: all | no access |
| `webhook_events` | no access | read | no access |
| `sms_sessions` | no access | no access | no access |

A message from an unknown number belongs to no facility. Only administrators see it, and the person who typed it in the simulator.

The Edge Functions use the server role, which is not bound by Row Level Security. Therefore each function first checks who is calling, and reads the record of a mother with the rights of that person.

## Functions

| Function | Who may call it | Purpose |
| --- | --- | --- |
| `register_mother()` | Signed-in staff, with their own rights | Saves mother, consent and pregnancy together, or nothing |
| `dashboard_summary()` | Same | Figures of the overview |
| `report_summary(from, to, facility)` | Same | Figures of the reports: counts only |
| `scheduler_status()` | Administrators | State of the scheduled job |
| `register_inbound_sms()` | Edge Functions only | Stores an incoming SMS exactly once |
| `record_send_result()` | Edge Functions only | Stores the answer of the provider |
| `apply_delivery_report()` | Edge Functions only | Applies a delivery report once, also when it arrives early |
| `claim_due_reminders()`, `finish_reminder()` | Edge Functions only | Hands out reminders and records their outcome |

Helper functions and triggers are in the schema `private`, which the API does not expose.

## Scheduled jobs

| Job | When | What it does |
| --- | --- | --- |
| `afyatech-reminders` | Every five minutes | Calls `process-reminders`, but only when a reminder is due |
| `afyatech-housekeeping` | Daily at 03:20 Kenyan time | Erases old message texts and removes old technical records |

The reminder job reads the address of the project and its secret from Supabase Vault. `npm run db:push` puts them there from `.env`.

## How long data is kept

| Data | Kept for | Why |
| --- | --- | --- |
| Mothers, pregnancies, appointments | Until a person decides otherwise. Records are closed, not deleted. | Needed for care and for the history |
| Consent history | Same | Proof of each decision (SRS 5.6) |
| Text of messages | 90 days, adjustable from 7 to 365. Then the text is erased and the rest of the row stays. | The SMS Centre needs recent texts. Older ones only carry risk. |
| Webhook events | The same number of days | Troubleshooting |
| Conversation sessions | 24 hours, removed after a week | Not needed any longer |
| Reminder runs | 90 days | Operation |
| Activity log | No limit in the prototype | Accountability |

These periods are technical defaults for a prototype. Before any use with real people, the facility has to approve a retention schedule and a way to correct, hand over and delete data on request (SRS 5.6). A function for deleting a person completely is left out on purpose until that process exists.

## Working on the database

1. Add a file to `supabase/migrations/`, named `<date and time>_<what it does>.sql`. Never change a file that has already been applied.
2. `npm test` applies all migrations to a local PostgreSQL inside the test and checks the rules.
3. `npm run db:push` applies the new file to the linked project.
4. `npm run db:types` updates the TypeScript types, so that the compiler finds every place that has to change.
