# Architecture

AfyaTech has two kinds of users and one backend. Mothers use SMS on any phone. Health workers use a dashboard in the browser. Supabase is the whole backend: there is no other server.

## The system at a glance

```mermaid
flowchart LR
  mother["Mother<br/>any mobile phone"]
  at["Africa's Talking<br/>SMS gateway"]
  staff["Health worker, administrator,<br/>content reviewer"]
  web["Dashboard<br/>React, hosted on Vercel"]

  subgraph supabase["Supabase"]
    fn["Edge Functions<br/>SMS engine, reminders,<br/>staff accounts"]
    db[("PostgreSQL<br/>records, rules,<br/>Row Level Security")]
    auth["Auth"]
    cron["Cron and Vault"]
    live["Realtime"]
  end

  mother <-->|SMS| at
  at <-->|"callback / API"| fn
  staff --> web
  web -->|"sign in"| auth
  web -->|"read and write records"| db
  web -->|"send, simulate, manage"| fn
  fn <--> db
  cron -->|"every five minutes"| fn
  db --> live
  live -->|"what has changed"| web
```

The architecture figure in the proposal and the SRS draws the "scheduled reply" arrow from the dashboard. Reminders really start in the database scheduler, go through an Edge Function and leave through the SMS gateway, as shown here. The dashboard does not have to be open.

## Four principles

1. **One SMS engine.** The simulator and the Africa's Talking webhook call the same function, `receiveSms()`. They differ only in who carries the reply.
2. **Rules live in the database.** Consent, one reminder per visit, who may see what: these hold for every screen, function and script, because PostgreSQL enforces them.
3. **Nothing is claimed without evidence.** A message is "delivered" only when the provider reports it. Simulated messages carry a status of their own.
4. **As few parts as possible.** The dashboard talks to the database directly where Row Level Security is enough. Edge Functions exist only where a secret, a provider or special rights are needed.

## What happens when an SMS arrives

```mermaid
sequenceDiagram
  participant P as Phone or simulator
  participant F as at-incoming or sms-simulator
  participant I as receiveSms()
  participant E as SMS engine
  participant D as Database
  participant S as SMS provider

  P->>F: "2"
  F->>F: check the token, or the signed-in user
  F->>I: sender, text, message ID
  I->>D: register the message
  alt this message ID is already known
    D-->>I: duplicate
    I-->>F: done, nothing is sent
  else new
    I->>E: phone number and text
    E->>D: who is this? which consent? which session?
    E->>D: approved texts in her language
    E-->>I: one or two replies
    loop each reply
      I->>D: save it as queued
      I->>S: hand it over
      S-->>I: accepted, refused or no answer
      I->>D: save the outcome
    end
  end
```

**The engine step by step** (`supabase/functions/_shared/sms/engine.ts`):

1. *Read the command.* Case, spaces and punctuation do not matter. The whole message has to be the command, so "2 weeks of pain" is never read as option 2. STOP and ACHA are the exception: they count at the start of any message.
2. *Find the mother by her number.* An unknown number gets one neutral answer that reveals nothing.
3. *Consent commands first.* STOP, START and YES work in every state.
4. *Check consent.* Without it she gets a short notice on how to restart, and nothing else.
5. *Answer the option.* Appointment details come from her record, health texts only from approved templates, facility details from her facility.
6. *Anything else* gets the fallback: how to use the menu, and to go to the nearest health facility if she is unwell.

The engine decides what to say and which consent event to record. It knows no provider and no database: it reaches data through an interface (`ConversationStore`), so it is tested without either.

A number that sends more than 30 messages in ten minutes gets no more replies for a while. This stops two machines from answering each other for ever.

## What happens with a reminder

```mermaid
sequenceDiagram
  participant W as Health worker
  participant D as Database
  participant C as Cron
  participant R as process-reminders
  participant S as SMS provider

  W->>D: book an appointment
  D->>D: trigger plans one reminder, 24 hours before, between 08:00 and 20:00
  loop every five minutes
    C->>D: is anything due?
    C->>R: call with the scheduler secret, only if something is due
    R->>D: claim due reminders (each goes to one run only)
    R->>D: read consent again, right before sending
    alt no consent, moved, cancelled or passed
      R->>D: skipped, with the reason
    else allowed
      R->>S: send
      R->>D: sent, simulated or failed, or planned again
    end
  end
```

- Moving, cancelling or closing an appointment moves or cancels its reminder in the same transaction.
- After a temporary failure the reminder is tried again, first after 5 and then after 15 minutes. There are three attempts in total (adjustable), and none in the last hour before the visit.
- After an unclear outcome, such as a timeout, nothing is repeated. Two reminders would be worse than none.

## States

**Messages.** A status only moves forward, so a late report cannot undo a better one. An unknown outcome stays unknown, because the provider gave no message ID that a report could refer to.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> queued: saved before it is sent
  [*] --> blocked: no consent
  queued --> simulated: simulator
  queued --> submitted: provider accepts
  queued --> failed: provider refuses
  queued --> unknown: no clear answer
  submitted --> sent: report from the network
  submitted --> delivered: delivery report
  submitted --> failed: delivery report
  sent --> delivered: delivery report
  sent --> failed: delivery report
```

**Consent.** The current state always follows from the history of consent events.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> not_recorded: registered
  not_recorded --> opted_in: agrees
  not_recorded --> declined: declines
  declined --> opted_in: agrees later
  opted_in --> opted_out: STOP, or tells staff
  opted_out --> opted_in: START and then YES, only from her phone
```

**Health content.** Any change of a text withdraws its approval. The diagram shows the usual way. A content reviewer may also approve a draft directly, and a published text can be taken offline without losing its approval.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> draft
  draft --> pending_review: submit
  pending_review --> changes_requested: reviewer
  changes_requested --> pending_review: submit again
  pending_review --> approved: content reviewer
  pending_review --> demo_approved: administrator, demonstration only
  approved --> published: publish
  demo_approved --> published: publish
  published --> draft: text changed
```

## Edge Functions

| Function | Called by | Who may call it | What it does |
| --- | --- | --- | --- |
| `at-incoming` | Africa's Talking | Whoever knows the secret token in the address | Receives an SMS and answers it |
| `at-delivery` | Africa's Talking | Same | Receives delivery reports |
| `sms-simulator` | Dashboard | Health workers for mothers of their facility, administrators; demonstration mode only | Plays the part of a phone |
| `send-message` | Dashboard | Health workers for mothers of their facility, administrators | Sends one approved text to one mother |
| `process-reminders` | Cron; dashboard for one reminder or a test run | Scheduler secret, or signed-in staff | Sends due reminders |
| `manage-users` | Dashboard | Administrators | Creates accounts, resets passwords, suspends |
| `system-status` | Dashboard | Administrators | Tells whether the SMS service is configured, without showing a secret |

They share the code in `supabase/functions/_shared/`:

| File | Job |
| --- | --- |
| `sms/commands.ts`, `engine.ts`, `texts.ts`, `templates.ts`, `encoding.ts` | The conversation: words, decisions, fixed texts, templates, length of an SMS |
| `inbound.ts`, `outbound.ts` | The one way in and the one way out |
| `reminders.ts` | Rules for sending, skipping and repeating reminders |
| `providers/` | The simulator and Africa's Talking, behind the same interface |
| `store.ts` | Everything the engine and the reminders read from and write to the database |
| `phone.ts`, `dates.ts` | Kenyan phone numbers, dates in English and Kiswahili, weeks of pregnancy. Also used by the dashboard, so both always agree. |

**Adding another SMS provider** takes one new file in `providers/` that implements `SmsProvider` (`name`, `live`, `send()`), an entry in `providers/index.ts`, a value in the database type `sms_provider`, and a webhook function that calls `receiveSms()`. The engine stays as it is.

## Dashboard

| Folder | Contents |
| --- | --- |
| `src/features/<area>/` | One folder for each part of the dashboard: pages, dialogs, and `api.ts` with its queries |
| `src/components/ui/` | The design system: buttons, fields, dialogs, tables, notices |
| `src/components/charts/` | The two chart types of the reports, drawn as SVG |
| `src/components/layout/` | Frame, navigation, page header, error boundary |
| `src/lib/` | Supabase client, error messages, wording of every status, dates, live updates, behaviour without a connection |

- **Data.** The database calls of an area are in its `api.ts`, with types generated from the live database. The exceptions are sign-in, the own account and the staff accounts, which make their few calls in the page itself. TanStack Query keeps the results and loads them again after a change.
- **Live updates.** Supabase Realtime tells the dashboard that mothers, appointments, messages or reminders have changed. The affected lists are then loaded again, with the normal access rules. After connecting, everything is loaded once more, so that nothing is missed in between. If the connection is lost, everything is refreshed every 30 seconds instead, and the status at the bottom of the menu says so.
- **Errors.** Every request has a time limit of 20 seconds (a run of the reminders: 60). Messages from database rules are shown as they are written, everything else is translated into plain words. Technical details go to the browser console only.
- **Unsteady connections.** Loading is tried up to three times within a few seconds. Saving is never repeated by itself, so nothing is entered twice. If a refresh fails, the page keeps its content and everything that somebody is typing, and a line at the top says that it may be out of date. When the network is back, the page refreshes itself. The files of the other pages are fetched two seconds after the first page, so these open without a network, too.
- **No statement without an answer.** "Nothing right now", "Nobody" or "No run yet" appear only when the database has said so, not while a request is running or after it has failed.
- **Time.** All dates and times are shown in Kenyan time, whatever the clock of the computer says.

## Why these technologies

| Choice | Reason | Considered instead |
| --- | --- | --- |
| Supabase | Database, sign-in, access rules, functions, scheduler and live updates in one service with a free plan. It is also named in the proposal. | A separate Node.js server: more to host, secure and pay for, with nothing gained |
| Rules in PostgreSQL | They hold for every way in, also for scripts and future clients | Checks in the dashboard only: easy to go around |
| React, TypeScript, Vite | Named in the SRS. Types from the database to the screen find mistakes early. | |
| Tailwind CSS with a small set of own components | One calm look, small files | A component library: more code, and a look seen everywhere |
| Africa's Talking | Works with Kenyan networks and has a free sandbox | |
| Fixed keywords | Predictable, testable, works on every phone, no invented medical advice | An AI chatbot: excluded by the SRS (FR-032) |
| Vercel | Free hosting for the static files of the dashboard | Any other static host works too |

## Running costs

The prototype fits into the free plans of Supabase and Vercel, and the Africa's Talking Sandbox is free. Two things to know: Supabase can pause a free project after about a week without use (open the project in the Supabase dashboard to wake it up before a presentation), and live SMS cost money for each part of a message, which is why every text is kept short.
