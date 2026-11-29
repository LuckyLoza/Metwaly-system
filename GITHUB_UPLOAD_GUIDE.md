# Almutawaly Electronics — GitHub Upload Guide

Use this guide while creating the repository for **Almutawaly Electronics** (`المتولي للإلكترونيات`).

## Important recommendation

The safest method is to upload the complete project folder with Git, rather than uploading hundreds of files manually through the GitHub website.

From the project folder, run:

```bash
git init
git branch -M main
git add .
git commit -m "Initial commit: Almutawaly Electronics"
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Replace `YOUR_USERNAME` and `YOUR_REPOSITORY` with your GitHub details.

Never upload `.env`, `node_modules`, `dist`, `.git`, or private log files.

## Repository root

These files and folders must be at the **top level** of the repository:

```text
almutawaly-electronics/
├── .dockerignore
├── .env.example
├── .gitignore
├── .manus-starter-init.json
├── .prettierignore
├── .prettierrc
├── CONTRIBUTING.md
├── Dockerfile
├── GITHUB_UPLOAD_GUIDE.md
├── README.md
├── TODO.md
├── app.config.ts
├── components.json
├── drizzle.config.ts
├── logo.svg
├── package.json
├── template.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── patches/
├── plan.md
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── shared/
├── client/
├── server/
├── drizzle/
├── docs/
└── .github/
```

## Upload order if using the GitHub website

If you are manually creating folders and uploading files in the GitHub browser, use this order:

### 1. Create the repository

Create the repository with:

- Repository name: `almutawaly-electronics`
- Visibility: **Private** is recommended
- Do not add a README, `.gitignore`, or license if you are uploading this existing project

### 2. Upload root configuration files

Upload these first to the repository root:

```text
.dockerignore
.env.example
.gitignore
.prettierignore
.prettierrc
.manus-starter-init.json
CONTRIBUTING.md
Dockerfile
GITHUB_UPLOAD_GUIDE.md
README.md
TODO.md
app.config.ts
components.json
drizzle.config.ts
logo.svg
package.json
plan.md
pnpm-lock.yaml
pnpm-workspace.yaml
template.json
tsconfig.json
vite.config.ts
vitest.config.ts
```

### 3. Create and upload the `client` folder

Create this structure:

```text
client/
├── index.html
├── public/
│   ├── .gitkeep
│   ├── __manus__/debug-collector.js
│   ├── manus-routes.json
│   ├── manifest.json
│   └── service-worker.js
└── src/
    ├── App.tsx
    ├── _core/hooks/useAuth.ts
    ├── components/          (upload the complete folder)
    ├── contexts/
    ├── hooks/
    ├── lib/
    ├── pages/
    ├── const.ts
    ├── index.css
    ├── main.tsx
    └── platform.d.ts
```

Upload every existing file and subfolder inside `client/src` and `client/public`; do not create replacement files if they already exist.

### 4. Create and upload the `server` folder

Upload the complete server folder:

```text
server/
├── db.ts
├── routers.ts
├── storage.ts
├── auth.logout.test.ts
├── platform.test.ts
└── _core/
    ├── context.ts
    ├── cookies.ts
    ├── env.ts
    ├── index.ts
    ├── oauth.ts
    ├── publicConfig.ts
    ├── sdk.ts
    ├── systemRouter.ts
    ├── trpc.ts
    ├── vite.ts
    ├── llm.ts
    ├── map.ts
    ├── notification.ts
    ├── storageProxy.ts
    ├── types/
    └── voiceTranscription.ts
```

The `_core` folder must remain inside `server`. Do not move its files to the root.

### 5. Create and upload the `drizzle` folder

Upload the complete database schema and migrations:

```text
drizzle/
├── schema.ts
├── relations.ts
├── 0000_initial_users.sql
├── 0001_uneven_luminals.sql
├── 0002_skinny_beast.sql
├── 0003_long_switch.sql
├── migrations/.gitkeep
└── meta/
    ├── _journal.json
    ├── 0000_snapshot.json
    ├── 0001_snapshot.json
    ├── 0002_snapshot.json
    └── 0003_snapshot.json
```

Do not rename or reorder migration files. The database applies them in sequence.

### 6. Create and upload the `shared` folder

```text
shared/
├── _core/errors.ts
├── const.ts
└── types.ts
```

### 7. Create and upload the `patches` folder

Upload the existing dependency patch files:

```text
patches/
└── wouter@3.7.1.patch
```

### 8. Create and upload the `docs` folder

```text
docs/
└── architecture.md
```

### 9. Create and upload the `.github` folder

Create these folders and upload the files:

```text
.github/
├── workflows/
│   └── ci.yml
└── ISSUE_TEMPLATE/
    └── bug_report.md
```

The CI workflow will run automatically on pushes and pull requests to `main`.

## Do not upload these files or folders

```text
.env
.env.local
node_modules/
dist/
.git/
.manus-logs/
.vscode/
.idea/
coverage/
.cache/
```

The `.gitignore` file already protects most of these files when using Git.

## After uploading

1. Open the repository on GitHub.
2. Confirm that `package.json`, `Dockerfile`, `client`, `server`, `drizzle`, and `.github` are visible at the root.
3. Open **Actions** and wait for the `CI` workflow to finish.
4. Confirm that TypeScript checking, tests, and the production build pass.
5. Add deployment secrets only in **Settings → Secrets and variables → Actions** or in your hosting provider.
6. Never paste `DATABASE_URL` or `MANUS_JWT_SECRET` into a public file or chat.

## GitHub Pages warning

Do not deploy this full project with GitHub Pages. GitHub Pages can serve only static frontend files. This application needs Express, OAuth, MySQL, and the synchronization API. Use GitHub for source control and CI, and deploy the full Docker application to a server host.

## Required production variables

Configure these in the production hosting provider:

```text
NODE_ENV=production
PORT=3000
DATABASE_URL=...
MANUS_PROJECT_ID=...
MANUS_JWT_SECRET=...
MANUS_OAUTH_API_URL=https://api.manus.ai
OWNER_OPEN_ID=...
```

Use `.env.example` as the variable-name reference. Never commit real values.
