# Architecture Notes

## Runtime boundaries

The browser owns presentation, IndexedDB caching, the service worker, and the offline outbox. The Express server owns authentication, authorization, business validation, stock updates, invoice creation, and synchronization. MySQL is the central durable store shared by all authenticated devices.

## Offline lifecycle

1. The device loads the PWA over HTTPS while online.
2. The service worker caches the application shell.
3. The client saves the latest successful store response in IndexedDB.
4. A failed network mutation is serialized into the IndexedDB `outbox` store.
5. The UI applies a local optimistic record and shows the pending count.
6. On the next online event, queued operations are sent to `store.sync`.
7. The server skips operation IDs that were already applied and executes new operations.
8. The client removes successful outbox entries and refetches the central snapshot.

## Data authority

The central database is authoritative. IndexedDB is a temporary working copy and queue, not a replacement for backups. Sales, expenses, and stock movements are append-oriented records. If two disconnected devices create incompatible stock movements, the operations are retained and the resulting inventory should be reviewed after reconnection.

## Deployment boundary

GitHub is the source repository and CI provider. A full-stack host runs the Docker image with `DATABASE_URL` and authentication secrets. GitHub Pages can host only a separately designed static frontend; it cannot run the Express API, OAuth callback, database, or synchronization endpoint used by this application.
