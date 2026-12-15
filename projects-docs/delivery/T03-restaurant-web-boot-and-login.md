# T03 — restaurant-web: tenant branding boot, login, app shell

**Status:** DONE (`.env.example` deferred — blocked by the `.env.*` deny rule, same as T00) · **Depends on:** T01, T02 (a tenant + admin to log in with) · **Size:** M

## Objective
Make `restaurant-web` a tenant-aware deployment: on boot read `NEXT_PUBLIC_TENANT_ID`, fetch branding, render it, support login for ADMIN/COUNTER, and provide the role-aware shell that later feature tasks plug into.

## Business context
Each restaurant gets its own deployment (spec §2). Two deployments with different tenant ids must look like different products (DC-1).

## Requirements covered
R-TEN-2, DC-1 (partially; full check T11), R-ROLE-4 (UI side: GENERAL has no way in).

## Scope
**In:** env handling, branding fetch + error state, TenantProvider, login page, session handling, role-based shell/nav (Admin sidebar, Counter top bar) with placeholder pages, `X-Tenant-Id` header on all API calls, tenant mismatch handling. **Out:** feature pages.

## Backend
No new endpoints (uses `/tenants/:id/branding`, `/auth/*`). If branding endpoint lacks `Cache-Control`/CORS for restaurant-web origins, fix here.
## Database
None.
## Frontend
- Env: `NEXT_PUBLIC_TENANT_ID`, `NEXT_PUBLIC_APP_DOMAIN`, `NEXT_PUBLIC_API_URL`; zod-validated at startup (`lib/env.ts`) — missing → build-time/boot error.
- Root layout fetches branding server-side (revalidate 300) → `TenantProvider`; sets `<title>` = tenant name, favicon = logo if possible. Failure/404 → "This restaurant isn't available" full-page state.
- `lib/api-client.ts` adds `X-Tenant-Id`, `credentials: 'include'`, parses error envelope.
- `/login` split layout per [design.md §9](../design.md) (tenant logo, name, slogan). Post-login redirect: ADMIN → `/admin`, COUNTER → `/counter`.
- `middleware.ts`: unauthenticated → `/login`. `AuthProvider` loads `/auth/me`; wrong-role route access shows 403 page and redirects.
- Shells: Admin (sidebar: Overview, Finance, Branches, Staff, Menu, Settings) and Counter (top bar). Placeholder pages with EmptyState.
## Security
Never trust client role for security — API enforces. Do not store tokens in JS. Logout calls API and clears client cache. HQ address/logo are public data only.
## Implementation steps
1. env + branding boot. 2. api-client + providers. 3. login. 4. shells + route groups. 5. error/empty states. 6. Run two instances on 3001/3002 with two tenants. 7. Docs.
## Testing
Component tests: TenantProvider renders name/slogan; branding failure state; login form error mapping; role redirect logic (pure function). Manual/Playwright (basic): two instances show different branding.
## Acceptance criteria
- Instance A (tenant A) and B (tenant B) show distinct logo/name/HQ/slogan on login and shell.
- ADMIN lands in admin shell, COUNTER (if exists) in counter shell; user of tenant A logging into instance B is rejected with a generic error.
- Unknown tenant id shows the unavailable page.
## Definition of Done
Global DoD; env docs in `.env.example`.
## Deliverables
Booting tenant-aware app, login, shells, tests.
## Completion log
**Completed 2026-12-15.**

**Built** (`restaurant-web/src`): `lib/env.ts` (zod, fails loudly), `lib/api-client.ts` (X-Tenant-Id, credentials, error envelope), `features/tenant/*` (cached `fetchBranding` — `'use cache'`, `cacheLife` revalidate 300 s, throws so failures are never cached; request-time `TenantBoot` + Suspense boot screen; `TenantProvider`; `TenantUnavailable`; `generateMetadata` sets title/favicon), `features/auth/*` (login form + generic error mapping, `SessionGate`, 403 page, pure `role-routing`), `proxy.ts` (cookie-presence gate), `components/shell/*` (Admin sidebar: full ≥1101 px, icon rail 768–1100, bottom-sheet drawer <768; Counter top bar), placeholder pages for every nav item (EmptyState).

**Evidence**
- `npm test` → 7 files, 23 tests passed (role routing, login error mapping, env parsing, TenantProvider/unavailable/logo fallback, SessionGate: matching role, 403 page for wrong role, 401→/login, tenant-mismatch 403→/login, 500→retry card without redirect). `npx tsc --noEmit` and `npm run lint` clean. `next build` succeeds (all routes ◐ partial prerender) even with the API offline.
- Two tenants (Pizza Palace / Sushi Sora) created via the real API on a local replica set; two `next dev` instances on :3001/:3002 with different `NEXT_PUBLIC_TENANT_ID`: `/login` HTML shows distinct `<title>`, name, slogan and HQ address on each (DC-1 side of the check; Playwright version stays in T11).
- Instance with an unknown tenant id → `<title>Restoflow</title>` + "This restaurant isn't available" page.
- API: tenant-A admin logs in with A header (200, `role ADMIN`); same credentials with B header → generic `401 INVALID_CREDENTIALS`; A's cookie on B → `403 Tenant mismatch` (UI treats as signed out); unknown tenant branding → 404; CORS preflight from :3001 allows origin, credentials and `x-tenant-id`. Branding already sends `Cache-Control: public, max-age=60` — no backend change needed.
- Proxy: without cookie `/admin`, `/counter/orders`, `/admin/finance` → 307 `/login`; `/login` → 200; with cookie the admin/counter routes → 200.

**Not verified in a real browser:** the interactive login → shell redirect and the COUNTER shell (no COUNTER user exists until T05; covered by SessionGate/role-routing tests). Playwright acceptance is T11.

**Deviations / notes:** Settings placeholder points at T04 (cutoff setting lives there). `middleware.ts` → `proxy.ts` (Next 16). See [notes.md](../notes.md) T03 lessons.
