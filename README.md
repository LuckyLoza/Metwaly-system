# Almutawaly Electronics

Arabic RTL inventory, sales, expenses, services, customer management, and offline synchronization for **Almutawaly Electronics** (`المتولي للإلكترونيات`).

The application is designed for a small electronics shop that sells and installs satellite dishes, cameras, and sound systems. It includes a responsive dashboard for desktop and mobile, a MySQL-compatible database, authenticated tRPC procedures, a PWA shell, local offline storage, and queued synchronization when connectivity returns.

## Full Live Application

Open the deployed application here:

**[Open the Full Almutawaly Electronics Application](https://almutawaly-pxu7mega.manus.space)**

This link is the live full-stack application. GitHub Pages is not used for the live application because this project requires an Express backend, authentication, MySQL, and the synchronization API.

## What is included

- Arabic RTL dashboard with the Almutawaly Electronics olive/sand visual identity.
- Product catalog and stock thresholds for dishes, cameras, and sound systems.
- Sales invoices with customer, payment method, product selection, and editable invoice item names.
- Inventory in/out movements with editable item names and balance tracking.
- Expenses, external services, customers, suppliers, and customer/service relationships.
- OAuth-based sessions with protected store procedures.
- PWA manifest and service worker for installable app-shell caching.
- IndexedDB local snapshot and an outbox for operations created while offline.
- Automatic synchronization through `store.sync` when the device reconnects.
- Drizzle ORM migrations and a Docker production image.

## Architecture

```text
React + Vite + Tailwind + tRPC client
                │
                ├── IndexedDB + Service Worker (device/offline layer)
                │
                └── Express + tRPC API
                         │
                         └── MySQL-compatible database via Drizzle ORM
```

GitHub stores the source code and CI configuration. GitHub Pages is **not** the correct host for this repository because the backend, authentication, database, and sync API require a server runtime. Deploy the full application to a container-capable host such as Manus, Render, Railway, Fly.io, or another Node/Docker platform.

## Requirements

- Node.js 22+
- pnpm 10.18+
- A MySQL-compatible database for production data
- OAuth/runtime values for the selected deployment platform

## Local development

```bash
corepack enable
corepack prepare pnpm@10.18.0 --activate
pnpm install
cp .env.example .env
pnpm db:migrate
pnpm dev
```

The development server listens on `http://localhost:3000` by default. Do not commit `.env` files or production credentials.

## Environment variables

See [`.env.example`](.env.example). At minimum, production needs:

- `DATABASE_URL` for the MySQL-compatible database.
- `MANUS_PROJECT_ID`, `MANUS_JWT_SECRET`, and `MANUS_OAUTH_API_URL` when using the built-in Manus OAuth integration.
- `OWNER_OPEN_ID` only when the deployment needs a designated owner/admin account.

The server reads secrets at runtime. Never expose `DATABASE_URL`, `MANUS_JWT_SECRET`, or `MANUS_API_KEY` to the browser.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the Express + Vite development server. |
| `pnpm check` | Run TypeScript checks without emitting files. |
| `pnpm test` | Run Vitest tests. |
| `pnpm build` | Build the frontend and bundled production server. |
| `pnpm start` | Serve the production build. |
| `pnpm db:generate` | Generate a Drizzle migration from schema changes. |
| `pnpm db:migrate` | Apply checked-in migrations. |
| `pnpm db:push` | Generate and apply a migration during development. |

## Production with Docker

```bash
docker build -t almutawaly-electronics .
docker run --env-file .env -p 3000:3000 almutawaly-electronics
```

The container listens on port `3000` and exposes `GET /api/health` for readiness checks. Run database migrations from a controlled release step before starting a new production version.

## Offline and multi-device behavior

The PWA must be opened once while online on each device so the service worker and initial data snapshot can be installed. New operations created while offline are stored in IndexedDB and placed in a local outbox. When connectivity returns, the client sends the queued operations to the authenticated `store.sync` procedure and refreshes the central data snapshot.

Offline mode is not a replacement for backups. Keep the central database backed up, and reconnect every device regularly. Inventory operations created independently on multiple disconnected devices should be reviewed after synchronization.

## GitHub workflow

The repository includes a GitHub Actions workflow at [`.github/workflows/ci.yml`](.github/workflows/ci.yml). Every push and pull request runs dependency installation, TypeScript checks, tests, and the production build.

Recommended branch flow:

```text
main                 protected production branch
feature/<short-name> feature work
fix/<short-name>     bug fixes
```

## Project layout

```text
client/              React UI, PWA manifest, service worker, IndexedDB helpers
drizzle/             Database schema and checked-in migrations
server/              Express server, tRPC routers, auth, database access
shared/              Shared constants and types
.github/workflows/   GitHub Actions CI
Dockerfile           Production container definition
docs/                Architecture and deployment notes
```

## Security notes

- Keep `.env`, database URLs, OAuth secrets, JWT secrets, and API keys out of Git.
- Use a private GitHub repository unless the source is intentionally public.
- Restrict database access to the application host where possible.
- Do not treat a client-side offline copy as an authoritative financial record until it has synchronized.

## License

No open-source license has been selected yet. Add a `LICENSE` file before publishing this repository publicly.
