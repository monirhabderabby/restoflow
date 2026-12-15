# T02 — Super Admin: tenants, initial admin, logo upload

**Status:** DONE with one manual check pending (EdgeStore upload needs keys) — see log · **Depends on:** T01 · **Size:** M

## Objective
Complete the `super-admin` app and tenant endpoints: log in, list tenants, create a tenant with logo, create the tenant's first ADMIN.

## Business context
The platform owner provisions restaurants. Each restaurant is later deployed with its tenant id (T03), so the UI must show the tenant id and the env snippet needed for deployment.

## Requirements covered
R-SA-1, R-SA-2, R-ROLE-1, R-TEN-4, R-ES-1 (super-admin), R-ES-2 (`tenantLogos`), R-ES-3.

## Scope
**In:** tenants API, initial admin API, public branding endpoint, super-admin login/list/create/detail UI, EdgeStore logo upload. **Out:** edit/delete tenant (not required), billing, restaurant-web.

## Backend
`tenants` module: `GET/POST /tenants`, `GET /tenants/:id`, `POST /tenants/:id/admin`, `GET /tenants/:id/branding` (public, cached 60 s header). Rules: subdomain lower-case `[a-z0-9-]{3,40}`, unique (409); `logoUrl` must be `https` and host in `EDGESTORE_URL_HOST` allowlist; initial admin: email unique (409), password ≥10 chars, tenant must have no ADMIN yet (409), hashed, response excludes any credential field; `isActive` toggle endpoint optional (A-10) `PATCH /tenants/:id {isActive}`.
## Database
Uses `Tenant`/`User`. Index: `Tenant.subdomain` unique.
## API
Per [api.md](../api.md) Tenants.
## Frontend (`super-admin`)
- `/login`; `(dashboard)/tenants` card grid with "Needs admin" chip; `/tenants/new` sheet (logo `ImageUpload` → EdgeStore `tenantLogos`, name, hqAddress, subdomain with `.restoflow.app` suffix hint + live slug validation, slogan optional); `/tenants/[id]` detail: branding card, **Initial admin** card (form or created state), and "Deployment env" card showing `NEXT_PUBLIC_TENANT_ID=<id>` and `NEXT_PUBLIC_APP_DOMAIN=<subdomain>.restoflow.app` with copy buttons.
- `app/api/edgestore/[...edgestore]/route.ts` with bucket `tenantLogos` (image only, ≤2 MB, requires SA session — check cookie via API `me`).
- Follow [design.md §4 Super Admin](../design.md).
## Security
SA-only guards on all non-public endpoints; password never echoed or logged; public branding returns only four fields; EdgeStore route requires authenticated SA; URL allowlist.
## Implementation steps
1. Backend module + tests. 2. super-admin auth plumbing (api-client, AuthProvider, middleware redirect). 3. Tenant list/create/detail. 4. EdgeStore route + ImageUpload. 5. Admin creation form. 6. Manual E2E. 7. Docs.
## Testing
API: create tenant (all required fields; missing logo → 422); duplicate subdomain 409; slogan optional; ADMIN/COUNTER → 403; admin creation: hash stored (`$2` prefix) not plaintext, response has no password/hash, second admin 409, weak password 422; branding endpoint works unauthenticated and leaks nothing else; non-allowlisted logo URL 422. UI: form validation tests for slug/password; manual run-through.
## Acceptance criteria
SA can create "Kacchi Bhai" with logo, then its initial admin; list shows it; creating via API with a wrong role fails 403; DB inspection shows only hash.
## Definition of Done
Global DoD + screenshots of list/create noted in log.
## Deliverables
Tenants module, super-admin app screens, EdgeStore route, tests, docs.
## Completion log
**2026-12-15 — implemented and verified except a real logo upload (no EdgeStore keys available to Claude).**
Backend (`npm test`: 36 pass; typecheck/lint clean):
- Create tenant with all required fields (slogan optional); each of logo/name/hqAddress/subdomain missing → 422; unknown keys → 422; subdomain lower-cased/validated; duplicate → 409.
- Logo URL must be `https` on the `EDGESTORE_URL_HOST` allowlist: `evil.com`, `http://`, lookalike `files.edgestore.dev.evil.com`, `javascript:` all rejected.
- Initial admin: stored as bcrypt (`$2…`), response has only `{id,email,role,tenantId}`; can log in with tenant header; second admin → 409 (also with 5 parallel requests → exactly one created); email in use by another tenant → 409; password < 10 → 422; `role` in body → 422.
- ADMIN/COUNTER get 403 on tenant list/create/admin; anonymous 401.
- Public branding returns exactly `name, logoUrl, hqAddress, slogan` (+ `Cache-Control max-age=60`); 404 for unknown/malformed/inactive tenants. `PATCH /tenants/:id {isActive}` suspends (its users can no longer log in).
super-admin (typecheck, lint, 8 tests, `next build` pass). Live run against a local replica set (db `restoflow_e2e`, not Atlas): unauthenticated `/tenants` → 307 `/login`; `/login` renders "Control room"; API login from the app origin returns CORS `Allow-Origin` + `Allow-Credentials` and the session cookie; with the cookie `/tenants` → 200 and `/login` → 307 `/tenants`; tenant → admin → duplicate-admin 409 → branding → list (`adminCount` 1) all behave via the API; DB shows only `$2b$12$…` hashes.
**Not verified:** (1) a real logo upload to EdgeStore — the route handler returns 500 `Missing EDGESTORE_ACCESS_KEY or EDGESTORE_SECRET_KEY` until keys are set; (2) the screens in a real browser (no browser tooling in this session) — only server responses were checked. PO should do one manual pass: create `super-admin/.env.local` with `NEXT_PUBLIC_API_URL`, `EDGESTORE_ACCESS_KEY`, `EDGESTORE_SECRET_KEY`, run the API + `npm run dev`, create a tenant with a logo, create its admin, copy the env snippet.
Implementation notes:
- Next 16 renamed middleware to `proxy.ts` (cookie-presence redirect only; API stays the authority).
- EdgeStore env var names are `EDGESTORE_ACCESS_KEY` / `EDGESTORE_SECRET_KEY`; EdgeStore context can't hold `null` (role `''` = unauthenticated).
- Only the `tenantLogos` bucket is defined in super-admin (`staffAvatars` goes in restaurant-web, T05).
- The new-tenant form is a sheet opened from the list (no separate `/tenants/new` route). Admin creation takes email + password only (User has no name field until staff profiles).
- shadcn CLI re-adds the `cn` npm package on every `add`; after any `shadcn add` run the import fix noted in notes.md.
