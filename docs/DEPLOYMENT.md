# Deployment

AfyaTech consists of two parts. The backend runs completely in Supabase: database, sign-in, functions, scheduler. The dashboard is a set of static files on Vercel. There is no other server.

This guide sets up a new installation from nothing. It takes about half an hour. For an installation that already exists, go to [Updating](#updating).

**You need**

- Node.js 22.18 or newer (`node --version`)
- A Supabase account and a new, empty project with PostgreSQL 17
- A Vercel account, for the online dashboard
- Optional: an Africa's Talking account, for real SMS. See [AFRICAS_TALKING_SETUP.md](AFRICAS_TALKING_SETUP.md). Without it, everything works with the simulator.

All commands are run in the project folder.

## 1. Packages

```bash
npm install
```

## 2. Settings file

Copy `.env.example` to `.env` and fill in these values. The comments in the file say where to find each one.

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Address of the project |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Key that starts with `sb_publishable_` |
| `VITE_SUPABASE_REGION` | Region of the project, for example `eu-west-1`. Optional, but it makes SMS answers several times faster. |
| `SUPABASE_SECRET_KEY` | Key that starts with `sb_secret_`. Never give it a `VITE_` name. |
| `AT_WEBHOOK_TOKEN`, `CRON_SECRET` | Two different random values of at least 32 characters. The file contains the command that creates one. |
| `DEMO_PASSWORD` | Password for the demonstration accounts |

`.env` stays on your computer. It is never committed or uploaded.

## 3. Connect to Supabase

```bash
npx supabase login
npx supabase link --project-ref <project reference>
```

The project reference is the first part of the project address.

## 4. Database

```bash
npm run db:push
```

This creates all tables, rules and scheduled jobs. It also copies the project address and `CRON_SECRET` into Supabase Vault, where the scheduler reads them.

## 5. Sign-in settings

```bash
npx supabase config push
```

This switches off public sign-up, sets the password rules, and registers the address of the dashboard for password recovery. The command shows every change before it makes it.

## 6. Secrets

```bash
npm run secrets:push
```

This copies the server-side values from `.env` to the Edge Functions: the callback token, the secret of the scheduler and, if filled in, the Africa's Talking values. Empty values are left alone.

If the settings page says "Automatic reminders cannot be sent", check that `CRON_SECRET` is filled in, then run both `npm run secrets:push` and `npm run db:push`. The functions and the scheduler need the same value.

## 7. Functions

```bash
npm run functions:deploy
```

## 8. First administrator

```bash
npm run admin:create -- --email=you@example.org --name="Your Name"
```

The command shows a temporary password once. You choose your own at the first sign-in. More about this in [SECURITY.md](SECURITY.md#the-first-administrator).

For a demonstration, also create the fictional records and accounts:

```bash
npm run demo:seed
```

## 9. Try it on your computer

```bash
npm run dev
```

Open http://localhost:5173 and sign in. Under Settings > SMS service, the panel "System health" should show the database and the scheduler as working.

## 10. Dashboard on Vercel

```bash
npx vercel login
npx vercel link
npx vercel env add VITE_SUPABASE_URL production
npx vercel env add VITE_SUPABASE_PUBLISHABLE_KEY production
npx vercel env add VITE_SUPABASE_REGION production
npx vercel --prod
```

Vercel needs exactly these three values. **Never add the secret key, the Africa's Talking key or one of the two random values to Vercel.** Build command, output folder, security headers and page addresses are already set in `vercel.json`.

You can also connect a Git repository in the Vercel dashboard. If the repository contains several projects, set "Root Directory" to the folder of AfyaTech.

Afterwards, tell Supabase the new address. Otherwise the links for password recovery lead to your own computer:

1. Set `APP_BASE_URL` in `.env` to the Vercel address, for example `https://afyatech.vercel.app`.
2. Run `npx supabase config push` again.

## 11. Check the result

- [ ] The Vercel address shows the sign-in page, and you can sign in.
- [ ] Reloading `/mothers` shows the same page again, not an error.
- [ ] The bottom of the menu says "Live".
- [ ] Settings > SMS service: everything under "System health" is in order. The scheduler shows its first run after five minutes.
- [ ] In the simulator, MENU gets an answer.
- [ ] `npm run test:live` passes. It tests the hosted backend with its own fictional records and removes them again.

## Updating

| What has changed | Command |
| --- | --- |
| A new file in `supabase/migrations/` | `npm run db:push`, then `npm run db:types` |
| Something in `supabase/functions/` | `npm run functions:deploy` |
| A secret in `.env` | `npm run secrets:push`; for `CRON_SECRET` also `npm run db:push` |
| `supabase/config.jsonc` or `APP_BASE_URL` | `npx supabase config push` |
| Something in `src/` | `npx vercel --prod`, or push to the connected Git repository |

When several things have changed, keep this order: database, functions, dashboard.

## If something does not work

| What you see | Likely reason and solution |
| --- | --- |
| The page stays empty, and the browser console says that `VITE_SUPABASE_URL` is not set | The values were missing when the dashboard was built. Add them, then build or deploy again. |
| "Automatic reminders cannot be sent" | See step 6. |
| Every request fails after some quiet days | Supabase pauses free projects that are not used. Open the project in the Supabase dashboard and restore it. |
| No e-mail arrives for password recovery | The built-in e-mail service of Supabase is for tests: it writes only to members of your Supabase organisation, and only a few times an hour. Let an administrator reset the password under Settings > Staff accounts, or set up your own SMTP server in Supabase. |
| The recovery link opens the wrong address | Repeat the last part of step 10. |
| `functions deploy` asks for Docker | Use `npm run functions:deploy`. It builds in the cloud. |
| Africa's Talking gets the answer 401 | The token in the callback address is wrong. Copy the address again from `npm run sms:callbacks`. |
