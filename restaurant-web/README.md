# restaurant-web

Tenant-aware Restoflow front end for one restaurant (Admin + Counter). One deployment = one tenant, chosen by env; there is no host-header routing. See `../projects-docs/`.

## Environment (all required, validated at startup by `src/lib/env.ts`)

| Variable | Meaning |
| --- | --- |
| `NEXT_PUBLIC_TENANT_ID` | 24-char tenant id shown by Super Admin on the tenant page |
| `NEXT_PUBLIC_APP_DOMAIN` | Public domain of this deployment |
| `NEXT_PUBLIC_API_URL` | Backend base URL, e.g. `http://localhost:4000` |

Staff avatar uploads (T05) also need, server-side only: `EDGESTORE_ACCESS_KEY`, `EDGESTORE_SECRET_KEY` (without them `/api/edgestore/init` returns 500 and only the Staff page's upload is affected). Optional `API_URL` overrides `NEXT_PUBLIC_API_URL` for the upload route's server-to-API session check.

`NEXT_PUBLIC_*` values are inlined at build time, so each restaurant needs its own build/env. Put them in `.env.local` (never committed).

## Commands

`npm run dev | build | lint | typecheck | test`

Two instances side by side need two copies of this folder (`next dev` locks `.next/dev` per directory) or one `next build` + `next start` per tenant.
