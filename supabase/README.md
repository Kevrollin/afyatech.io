# Supabase

The complete backend of AfyaTech.

| Path | Contents |
| --- | --- |
| `migrations/` | The database: tables, access rules, business rules, functions, scheduled jobs. Applied in the order of their names. Never change a file that has been applied; add a new one. |
| `functions/` | Seven Edge Functions, one folder each |
| `functions/_shared/` | Code that they have in common, above all the SMS engine. The dashboard uses parts of it too, for example the rules for phone numbers. |
| `config.jsonc` | Settings of the hosted project: sign-in rules, protection of the functions, values for the Vault. It contains names of variables, never secrets. |

Commands, run in the project folder:

```bash
npm run db:push            # apply new migrations
npm run db:types           # update the TypeScript types after a migration
npm run functions:deploy   # publish the functions
npm run secrets:push       # copy the server-side values from .env
npx supabase config push   # apply config.jsonc
```

More in [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md), [docs/DATABASE.md](../docs/DATABASE.md) and [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).
