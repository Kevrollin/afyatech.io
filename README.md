# AfyaTech

SMS-based maternal health information and appointment reminders, with a dashboard for health workers.

An expectant mother with any mobile phone texts `MENU` and gets her next clinic visit, approved pregnancy information, warning signs and the contact of her facility, in English or Kiswahili. Health workers register mothers and book appointments in the browser. The system reminds the mothers before each visit, but only those who have agreed.

> **Academic prototype.** It works with fictional data only. The health messages have not been reviewed by a clinician, and the system must not be used for real patient care.

![Overview of the dashboard with figures, upcoming appointments and the latest messages](docs/images/overview.png)

| A mother's record | The SMS simulator | On a phone |
| --- | --- | --- |
| ![Record of a mother with consent, pregnancy and appointments](docs/images/mother.png) | ![Conversation in the simulator, every message marked as simulated](docs/images/simulator.png) | ![Overview on a phone](docs/images/phone.png) |

## What it does

- **SMS service** in English and Kiswahili: menu, next appointment, pregnancy education, warning signs, facility details, help. No smartphone, app or internet needed.
- **Consent first:** nothing is sent without agreement. `STOP` works at any time, and only the mother herself can undo it, with `START` and then `YES`.
- **Automatic reminders** 24 hours before a visit, between 8 in the morning and 8 in the evening. Each one goes out once.
- **Dashboard:** mothers, pregnancies, appointments, messages, reminders, health content with review, facilities, reports, staff accounts, activity log.
- **Three roles:** health worker (own facility only), administrator, content reviewer.
- **Built-in SMS simulator** that uses the same engine as real SMS, for demonstrations without costs.
- **Africa's Talking** as the provider for real SMS.

What it does not do, on purpose: no diagnosis, no treatment advice, no AI-written answers, no emergency service.

## How it is built

```
React dashboard (Vercel)  →  Supabase  →  Africa's Talking
```

Supabase is the complete backend: PostgreSQL with Row Level Security, Auth, Edge Functions, Realtime, Cron and Vault. There is no other server. The dashboard uses React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form and Zod.

## Start on your computer

You need Node.js 22.18 or newer, and the `.env` file of the project (or your own, see below).

```bash
npm install
npm run demo:reset     # fresh fictional records, dated from today
npm run dev            # http://localhost:5173
```

Sign in as `nurse.kisima@afyatech.example` with the value of `DEMO_PASSWORD` from `.env`. The other accounts and a script for a presentation are in the [demonstration guide](docs/DEMO_GUIDE.md). It also explains how to [open the dashboard on a phone](docs/DEMO_GUIDE.md#on-a-phone).

To set up a new Supabase project, follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dashboard on your computer |
| `npm run build` | Checks the types and builds the dashboard into `dist/` |
| `npm run preview` | Shows the finished build on http://localhost:4173 |
| `npm run lint`, `npm run typecheck`, `npm run typecheck:functions` | Code checks |
| `npm test` | More than 300 tests of the rules, the database and the interface. Needs no internet. |
| `npm run test:live` | Tests the hosted backend |
| `npm run test:e2e` | Builds the dashboard and tests complete workflows in the browser |
| `npm run measure` | Measures response times against the targets |
| `npm run db:push` | Applies new database migrations |
| `npm run db:types` | Updates the TypeScript types from the database |
| `npm run functions:deploy` | Publishes the Edge Functions |
| `npm run secrets:push` | Copies the server-side values from `.env` to Supabase |
| `npm run sms:callbacks` | Prints the callback addresses for Africa's Talking (they contain a secret) |
| `npm run admin:create -- --email=… --name="…"` | Creates the first administrator |
| `npm run demo:seed`, `npm run demo:reset` | Creates or renews the fictional records |

## Folders

```
src/                   Dashboard
  features/            One folder for each area, with its pages and queries
  components/          Design system, layout, charts
  lib/                 Supabase client, wording, dates, live updates
supabase/
  migrations/          The whole database
  functions/           Seven Edge Functions
    _shared/           SMS engine, reminders, providers
scripts/               Set-up, demonstration records, measurements
tests/                 unit, db, ui, live, e2e
docs/                  Documentation
```

## Documentation

| Document | For |
| --- | --- |
| [Demonstration guide](docs/DEMO_GUIDE.md) | Presenting the system, with likely questions |
| [Requirements](docs/REQUIREMENTS.md) | Every requirement of the SRS, where it is built and how it was tested |
| [Architecture](docs/ARCHITECTURE.md) | How the parts work together, and why |
| [Database](docs/DATABASE.md) | Diagram, rules, access rights, how long data is kept |
| [Security and privacy](docs/SECURITY.md) | Protection, secrets, limits, what is needed before real use |
| [Testing](docs/TESTING.md) | Test plan, results, acceptance tests, what is still open |
| [Deployment](docs/DEPLOYMENT.md) | Supabase, secrets, first administrator, Vercel |
| [Africa's Talking](docs/AFRICAS_TALKING_SETUP.md) | Connecting and testing the SMS sandbox |
| [Plan](docs/PLAN.md) | How the project documents were read, decisions, checklist |

## State of the project

Everything in the SRS is built. The dashboard is online at https://afyatech-io.vercel.app, and the connection to Africa's Talking has been tested with its sandbox. Open are the clinical review of the health messages and a usability test with people. Details are in the [test report](docs/TESTING.md#still-open).

Developed by Kelvin Mukaria as an academic project.
