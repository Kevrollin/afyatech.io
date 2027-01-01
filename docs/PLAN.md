# AfyaTech: technical interpretation and implementation plan

This is the plan written before development. It covers how the two project documents were read, where they disagree, what was decided, and how the system is put together. The [checklist at the end](#7-development-checklist) shows what has been done since. [REQUIREMENTS.md](REQUIREMENTS.md) follows each requirement to its code and test.

## 1. What the documents ask for

**In one sentence:** an expectant mother with a basic phone texts a keyword and gets a short, approved answer in English or Kiswahili, while health workers manage her record, consent and visits from a web dashboard.

Five rules in the SRS shape almost every technical decision:

| Rule | Consequence in the design |
| --- | --- |
| Consent comes first (FR-017 to FR-022, BR-001 to BR-003) | Consent is an append-only history. The current state is worked out from it by the database. Every send checks it. |
| Only approved content is sent (FR-035, FR-036, BR-004) | Health messages live in a table with a review status. The SMS engine can only read sendable rows. |
| No diagnosis, no AI answers (FR-032, BR-005) | The engine is a fixed keyword table. There is no free-text interpretation. |
| A submitted message is not a delivered message (FR-049, BR-008) | Every status comes from a provider response or a delivery report. The simulator has its own status, `simulated`. |
| One command engine for every channel (FR-054, NFR-012) | The simulator and the Africa's Talking webhook call the same function. Only the adapter that sends the reply differs. |

## 2. Where the documents disagree, and what was decided

| # | Issue | Decision |
| --- | --- | --- |
| 1 | The demonstration must return education and warning-sign messages (AT-007), but no clinician has reviewed any content yet, and unreviewed content must not be sent (BR-004). | Added a review status, **demo approved**. It is an explicit approval by the project owner for fictional records only. It is always labelled "Demonstration only", never sent through the live SMS service, and it stops being sendable when demonstration mode is switched off. |
| 2 | Proposal Appendix A says not to store unnecessary message content. The brief asks for a full message history. | Message text is stored so the SMS Centre works, then erased after a set number of days (90 by default). The time, direction and status stay. |
| 3 | The brief says MENU answers in the mother's preferred language. BR-009 says a command that clearly indicates a language wins. | Kiswahili keywords (ORODHA, MSAADA, ACHA, ANZA, NDIO) always get a Kiswahili answer. MENU, HELP, STOP, START, YES and the numbers follow the preferred language. |
| 4 | STOP blocks messages, but a mother who has opted out may still text the service. | She gets one short service notice: how to restart, and to go to a health facility if she is unwell. No education or appointment details are sent. |
| 5 | Staff must not be able to override an opt-out (SRS 4.1), but a simulator could be used to do exactly that. | The simulator only works in demonstration mode, and staff can only simulate numbers from their own facility. The database refuses a staff opt-in after an opt-out. |
| 6 | The SRS names health workers only. The brief adds administrators and content reviewers. | Three staff roles: administrator, health worker, content reviewer. Reviewers cannot open maternal records. |
| 7 | The architecture figure in both documents draws the "scheduled reply" arrow from the dashboard to the mother. | Reminders start in the database scheduler and leave through the SMS adapter. A corrected diagram is in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 8 | The SRS contents page lists sections 3.1 to 3.5, but the body has 3.1 to 3.11. | No effect on the software. Worth correcting in the SRS before submission. |
| 9 | The brief uses the key names `ANON_KEY` and `SERVICE_ROLE_KEY`. Supabase is retiring those keys in early 2027. | The project uses the replacement publishable and secret keys. |

Open items from SRS section 9.2:

| Item | Decision |
| --- | --- |
| Registration fields | Name, phone number, language, facility, consent. Pregnancy dates are optional. No ID number and no clinical notes. |
| Reminder schedule | 24 hours before the visit, sent between 08:00 and 20:00. A second reminder is optional. All of it can be changed in Settings. |
| Language selection | Chosen at registration. Keyword cues follow decision 3. |
| Content approval | Content reviewer role. A named clinician still has to be appointed. |
| Retention period | Message text is kept for 90 days by default. |
| Facility access | Several facilities, each seeing only its own mothers. |

## 3. Architecture

```
React dashboard (Vercel)  ──►  Supabase  ──►  Africa's Talking Sandbox
```

Supabase is the whole backend. There is no other server.

| Part | Job |
| --- | --- |
| PostgreSQL | Tables, rules that must never be broken (consent, one reminder per visit, audit trail) and report queries |
| Row Level Security | Who may see and change which records |
| Auth | Staff sign-in and sessions |
| Edge Functions | Everything that needs a secret or a provider: SMS engine, webhooks, reminders, staff accounts |
| Cron with pg_net | Calls the reminder function every five minutes |
| Vault | Holds the secret that the scheduled job uses |
| Realtime | Pushes new messages and visits to open dashboards |

The dashboard reads and writes ordinary records directly through the Supabase client, protected by Row Level Security. Anything privileged goes through an Edge Function.

### Edge Functions

| Function | Called by | Protection |
| --- | --- | --- |
| `sms-simulator` | Dashboard | Signed-in staff, own facility, demonstration mode only |
| `at-incoming` | Africa's Talking | Secret token in the callback URL |
| `at-delivery` | Africa's Talking | Secret token in the callback URL |
| `send-message` | Dashboard | Signed-in staff, own facility, consent check |
| `process-reminders` | Cron, or staff for a manual test | Cron secret, or signed-in staff |
| `manage-users` | Dashboard | Administrators |
| `system-status` | Dashboard | Administrators |

## 4. Database

Twelve tables from the SRS, plus two supporting ones:

`facilities`, `profiles`, `mothers`, `pregnancies`, `appointments`, `consent_events`, `message_templates`, `message_logs`, `sms_sessions`, `scheduled_messages`, `webhook_events`, `audit_logs`, and `system_settings` (one row of configuration) and `reminder_runs` (one row per scheduler run).

Rules kept in the database, so that no screen or function can skip them:

- A mother's consent state only changes when a consent event is added.
- Staff cannot opt a mother back in after she has opted out.
- Booking, moving or cancelling a visit creates, moves or cancels its reminder.
- A reminder can be claimed by one worker only, and each visit time gets it once.
- Changes to records are written to the audit log.

## 5. Order of work

1. Project setup, design system and layout
2. Database migrations, access rules and database tests
3. SMS engine, simulator and Africa's Talking adapter, with unit tests
4. Edge Functions
5. Dashboard modules
6. Reminders and scheduling
7. Live tests on the Supabase project, browser tests, responsive checks
8. Demo data, documentation and deployment preparation

## 6. What is needed from the project owner

| Item | Needed for |
| --- | --- |
| Supabase project linked, and three values filled in `.env` | Applying the database, deploying functions, live tests |
| Africa's Talking account, sandbox API key and short code | A real sandbox conversation |
| Vercel account | Publishing the dashboard |
| A qualified health professional | Approving the health messages. Nothing in this project replaces this. |

## 7. Development checklist

State on 1 January 2027.

**Phase 1: foundation**

- [x] Project setup: React, TypeScript, Vite, Tailwind CSS, routing, code checks
- [x] Design system: colours, type, fields, dialogs, tables, notices, loading and error states
- [x] Frame with navigation for computer, tablet and phone

**Phase 2: database**

- [x] 14 tables with constraints and indexes
- [x] Row Level Security for three roles, rights by column
- [x] Rules for consent, appointments, reminders, content and activity log
- [x] Live updates and scheduled jobs
- [x] Database tests

**Phase 3: SMS**

- [x] Command engine in English and Kiswahili
- [x] Built-in simulator
- [x] Africa's Talking: sending, receiving, delivery reports, protected callbacks
- [x] Conversations and a reminder through the real sandbox ([record](AFRICAS_TALKING_SETUP.md#test-record))
- [x] Repeated events, too many messages, provider failures

**Phase 4: Edge Functions**

- [x] Seven functions, deployed to the project

**Phase 5: dashboard**

- [x] Sign-in, password recovery, own account
- [x] Overview, mothers, pregnancies, appointments
- [x] SMS Centre, reminders, simulator
- [x] Health content with review
- [x] Facilities, reports with export, settings, staff accounts, activity log

**Phase 6: reminders**

- [x] Planning, sending, controlled retries, run history
- [x] Scheduler running on the hosted project

**Phase 7: verification**

- [x] Tests for rules, database, interface, hosted backend and complete workflows
- [x] Screen sizes, accessibility check, browsers, response times
- [x] Security tests for roles, facilities and secrets

**Phase 8: handover**

- [x] Fictional demonstration records, with a command to reset them
- [x] Documentation
- [x] Configuration for Vercel

**Still open, with the project owner**

- [x] Dashboard published on Vercel: https://afyatech-io.vercel.app ([guide](DEPLOYMENT.md#10-dashboard-on-vercel))
- [ ] Open the published dashboard on a real phone and in Safari
- [ ] Clinical review of all health messages in both languages
- [ ] Usability test with a group approved by the supervisor ([task sheet](TESTING.md#usability-test-to-be-done-with-people))
- [ ] Approval of the [decisions that refine the SRS](REQUIREMENTS.md#decisions-that-refine-the-srs) by the supervisor
