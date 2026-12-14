# Cloudflare Demo Deployment

This branch contains a separate Cloudflare Workers + D1 demo deployment. It does not change the production `main` branch or production database.

## 1. Required D1 database

Create a Cloudflare D1 database named:

`teams-management-demo-db`

In Cloudflare Dashboard, open **Storage & Databases → D1 SQL Database → teams-management-demo-db** and copy its Database ID. Replace `PASTE_YOUR_D1_DATABASE_ID_HERE` in `wrangler.jsonc` with that exact ID before deploying.

The Worker binds this database as `env.DB`. The Worker creates its own `tms_workspace` table and seeds demo records on first request. Do not connect or import the production database.

## 2. Worker secret

In **Workers & Pages → teams-management-demo → Settings → Variables and Secrets**, add a secret:

- Name: `JWT_SECRET`
- Value: a unique random string of at least 32 characters

Do not commit this secret to GitHub or put it in the frontend.

## 3. Cloudflare Workers Builds

Connect the repository `himanshusehgal-code/Teams-Management_System` to a new Worker project. Use:

- Worker project name: `teams-management-demo`
- Production branch: `feature/cloudflare-d1-role-demo`
- Root directory: `/`
- Build command: `npm ci`
- Deploy command: `npx wrangler deploy`
- Preview command: `npx wrangler preview`

The Wrangler configuration names a new Worker, `teams-management-demo`, to keep this demo separate from the earlier static test Worker named `teams-management-system`.

Do not change or deploy the `main` branch for this demo. The first deployment must wait until the D1 database ID has replaced the placeholder.

## 4. Demo login accounts

The first request to `/api/status` initializes the demo workspace and seeds these accounts:

| Role | Username | Password |
|---|---|---|
| User | `user` | `User@1234` |
| Manager | `manager` | `Manager@1234` |
| MDO | `mdo` | `Mdo@1234` |
| Management | `management` | `Management@1234` |

These are public demo credentials only. Never reuse them in production.

## 5. Role permissions in this demo

- **User**: sees assigned, validation-related, or created tasks; can plan/start/submit their own assigned work and comment on visible tasks. The Delegate screen is not available.
- **Manager**: sees the manager's team and direct-report work; may create tasks for their own team/direct reports when Manager Access is enabled. As in Ver34, the Manager is locked as the Validator on tasks they delegate.
- **MDO**: sees the MDO work queue and own assigned/validation tasks; can progress work assigned to them and validate tasks when they are the Validator. The Delegate screen is not available.
- **Management**: full workspace visibility; can assign tasks across teams, manage the team roster, holidays, manager delegation access, and recurring-task masters.

**Role mapping note:** The uploaded Ver34 Apps Script portal uses `Admin`, `Manager`, and `User`; it uses `MDO` as a Team name (and includes MDO team members among validators), not as a separate role. This demo makes MDO a separate login role as requested, and uses Management as the full-access/Admin-equivalent role.

## 6. API and storage behavior

- `GET /api/status`: initializes and reports the isolated D1 demo workspace.
- `POST /api/login`: username, email, mobile, or name + password.
- `GET /api/state`: returns role-scoped data.
- `PUT /api/state`: validates role scope and allowed task lifecycle changes.
- Setup and storage reconfiguration endpoints are blocked in demo mode.
- D1 stores the demo workspace only; it has no production connection string or Google Sheets credentials.

The frontend is served from `public/`; API calls matching `/api/*` are handled by `worker.js`.

## 7. First deployment checks

After deployment, open the Worker URL and verify:

1. Login page lists four demo accounts.
2. Sign in with each demo account in a separate browser/incognito session.
3. User sees own tasks.
4. Manager sees Operations team and can delegate within scope.
5. MDO sees MDO queue.
6. Management sees all seeded tasks and the team/recurring/settings screens.
7. Create a demo task and refresh; confirm it remains saved in D1.

Automated validation should be run before treating the deployment as production-grade. This branch is demo-only.
