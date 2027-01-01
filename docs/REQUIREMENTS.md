# Requirements and where they are met

This document follows every requirement of the SRS (version 1.0) to the code that meets it and the test that proves it. The test results themselves are in [TESTING.md](TESTING.md).

**How to read the tables**

- *Built in* names the main place in the repository.
- *Proven by* names the test file and, where useful, the test. `unit`, `db`, `ui`, `live` and `e2e` are the folders in `tests/`.
- *Status* is one of these:
  - **Done**: built, and the named tests passed.
  - **Person needed**: built and tested by machine, but the SRS also asks for the judgement of a person, which is still open.

**Summary:** 60 functional requirements, 16 quality requirements, 10 business rules. All are built. The connection to Africa's Talking was tested with its real sandbox on 1 January 2027 ([record](AFRICAS_TALKING_SETUP.md#test-record)). Two things are still open, and neither can be done by a program: the clinical review of the health messages, and a usability test with people.

## Functional requirements

### Authentication and access control (SRS 3.1)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-001 | An authorised health worker can sign in with a valid account | Must | `src/features/auth/sign-in.tsx`, Supabase Auth | e2e/access "with a wrong password" (second half), ui/session | Done |
| FR-002 | A signed-in user can sign out, which ends the session | Must | `session-provider.tsx` | e2e/access (sign out, then the Back button), ui/session | Done |
| FR-003 | People who are not signed in get no access | Must | `guards.tsx`, Row Level Security, `verify_jwt` | e2e/access "only sees the sign-in page", live/access "no table can be read", db/access "refuses anonymous access" | Done |
| FR-004 | Data access follows role and facility | Must | `…090100_access_control.sql` | db/access "facility isolation", live/access "between facilities", e2e/access | Done |
| FR-005 | A failed sign-in shows a clear error that reveals nothing about the account | Must | `sign-in.tsx` | live/access, e2e/access, ui/session "gives the same answer" | Done |

### Mother profiles (SRS 3.2)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-006 | Create a profile with the minimum fields | Must | `register-mother-page.tsx`, `register_mother()` | e2e/demonstration 1, db/consent "saves the mother, her consent and her pregnancy together" | Done |
| FR-007 | Unique internal identifier | Must | `mothers.id`; one active record per phone number | db/consent "refuses a phone number that is already active" | Done |
| FR-008 | View and update a profile where permitted | Must | `mother-page.tsx`, `mother-details.tsx` | e2e/records "a number that is already taken", db/access "refuses changes to another facility" | Done |
| FR-009 | Check required fields and the phone number before saving | Must | `mother-schema.ts`, `_shared/phone.ts`, check constraints | ui/register-mother, unit/helpers "phone numbers", db/consent "refuses the number" | Done |
| FR-010 | Mark a profile inactive and keep its history | Should | `mother-details.tsx`, `mothers.status` | e2e/records "a record is made inactive and active again" | Done |

### Pregnancies and appointments (SRS 3.3)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-011 | Record the pregnancy dates | Must | `pregnancy-panel.tsx`, `pregnancies` | e2e/records "a pregnancy is added, corrected, closed and reopened" | Done |
| FR-012 | Create an appointment linked to a mother and a facility | Must | `appointment-form.tsx`, `appointments` | e2e/demonstration 2 | Done |
| FR-013 | View and update appointments | Must | `appointments-page.tsx`, `appointment-actions.tsx` | e2e/records "an appointment is moved, cancelled and reopened" | Done |
| FR-014 | Check the date and the linked records | Must | `prepare_appointment()` | db/reminders "booking rules", e2e/demonstration 2 | Done |
| FR-015 | The next appointment is available by SMS where consent permits | Must | `_shared/sms/engine.ts` (option 1) | unit/engine, e2e/demonstration 3, live/sms | Done |
| FR-016 | Keep the reminder status of an appointment | Should | `scheduled_messages`, `reminder-note.tsx` | e2e/demonstration 2 and 6, db/reminders | Done |

### Consent and communication preferences (SRS 3.4)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-017 | Record agreement before non-essential messages are sent | Must | registration form, `consent-panel.tsx` | db/consent "records a refusal, and leaves consent open when nothing was asked", ui/register-mother | Done |
| FR-018 | Record consent events with type and time | Must | `consent_events` (rows can only be added) | db/consent "keeps the full history unchangeable" | Done |
| FR-019 | STOP or ACHA opts out and prevents further messages | Must | `engine.ts`, `outbound.ts`, `reminders.ts` | unit/engine "consent", e2e/demonstration 4, live/sms | Done |
| FR-020 | START or ANZA only begins; YES or NDIO confirms | Must | `engine.ts`, `sms_sessions` | unit/engine "needs START and then YES", db/consent, e2e/demonstration 4 | Done |
| FR-021 | Keep the language preference | Must | `mothers.preferred_language` | unit/engine "gets the menu in her language", live/sms "answers in Kiswahili" | Done |
| FR-022 | Check consent before reminders and other messages | Must | `reminders.ts`, `send-message` | unit/reminders "blocks the reminder", live/sms, e2e/demonstration 4 | Done |

### Incoming SMS and commands (SRS 3.5)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-023 | Receive an SMS through the webhook or the simulator | Must | `at-incoming`, `sms-simulator`, `_shared/inbound.ts` | live/sms (both ways in), [sandbox record](AFRICAS_TALKING_SETUP.md#test-record) | Done |
| FR-024 | Ignore case and surrounding spaces | Must | `_shared/sms/commands.ts` | unit/engine "reading commands" | Done |
| FR-025 | MENU and ORODHA return the menu | Must | `engine.ts`, `texts.ts` | unit/engine, e2e/demonstration 3 | Done |
| FR-026 | HELP and MSAADA return instructions | Must | same | unit/engine, e2e/records "a new SMS and the decision of the mother appear without reloading the page" | Done |
| FR-027 | Option 1 returns the next appointment | Must | same | unit/engine, e2e/demonstration 3 | Done |
| FR-028 | Option 2 returns approved education | Must | `engine.ts`, `store.ts` | unit/engine, e2e/demonstration 3 (compares with the approved texts) | Done |
| FR-029 | Option 3 returns approved warning signs without a diagnosis | Must | same | unit/engine, e2e/demonstration 3 | Done |
| FR-030 | Option 4 returns the details of her facility | Must | `facilityReply()` | unit/engine, e2e/administration "a facility is corrected" | Done |
| FR-031 | A helpful answer to anything else | Must | `engine.ts` | unit/engine "is pointed to a health facility when she writes" | Done |
| FR-032 | No AI model writes medical answers | Must | fixed keyword table, approved templates | code review: no AI library or service in `package.json` or `supabase/functions` | Done |
| FR-033 | Unknown senders learn nothing private | Must | `engine.ts` (first check) | unit/engine "an unregistered number", live/sms | Done |

### Approved health information (SRS 3.6)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-034 | Templates in English and Kiswahili | Must | `message_templates` (one row per language, same key) | e2e/administration "a text is written, reviewed…", content page | Done |
| FR-035 | An approval status before a template can be sent | Must | `guard_template()` | db/messages-and-content "health content" | Done |
| FR-036 | Only active, approved templates are returned | Must | `sendableReviewStates()` | db/messages-and-content, live/sms, e2e/demonstration 3 | Done |
| FR-037 | A content manager can add and update templates, with review | Should | `content-editor-page.tsx`, `template-editor.tsx` | e2e/administration "a text is written, reviewed by somebody else, published and taken offline" | Done |
| FR-038 | A safe answer when no approved template exists | Must | `texts.ts` (`seekCare`, `noEducation`) | unit/engine "gets safe advice to seek care when no approved content exists" | Done |

### Appointment reminders (SRS 3.7)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-039 | Create a reminder task according to the policy | Must | `plan_reminders()` | db/reminders "planning" | Done |
| FR-040 | Check consent immediately before sending | Must | `reminders.ts` (`currentConsent`) | unit/reminders, live/sms | Done |
| FR-041 | Never process a reminder twice | Must | `claim_due_reminders()` (`for update skip locked`), unique key | db/reminders "hands out a due reminder once", live/sms "although two schedulers run at the same moment", e2e/demonstration 6 | Done |
| FR-042 | Record the outcome: sent, failed, skipped or simulated | Must | `finish_reminder()`, reminders page | unit/reminders, db/reminders | Done |
| FR-043 | Timing and wording can be configured | Must | Settings, template `visit_reminder` | db/reminders "follows changes to the settings", e2e/administration "the settings refuse impossible values" | Done |
| FR-044 | Neutral, non-sensitive wording | Must | `texts.ts`, `demo/content.ts` ("clinic visit", no mention of pregnancy) | unit/engine "keeps reminders within one part" | Person needed (content review) |

### Facility information (SRS 3.8)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-045 | Store the facility details | Must | `facilities` | e2e/administration "a facility is corrected" | Done |
| FR-046 | Return them by SMS | Must | `facilityReply()` | same test, unit/engine | Done |
| FR-047 | Only authorised users may change them | Must | policy "Administrators can update facilities" | db/access "lets only administrators change settings and facilities", e2e/access | Done |

### Message logs and reports (SRS 3.9)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-048 | Log incoming and outgoing messages with time and status | Must | `message_logs` | live/sms, e2e/demonstration 5 | Done |
| FR-049 | A queued or submitted message is not a delivered one | Must | `record_send_result()`, `apply_delivery_report()`, `labels.ts` | db/messages-and-content "delivery status", unit/africastalking, ui/messages | Done |
| FR-050 | Review message activity within role and facility | Must | SMS Centre, policy on `message_logs` | db/access, e2e/access | Done |
| FR-051 | Filter by date, direction, status or mother | Should | `messages-page.tsx` | e2e/demonstration 5, e2e/records "filters stay in the address" | Done |
| FR-052 | A basic summary of activity | Should | overview, reports, `dashboard_summary()`, `report_summary()` | db/messages-and-content, e2e/administration "reports are counted" | Done |

### SMS provider and simulator (SRS 3.10)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-053 | An internal SMS simulator | Must | `simulator-page.tsx`, `sms-simulator` | e2e/demonstration 3 and 4, ui/messages | Done |
| FR-054 | The command processor does not depend on the provider | Must | `SmsProvider` in `_shared/providers/types.ts`; `receiveSms()` is the only entrance | unit/engine runs without provider and database, live/sms uses both ways in | Done |
| FR-055 | Connection to the Africa's Talking Sandbox | Should | `providers/africastalking.ts`, `at-incoming`, `at-delivery` | unit/africastalking, live/sms "Africa's Talking callbacks", [sandbox record](AFRICAS_TALKING_SETUP.md#test-record) | Done. The sandbox reported no message as delivered, [details](AFRICAS_TALKING_SETUP.md#delivery-reports-in-the-sandbox). |
| FR-056 | Credentials stay on the server | Must | Edge Function secrets, Vault | e2e/administration "the published files contain no secret", live/access "the status page never contains a secret" | Done |
| FR-057 | Repeated webhook events are processed once | Must | `register_inbound_sms()`, unique key on `webhook_events` | live/sms "arriving five times at once, counts once", db/messages-and-content | Done |

### Audit and operational records (SRS 3.11)

| ID | Requirement | Priority | Built in | Proven by | Status |
| --- | --- | --- | --- | --- | --- |
| FR-058 | Record important administrative actions | Must | `write_audit()`, activity log | db/access "records who changed what, without copying personal details" | Done |
| FR-059 | Record webhook errors and failures | Must | `webhook_events.error`, `message_logs.error_message`, `reminder_runs.error` | db/messages-and-content "allows another attempt when the first one failed", unit/reminders "failures" | Done |
| FR-060 | Correct or deactivate records without losing the audit history | Should | no right to delete, status fields, consent history | db/access "gives signed-in users no right to delete", e2e/records | Done |

## Quality requirements (SRS 6)

| ID | Requirement | How it is met | Proven by | Status |
| --- | --- | --- | --- | --- |
| NFR-001 | Usability: clear labels, consistent navigation, understandable messages | One navigation, one set of components, wording kept in `labels.ts` | e2e/layout, e2e/records; task sheet in [TESTING.md](TESTING.md#usability-test-to-be-done-with-people) | Person needed (usability test) |
| NFR-002 | SMS clarity: short, plain language | Every system text has at most two SMS parts, reminders have one | unit/engine "fits the SMS alphabet and at most two parts" | Person needed (content review) |
| NFR-003 | English and Kiswahili for all commands and templates | Two complete sets of texts | unit/engine "has the same messages in both languages", live/sms | Done; the Kiswahili should still be read by a fluent health worker |
| NFR-004 | Accessibility: keyboard, readable text, contrast | Native controls, visible focus, labels on every field | e2e/layout: automatic WCAG 2.2 AA check of every page on three screen sizes, dialogs by keyboard | Done |
| NFR-005 | Sign-in required, records protected by role and facility | Row Level Security on every table | db/access, live/access | Done |
| NFR-006 | No credentials in the browser code | Only the publishable key is built in | e2e/administration "the published files contain no secret" | Done |
| NFR-007 | SMS contain little personal information | No names in any SMS, no clinical details, appointment notes are never sent | unit/engine, unit/helpers "finds tokens that would not be filled in" | Done |
| NFR-008 | Nothing non-essential is sent without consent | Consent is checked at each of the three ways out: replies, reminders, staff messages | unit/engine, unit/reminders, live/sms, e2e/demonstration 4 | Done |
| NFR-009 | Invalid commands, duplicates and provider failures do no damage | Fixed statuses, controlled retries, no repeat after an unclear outcome | unit/reminders "failures", unit/africastalking, live/sms "nothing is processed twice" | Done |
| NFR-010 | Queued, submitted, delivered, failed and simulated are distinct | Nine statuses, each with an explanation in the SMS Centre | ui/messages "is never better than what is known", unit/africastalking | Done |
| NFR-011 | Answers within the targets of the test plan | Region next to the database, indexes, pages of 25 rows | `npm run measure`, results in [TESTING.md](TESTING.md#response-times) | Done |
| NFR-012 | Command processor separate from the provider | See FR-054 | unit/engine | Done |
| NFR-013 | Repeatable tests with synthetic records | `npm run demo:reset`, tests create and remove their own records | live and e2e suites | Done |
| NFR-014 | Important events are recorded with time | `audit_logs`, `consent_events`, `message_logs`, `webhook_events`, `reminder_runs` | db/access, db/consent | Done |
| NFR-015 | Works in current browsers | Standard web features only | see [TESTING.md](TESTING.md#browsers) | Done |
| NFR-016 | Failures are shown and never presented as success | Error states on every page, time limits on every request, pages that keep their content without a network | ui/messages "says so when there is no answer", ui/components "errors", ui/unknown, ui/connection, e2e/records "with an unsteady connection", unit/reminders | Done |

## Business rules (SRS 7.1)

| ID | Rule | Enforced in |
| --- | --- | --- |
| BR-001 | Active consent is needed before non-essential messages | `engine.ts`, `reminders.ts`, `send-message` |
| BR-002 | STOP and ACHA come before everything else | `parseCommand()` accepts them at the start of any message; `engine.ts` handles them in every state |
| BR-003 | START needs YES | `engine.ts` with `sms_sessions`; a START expires after 24 hours |
| BR-004 | Only approved and published templates are sent | `sendableReviewStates()`, constraint `published_needs_approval`, `guard_template()` |
| BR-005 | No diagnosis, prescription or triage | fixed keyword table; every unclear message is answered with "go to the nearest health facility" |
| BR-006 | Unknown numbers receive nothing private | `engine.ts` answers them before it reads anything else |
| BR-007 | A reminder is processed once | `claim_due_reminders()`, `idempotency_key` |
| BR-008 | Submission is not delivery | only a delivery report can set `delivered` |
| BR-009 | Preferred language, unless the command shows another | `ParsedCommand.language` |
| BR-010 | Short, neutral SMS | `texts.ts`, length check in the content editor |

## Decisions that refine the SRS

The SRS asks for a record of each change (9.1) and leaves some points open (9.2). These are the decisions taken during development. **Approval by the supervisor is still open for all of them.**

| No. | Concerns | Decision | Reason | Effect |
| --- | --- | --- | --- | --- |
| CR-1 | FR-035, FR-036, BR-004 | Added the review status **demonstration only**. An administrator can give it, it is always labelled, and it is never sent to real phones. | AT-007 needs a health message to show, but no clinician has reviewed any yet. | The demonstration works without pretending that a clinical approval exists. |
| CR-2 | FR-048 | Message texts are stored, then erased after 90 days (7 to 365, adjustable). Time, direction and status stay. | The SMS Centre has to show conversations. The proposal warns against keeping content longer than needed. | Retention period of 9.2 is set, and can be changed. |
| CR-3 | FR-021, BR-009 | Kiswahili words are answered in Kiswahili. English words and numbers follow the preferred language. | "1" and "MENU" are used by everybody, so they do not show a language. | Language question of 9.2 is settled. |
| CR-4 | FR-019 | A mother who has opted out still gets a short notice when she writes: how to restart, and to go to a facility if she is unwell. | Silence could be dangerous, and she asked. | No information or reminder is sent. |
| CR-5 | FR-020 | Staff can never opt a mother back in after an opt-out. Only START and YES from her phone does it. | SRS 4.1 forbids a silent override. | Enforced by the database. |
| CR-6 | FR-004 | Three roles: administrator, health worker, content reviewer. Reviewers cannot open records of mothers. | The brief asks for them, and they separate duties. | Several facilities, each seeing only its own mothers. |
| CR-7 | FR-039, FR-043 | One reminder 24 hours before, sent between 08:00 and 20:00. A second one is optional. | Default of the brief. | Adjustable in the settings. |
| CR-8 | FR-006 | Name, phone, language, facility and consent. Pregnancy dates are optional. No ID number, no clinical notes. | Data minimisation (SRS 5.4). | Smallest useful record. |
