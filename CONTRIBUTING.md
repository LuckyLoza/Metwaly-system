# Contributing

## Local setup

1. Install Node.js 22+ and pnpm 10.18+.
2. Copy `.env.example` to `.env` and provide a development database and authentication values.
3. Run `pnpm install`.
4. Apply migrations with `pnpm db:migrate`.
5. Start the app with `pnpm dev`.

## Before opening a pull request

Run:

```bash
pnpm check
pnpm test
pnpm build
```

Keep UI copy in Arabic RTL unless the change is developer-facing documentation. Do not commit secrets, generated build output, local database files, or `.manus-logs` content. Database schema changes must include a checked-in Drizzle migration.
