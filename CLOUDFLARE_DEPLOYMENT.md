# Cloudflare deployment — Ver34

## Existing resources to use

- Worker: `teams-management-system`
- D1: `teams-management-demo-db`
- Database ID: `5a094e52-34ae-46f9-926e-d07713d7360b`
- D1 binding name: `DB`

Do not create another D1 database. Do not bind a production database.

## GitHub branch

Connect the existing Worker to `himanshusehgal-code/Teams-Management_System`, branch `feature/cloudflare-d1-role-demo`.

Build/deploy commands:

```bash
npm ci
npm run build
npx wrangler deploy
```

Build command in Workers Builds: `npm ci && npm run build`
Deploy command: `npx wrangler deploy`

Root directory: `/`.

## Secrets and bindings

`wrangler.jsonc` already declares D1 binding `DB` and the supplied demo Database ID. In Cloudflare Worker settings, add a Secret named `JWT_SECRET` containing a unique random string of at least 32 characters. Never store the secret in GitHub.

## First run

After deployment, open `/api/status` once. The Worker creates `ver34_demo_workspace` and seeds the four demo users and sample tasks. This is a separate table from the old demo Worker's `tms_workspace`; no existing table is dropped or overwritten.

Open `/` to load the Ver34 desktop/mobile portal. Test each role in a separate private browser session.

## Rollback caution

This branch is configured to deploy as Worker `teams-management-system`, so deploying it replaces the code served at that Worker URL. Do not deploy until the branch review and role/workflow checks are complete. Production `main` is not changed by this branch update.