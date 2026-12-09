# Daydream Works

Internal task and file tool for Daydream Works Sdn. Bhd. Designers, project managers, and site supervisors see what they need to do, post an update in a few seconds, and keep production files under a clear release.

English interface. Dates are calendar dates in Asia/Kuala_Lumpur, shown as `08 Dec 2026`. There is no separate daily report: updating a task is the update.

## What works

These are real, persisted features. Nothing on the main path is a mock.

- Email and password sign-in. Passwords are hashed with bcrypt. The session is an httpOnly cookie. There is no public sign-up.
- A director creates an invite and copies the link. No email is sent.
- Projects, tasks, milestones, comments, blockers, and file revisions are stored in the database.
- Files are stored on local disk outside `public/` and are downloaded only through a signed-in, permission-checked route.
- Task status runs To do → Doing → Needs review → Done. Blocked is a separate flag.
- Overdue is calculated from the due date. It is not a status you set.
- A progress note or photo is written into the task history, the project activity list, and Overview.
- Review can approve work or send it back with a required comment. Approving a task does not release its files.
- File revisions are kept. Only a director, or the project manager of that project, can mark one revision Approved for Production. A new draft does not replace the current release. Releasing a newer revision marks the previous release Superseded.
- In-app notifications for assignment, overdue, review, changes requested, blockers, and approval. The same event is not notified twice. Overdue is checked when someone loads the app. No cron job.
- Search across the projects, tasks, and file names the person is allowed to see.
- Server-side checks so another project's tasks and files cannot be opened by changing the URL or calling the API.

Out of scope, and not built: accounting, payroll, procurement, expenses, client or supplier portals, attendance, chat, workload planning, Gantt charts, AI, WhatsApp, and Microsoft 365.

## Setup

Requirements: Node.js 22 and npm. No paid account and no external service.

```bash
npm install
cp .env.example .env
npm run db:push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`npm install` generates the Prisma client. `npm run db:push` creates the local SQLite file at `prisma/dev.db`.

## Environment variables

Copy `.env.example`. Do not commit `.env`. None of these are exposed to the browser.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | `file:./dev.db` for local SQLite. If unset, the app uses `file:./demo.db` (`prisma/demo.db`). A `postgres://` or `postgresql://` URL switches the app to Postgres. |
| `APP_URL` | yes | Public origin used when a director copies an invite link, with no trailing slash. Example: `http://localhost:3000`. |
| `STORAGE_DIR` | yes | Private file directory, outside `public/`. Relative paths are from the project root. Example: `./storage`. |
| `STORAGE_DRIVER` | yes | `local` is the only driver in v1. |

`SEED_DEMO=1` is set by `npm run db:seed`. It is not read by the app.

There is no secret in frontend code. The session token is random and only the hash is stored.

## Demo data

Demo records are fictional. Project names start with `[Demo]`, codes start with `DEMO-`, and the seed refuses to run unless you use the npm script.

```bash
npm run db:seed
```

Running it again deletes and recreates only the `[Demo]` projects. It does not delete projects you created yourself. It resets the demo passwords.

Every demo account uses the password `DaydreamDemo!1`.

| Person | Role | Email |
| --- | --- | --- |
| Amelia Tan | Director | amelia.admin@daydream.demo |
| Lina Rahman | Project manager | lina.pm@daydream.demo |
| Daniel Ong | Project manager | daniel.pm@daydream.demo |
| Aina Yusuf | Team member (designer) | aina.designer@daydream.demo |
| Marcus Lee | Team member (designer) | marcus.designer@daydream.demo |
| Hafiz Karim | Team member (site) | hafiz.site@daydream.demo |

Aina's My Work has an overdue task, one due today, upcoming work, and a blocker. Lina's Overview covers the boutique and the window. The counter production pack has three revisions: revision 2 is approved for production, revision 3 is a draft that does not replace it. Hafiz's plinth task has before and after placeholder photos.

## Roles

Checked on the server, including file downloads.

- **Director** sees every project, invites people, and can assign, review, and release files.
- **Project manager** manages the projects they are assigned to, including tasks, deadlines, files, milestones, and review. Overview shows only those projects.
- **Team member** sees only projects they belong to, updates their own tasks, uploads files and photos, comments, and flags blockers. They can see the files on those projects, including working files they need to do the job. They cannot release a file for production, and they cannot open another project by guessing an id.

## Tests

```bash
npx playwright install chromium
npm test
```

Playwright starts the app on port 3456 with a separate SQLite file (`prisma/test.db`) and a separate storage folder. Demo data is not loaded into that database. The suite covers the acceptance path: create and assign, My Work, a mobile photo update, project activity and Overview, blockers, review, overdue, revisions and production release, persistence after refresh and sign-in, and permission checks on URLs and API calls.

## Postgres later

The committed schema says `sqlite`. `scripts/prisma.mjs` rewrites the provider from `DATABASE_URL` before generate or push (`file:` stays SQLite, `postgres:` becomes Postgres). Models use plain strings, not database enums, so the same schema applies.

```bash
DATABASE_URL="postgresql://daydream:password@localhost:5432/daydream" npm run db:push
```

Point `DATABASE_URL` at the new database and run the same command. No application code change.

## Files later

`src/lib/files/store.ts` is the storage interface. v1 writes to `STORAGE_DIR`. An S3 or R2 driver can implement the same interface and be selected with `STORAGE_DRIVER` without changing the routes. Do not set another driver until that code exists; the app will refuse to start it.

## Deploy to Render (trial)

A free Render web service. Node.js 22 is required (`engines.node` is `22.x`). Render sets `PORT` and the process listens on `0.0.0.0` and that port.

The free instance disk does not keep files. The start command migrates and seeds on every boot, so `[Demo]` data comes back after a restart. Uploads and any records you add do not survive a new deploy or a spin-down.

Build command:

```bash
npm ci && npx prisma generate && npm run build
```

Start command:

```bash
npx prisma migrate deploy && npm run seed:clock-demo && next start -H 0.0.0.0 -p $PORT
```

`npm run start:render` is the same start command. `npm run seed:clock-demo` only adds missing `[Demo clock]` entries and fills site latitude, longitude, address, colour, or radius when those fields are empty. It does not delete or overwrite testers' records. Running it again adds nothing. `npm run db:seed` is the full fictional reset and is not part of the start command.

Set these in the Render dashboard. Do not commit them, and do not put a secret in the repository. There is no session secret to set: a sign-in creates a random token and the database stores only its hash.

| Variable | Suggested value |
| --- | --- |
| `DATABASE_URL` | `file:./demo.db` |
| `APP_URL` | `https://<your-service>.onrender.com` |
| `STORAGE_DIR` | `./storage` |
| `STORAGE_DRIVER` | `local` |
| `NODE_ENV` | `production` (Render sets this) |
| `PORT` | Set by Render. Do not hardcode it. |
| `NPM_CONFIG_PRODUCTION` | `false` |

`DATABASE_URL` is resolved relative to the `prisma/` folder, so `file:./demo.db` is the file `prisma/demo.db`. `file:./prisma/demo.db` does not open: Prisma looks for `prisma/prisma/demo.db`. If `DATABASE_URL` is unset, the app uses `file:./demo.db`.

`APP_URL` has no trailing slash. When it starts with `https://`, the session cookie is marked Secure. Use the service's `onrender.com` origin.

`NPM_CONFIG_PRODUCTION=false` makes `npm ci` install `prisma`, `tsx`, and `typescript`. The build and the seed need them. Render's `NODE_ENV=production` would otherwise skip those packages.

`SEED_DEMO` is set by `npm run db:seed`. Leave it unset in the dashboard. The demo password is the fictional one in the Demo data section above. It is not a production secret.

## Hosting it for the team

Do not put the SQLite file or the `storage/` folder on a laptop that only one person can reach. The cheapest reliable setup for this team is one small virtual machine, not a bundle of hosted databases and file buckets.

**Recommended: Hetzner Cloud CX22** (2 vCPU, 4 GB RAM, about €4–6 a month, roughly RM 20–35) plus a domain name (about RM 40–80 a year). Ubuntu, Node.js 22, and Caddy or nginx with a free Let's Encrypt certificate. Run `npm run build` and `next start` under systemd. Keep `STORAGE_DIR` on that machine's disk. SQLite on that same disk is enough for one studio. Postgres on the same machine is also free if you would rather have it; change `DATABASE_URL` and run `npm run db:push`.

What you need to provide:

- A Hetzner account and a payment card.
- A DNS name pointed at the server, if you want `https://studio.example.com` instead of an IP address.
- Production env: `DATABASE_URL`, `APP_URL` (the https origin), `STORAGE_DIR`, `STORAGE_DRIVER=local`, and `NODE_ENV=production`. When `APP_URL` starts with `https://`, the session cookie is marked Secure. Serve the site over HTTPS.
- A director account created with the seed only on a staging copy, or by inserting the first director locally and then inviting everyone else. Do not load `[Demo]` data into the live database.
- Backups: Hetzner's automated backups (about 20% extra) or a weekly copy of the database file and `STORAGE_DIR`.

No email provider, WhatsApp account, or paid auth service is required. Directors still copy invite links by hand.

A split such as Vercel plus hosted Postgres plus S3 costs more, needs the file-storage driver first, and is not the cheapest reliable option for v1.

## Decisions worth knowing

- Due dates are stored as `YYYY-MM-DD` text so they are not shifted by UTC.
- Updating a task records the note in history. That same event is what project activity and Overview show.
- Site rectification is a normal task with photos, not a separate defect module.
- Team members can read files on their own projects. Production approval is the restricted action.
- Archiving a project keeps the records and blocks new changes until it is restored.
