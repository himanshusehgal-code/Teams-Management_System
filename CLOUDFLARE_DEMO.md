# Cloudflare Demo Deployment

This branch contains a separate Cloudflare Workers + D1 demo deployment. It does not change the production `main` branch or connect to the production database.

## 1. Create the isolated D1 database

Create a Cloudflare D1 database named:

`teams-management-demo-db`

In the Cloudflare dashboard, open **Storage & Databases → D1 SQL Database**, select **Create**, and use the exact database name above. Copy the generated **Database ID**.

Replace `PASTE_YOUR_D1_DATABASE_ID_HERE` in `wrangler.jsonc` with that exact ID, then commit and push the change to `feature/cloudflare-d1-role-demo`. The ID is a resource identifier, not a password; do not substitute a production database ID.

The Worker binds this database as `env.DB`. On first request it creates its own `tms_workspace` table and seeds demo records. Do not import production data.

## 2. Create the Worker secret

After the Worker exists, open **Workers & Pages → teams-management-demo → Settings → Variables and Secrets**. Add a variable of type **Secret**:

- Name: `JWT_SECRET`
- Value: a unique random secret with at least 32 characters

Do not commit this secret to GitHub or put it in the frontend. The Worker refuses to issue login tokens when this secret is missing or shorter than 32 characters.

## 3. Connect GitHub using Workers Builds

Create a separate Worker project named exactly:

`teams-management-demo`

Then open **Workers & Pages → teams-management-demo → Settings → Builds → Connect** and connect:

- Git account: the GitHub account that owns the repository
- Repository: `himanshusehgal-code/Teams-Management_System`
- Production branch: `feature/cloudflare-d1-role-demo`
- Root directory: `/`
- Build command: leave blank (this demo has no frontend bundling/build step)
- Deploy command: `npx wrangler deploy`
- Preview command: `npx wrangler preview` (only used if Worker Previews are enabled)

The Worker name in Cloudflare must match the `name` in `wrangler.jsonc`. The selected production branch is the isolated demo branch, not `main`. Do not connect this demo project to an existing production Worker.

The Wrangler configuration already defines the static assets directory (`public/`), the Worker entry point (`worker.js`), and API routing for `/api/*`.

## 4. Configure the D1 binding and secret

The Wrangler file declares the D1 binding name `DB`. Confirm that the D1 database ID has been replaced before the first deploy. Confirm that `JWT_SECRET` is saved as a **Secret** on the Worker. If you enable Worker Previews, configure the preview's D1 binding and secret separately; preview settings are not automatically the production Worker settings.

## 5. Demo login accounts

The first request to `/api/status` initializes the demo workspace and seeds these accounts:

| Role | Username | Password |
|---|---|---|
| User | `user` | `User@1234` |
| Manager | `manager` | `Manager@1234` |
| MDO | `mdo` | `Mdo@1234` |
| Management | `management` | `Management@1234` |

These are public demo credentials only. Never reuse them in production.

## 6. Role permissions in this demo

- **User**: sees assigned, validation-related, or created tasks; can progress their own assigned work and comment on visible tasks. The Delegate screen is not available.
- **Manager**: sees their own and direct-report work; may create tasks for direct reports when Manager Access is enabled. The Manager is locked as Validator on tasks they delegate.
- **MDO**: sees the MDO work queue and own assigned/validation tasks; can progress work assigned to them and validate tasks when they are the Validator. The Delegate screen is not available.
- **Management**: full workspace visibility; can assign tasks across teams, manage the team roster, holidays, manager delegation access, and recurring-task masters.

**Role mapping note:** The uploaded Ver34 Apps Script portal uses `Admin`, `Manager`, and `User`; it uses `MDO` as a Team name (and includes MDO team members among validators), not as a separate role. This demo makes MDO a separate login role as requested, and uses Management as the full-access/Admin-equivalent role.

## 7. API, storage, and first-deployment checks

- `GET /api/status`: initializes and reports the isolated D1 demo workspace.
- `POST /api/login`: username, email, mobile, or name + password.
- `GET /api/state`: returns role-scoped data.
- `PUT /api/state`: validates role scope and allowed task lifecycle changes.
- Setup and storage reconfiguration endpoints are blocked in demo mode.
- D1 stores the demo workspace only; it has no production connection string or Google Sheets credentials.
- The frontend is served from `public/`; API calls matching `/api/*` are handled by `worker.js`.

After the first successful deployment, open the Worker URL and verify each role in a separate browser/incognito session. Confirm the role-specific task visibility, delegation restrictions, MDO queue, Management access, and persistence after refresh.

Automated tests and a real Cloudflare deployment have not yet been run. This branch is demo-only and should not be treated as production-ready.
