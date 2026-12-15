# HoseXperts Task Delegation — Ver34 Cloudflare Demo

This repository contains the Ver34 Task Delegation Portal frontend, adapted from the supplied `Ver34_Task Delegation Portal (8).json` source, with a Cloudflare Workers API and a dedicated Cloudflare D1 demo workspace.

## What is included

- Original Ver34 desktop and mobile layouts, CSS, task delegation form, My Tasks screen, task discussion interface, recurring-task manager, and admin access settings.
- A compatibility bridge for the original `API.run(...)` and `google.script.run` calls. Calls are sent to the Cloudflare Worker and persisted in D1.
- Four seeded demo logins: User, Manager, MDO, and Management.
- Server-side role checks, including Manager delegation scope and MDO queue visibility.
- No Google Apps Script, Google Sheets, Google Drive, Render server, or production database connection is used by the deployed application.

## Local build

Requires Node.js 20 or newer.

```bash
npm run build
```

This compiles the Ver34 modules in `src/ver34/` into the static assets under `public/`.

## Cloudflare configuration

- Worker name: `teams-management-system`
- D1 database: `teams-management-demo-db`
- D1 ID: `5a094e52-34ae-46f9-926e-d07713d7360b`
- D1 binding: `DB`
- Worker secret: `JWT_SECRET` (unique random value of at least 32 characters)

The Worker creates its own `ver34_demo_workspace` table on first request. It does not use or delete the previous demo Worker's `tms_workspace` table. The D1 database should contain demo data only.

## Demo accounts

| Role | Username | Password |
|---|---|---|
| User | `user` | `User@1234` |
| Manager | `manager` | `Manager@1234` |
| MDO | `mdo` | `Mdo@1234` |
| Management | `management` | `Management@1234` |

These are public demo credentials. Never use them in production.

## Deployment

Connect the existing Cloudflare Worker `teams-management-system` to this repository and select branch `feature/cloudflare-d1-role-demo`. Run `npm ci`, then `npm run build`, then `npx wrangler deploy`. Set `JWT_SECRET` as a Worker Secret in Cloudflare; do not commit it.

The resulting URL remains `https://teams-management-system.himanshusehgal320.workers.dev/` when deployed to the existing account/Worker name.

## Important migration boundaries

The original desktop/mobile UI and browser-side screens are retained. The backend is a new Cloudflare/D1 adapter, not the original Google Apps Script runtime. WhatsApp OTP delivery and Google Drive file hosting are not available in this isolated demo: the sign-in screen uses demo credentials, and small attachments are stored as data URLs in the D1 demo workspace. The task and recurring-task features use the new D1 data store; validate each workflow before treating this as production-ready.