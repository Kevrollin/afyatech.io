# Security and privacy

AfyaTech is an academic prototype for fictional data. This document says what protects the data, how that was tested, and what is still missing before real people could use it. Basic security controls do not make a system legally compliant, and this project does not claim compliance with the Kenyan Data Protection Act or any other law.

## The most important measures

| Risk | What prevents it | Tested by |
| --- | --- | --- |
| Someone reads records without signing in | No database rule exists for visitors, and every function checks who is calling | live/access "without signing in", db/access "closed by default" |
| A health worker sees mothers of another facility | Row Level Security on every table compares the facility of the record with that of the signed-in person | db/access "facility isolation", live/access "between facilities", e2e/access |
| A user makes themselves an administrator | The role is stored in `profiles`, which only administrators may change, and nobody may change their own role | db/access, live/access |
| A key leaks through the browser | Only the publishable key is part of the dashboard. A test searches the finished files for every secret. | e2e/administration "the published files contain no secret" |
| Someone pretends to be the SMS provider | The callback addresses contain a random token of 64 characters. It is compared in constant time. | live/sms "Africa's Talking callbacks" |
| The same event arrives twice | Every event is registered once under a unique key | live/sms "arriving five times at once, counts once" |
| A mother gets messages she does not want | Consent is read again immediately before each message, and staff cannot undo an opt-out | db/consent, unit/reminders, e2e/demonstration 4 |
| An unknown number asks for personal details | It gets the same neutral answer whatever it writes | unit/engine, live/sms |
| Somebody else holds the mother's phone | SMS contain no name, no diagnosis and no notes. Reminders say "clinic visit" and do not mention a pregnancy. | unit/engine |
| Someone finds out who has an account | A wrong password and an unknown address get the same answer | live/access, ui/session |
| A signed-in computer is left alone | Automatic sign-out after 30 minutes without input, in all tabs | ui/session |
| Foreign code runs in the dashboard | Strict Content Security Policy, no inline scripts, no external sources | All e2e tests run with these headers, and fail on any error in the browser console |
| Actions cannot be traced | Changes are written to an activity log that no user can edit | db/access "records who changed what" |

## Sign-in and accounts

- Nobody can create their own account. Administrators add staff under Settings > Staff accounts.
- A new account gets a random temporary password. It is shown once, and must be changed at the first sign-in.
- Passwords need at least 10 characters with upper case, lower case and digits. Supabase Auth stores them as hashes and limits the number of attempts.
- Suspending an account ends its access at once: the database refuses the next request, even if the browser still holds a valid session.
- Passwords can be reset by e-mail or by an administrator.

### The first administrator

A new installation has no users, and the dashboard offers no way to create the first one. The owner of the Supabase project does it on their own computer:

```bash
npm run admin:create -- --email=you@example.org --name="Your Name"
```

The command needs the secret key from `.env`, so only the owner can run it. It prints a temporary password once. It refuses to run when an administrator already exists. Add `--force` only if nobody can sign in any more.

## Secrets

| Secret | Kept in | Used for |
| --- | --- | --- |
| Supabase secret key | `.env` on the owner's computer; provided to Edge Functions by Supabase | Server rights of the functions, first administrator, tests |
| `AT_API_KEY` | `.env`, Edge Function secrets | Sending SMS |
| `AT_WEBHOOK_TOKEN` | `.env`, Edge Function secrets, the callback addresses in the Africa's Talking account | Recognising the provider |
| `CRON_SECRET` | `.env`, Edge Function secrets, Supabase Vault | Lets the scheduler start the reminders, and nothing else |
| `SUPABASE_DB_PASSWORD` (optional) | `.env` | Database connection of the Supabase command line, only when it asks for it |
| `DEMO_PASSWORD` | `.env` | Accounts of the demonstration |

The rules:

- `.env` is listed in `.gitignore` and `.vercelignore`, so it goes neither into Git nor to Vercel. `.env.example` contains no values.
- Only names that start with `VITE_` reach the browser. A secret must never get this prefix.
- The settings page shows whether a secret is set, never its value.
- The functions write no secrets, phone numbers or message texts into their logs.

**Changing a secret:** put the new value into `.env`, then run `npm run secrets:push`. After changing `CRON_SECRET`, also run `npm run db:push`, which updates the copy in the Vault. After changing `AT_WEBHOOK_TOKEN`, enter the new callback addresses in the Africa's Talking account (`npm run sms:callbacks` prints them).

## Protecting the callbacks

The documentation of Africa's Talking describes no signature for its callbacks, so there is nothing to verify cryptographically. AfyaTech therefore puts a long random token into the callback address. This is a shared secret, with the usual limits: it can appear in the request logs of Africa's Talking and Supabase, and whoever knows it can imitate an incoming SMS. Three things limit the damage: a reply only ever goes to the phone number that is stated as the sender, repeated events are ignored, and one number gets no more replies after 30 messages in ten minutes.

An SMS itself is weak proof of identity, too. Whoever holds the phone of a mother can ask for her next appointment. This is why the replies contain so little.

## Privacy

- **Little data.** Name, phone number, language, facility, consent. Pregnancy dates are optional. There is no field for an ID number, a diagnosis or a test result. The field for appointment notes says that they are never included in an SMS.
- **Limited time.** Message texts are erased after 90 days by default. [DATABASE.md](DATABASE.md#how-long-data-is-kept) lists all periods.
- **Consent.** Every decision is kept with date, way and person. STOP works at once, in every situation and in both languages.
- **Fictional data only.** The demonstration uses invented names and numbers from the block 0700 000 1xx. Demonstration mode is shown on every page.

## What Supabase's own check says

The advisor of Supabase was run on 31 December 2026. It found no critical problem. The remaining points and why they stay:

| Finding | Assessment |
| --- | --- |
| `rls_auto_enable()` can be called by everyone | Belongs to Supabase itself: it switches on Row Level Security for new tables. As a trigger function it cannot be run by calling it. |
| `scheduler_status()` runs with higher rights | Intended. It checks that an administrator is asking, and returns only the state of the job. |
| `sms_sessions` has no access rule | Intended. Only the server uses this table, so nobody else gets in. |
| Protection against leaked passwords is off | Needs a paid plan of Supabase. Switch it on before real use. |
| Some indexes are missing or unused | No influence on security, and none on speed at this size |

## Known limits

- **No second factor at sign-in.** Supabase supports it, the dashboard has no page for it yet.
- **Change notices.** The dashboard learns through Supabase Realtime that something has changed. Someone with the publishable key could subscribe as well and would see *when* a record changes, but not which one and nothing of its contents.
- **Rate limits** exist for sign-ins (by Supabase) and for replies to one number. There is no general limit for signed-in staff.
- **The provider sees the messages.** SMS are not encrypted end to end. This is a property of SMS.
- **No professional penetration test** has been done.

## Before any use with real people

1. Clinical review and approval of every health message, by a named qualified person, for both languages.
2. A data protection impact assessment, registration with the Office of the Data Protection Commissioner where required, and agreements with Supabase, Vercel and Africa's Talking, including the question of where data may be stored. The database of this project is in Ireland.
3. An approved retention schedule, and a process for requests to see, correct and delete data.
4. Approval by the facility and, for a study, by an ethics committee.
5. A second factor for all staff, protection against leaked passwords, backups with a tested recovery, monitoring with a person on call, and an independent security test.
6. A usability test with health workers and mothers.
7. Live SMS service: own sender ID, a budget, and a test of delivery on each Kenyan network.
