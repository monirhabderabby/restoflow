# Deployment (Vercel)

Restoflow deploys as **three separate Vercel projects** from this one repository. Each project's *Root Directory* is one of the fixed root folders; there is no workspace or root `package.json`.

| Vercel project | Root Directory | Entry |
| --- | --- | --- |
| API | `backend` | `backend/index.ts` default-exports the Express app (`createApp()` with `trust proxy` = 1). `postinstall` runs `prisma generate`. |
| Super Admin | `super-admin` | Next.js (auto-detected) |
| Restaurant site | `restaurant-web` | Next.js (auto-detected); one Vercel project **per tenant** |

No secret values belong in this document or in the repo; set them in each Vercel project's *Environment Variables*. Variable names mirror each folder's `.env.example`.

## Why the frontends proxy the API

The login JWT is an httpOnly cookie set by the API. Different `*.vercel.app` subdomains cannot share cookies (`vercel.app` is a public suffix), so a cookie set by the API's domain would never reach the site. Each frontend's `next.config.ts` therefore rewrites `/api/v1/:path*` to `${API_URL}/api/v1/:path*` when `API_URL` is set. The browser only ever talks to the site's own origin, so the cookie is first-party.

Consequently:

- `NEXT_PUBLIC_API_URL` = **the site's own URL** (e.g. the restaurant site's `https://<project>.vercel.app`). Browser calls go to the site and are proxied.
- `API_URL` = **the API project's URL**. Used server-side (rewrites, branding fetch, EdgeStore route) to reach the API directly.
- Backend `COOKIE_DOMAIN` = **empty** on `vercel.app` (host-only cookie). Only set it when all apps share a custom parent domain you own.

When `API_URL` is unset (local dev), no rewrite is added and the apps call `NEXT_PUBLIC_API_URL` directly, as before.

## Environment variables

### backend (API)

| Name | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | MongoDB replica-set connection string (Atlas) |
| `JWT_SECRET` | random, ≥ 32 chars |
| `JWT_EXPIRES_IN` | optional, default `12h` |
| `CORS_ORIGINS` | comma-separated site URLs (harmless with the proxy; needed if a browser calls the API directly) |
| `COOKIE_DOMAIN` | empty on `vercel.app` |
| `EDGESTORE_URL_HOST` | optional, default `files.edgestore.dev` |
| `SEED_SUPER_ADMIN_EMAIL`, `SEED_SUPER_ADMIN_PASSWORD` | only for running `npm run db:seed` locally against the production DB; not needed on Vercel |

`PORT` is ignored on Vercel. Schema sync (`npm run db:push`) and the seed are run manually from a trusted machine, never during the Vercel build.

### super-admin

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | the super-admin site's own URL |
| `API_URL` | the API project's URL |
| `NEXT_PUBLIC_ROOT_DOMAIN` | root domain shown for tenant subdomains |
| `EDGESTORE_ACCESS_KEY`, `EDGESTORE_SECRET_KEY` | EdgeStore project keys |

### restaurant-web (per tenant)

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_TENANT_ID` | tenant id (from Super Admin → tenant → deployment env card) |
| `NEXT_PUBLIC_APP_DOMAIN` | the site's domain |
| `NEXT_PUBLIC_API_URL` | the restaurant site's own URL |
| `API_URL` | the API project's URL |
| `EDGESTORE_ACCESS_KEY`, `EDGESTORE_SECRET_KEY` | EdgeStore project keys |

`NEXT_PUBLIC_*` values are inlined at build time: redeploy after changing them.
