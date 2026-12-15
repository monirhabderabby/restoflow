# T04 — Branches with archive

**Status:** DONE · **Depends on:** T03 · **Size:** S–M

## Objective
Admin can create, edit, list, archive and unarchive branches; branch-scope guard becomes real.

## Business context
Branches are the unit of operation and of COUNTER access. Archiving preserves history (reports) while stopping new activity.

## Requirements covered
R-BR-1, R-BR-2 (archive part; blocking enforced in T07/T09; reporting in T10), R-ROLE-2, R-TEN-3.

## Scope
**In:** `Branch` model, module, admin UI, tenant cutoff setting (A-04: `PATCH /tenant/settings`) and Settings page. **Out:** staff, tables (T05/T06).

## Backend
`branches` module per [api.md](../api.md): list (`status` filter; ADMIN all of tenant, COUNTER only own branch), create (`receiptPrefix` 2–5 `[A-Z]`, unique per tenant; name unique per tenant → 409), patch (name/address/phone; prefix immutable), archive/unarchive (sets `status`, `archivedAt`). Export `assertBranchActive(branch)` throwing 409 `BRANCH_ARCHIVED`, and finish `branchScope` middleware (replace T01 stub). `PATCH /tenant/settings {cutoffHour 0–23}`.
## Database
`Branch` model + indexes/unique constraints per [database.md](../database.md); tenant `cutoffHour` already exists.
## Frontend (restaurant-web, Admin)
Branches page: table (name, address, status badge, staff count placeholder), "New branch" sheet, edit sheet, Archive/Unarchive via ConfirmDialog explaining consequences. Settings page: cutoff hour select with explanatory text ("A sale at 12:30 AM belongs to the previous business day when cutoff is 4").
## Security
ADMIN-only writes; every id verified within tenant; cross-tenant id → 404; COUNTER cannot list other branches (403 on `GET /branches/:otherId`).
## Implementation steps
Model → service/tests → routes → UI → docs.
## Testing
CRUD, duplicate name/prefix 409, prefix immutability, archive/unarchive idempotence, tenant isolation (admin of tenant B can't see A's branch → 404), counter scope 403, cutoff validation, `assertBranchActive` unit test.
## Acceptance criteria
Admin creates 2 branches, edits one, archives one (shows as Archived, still listed with filter ALL); counter token for branch X gets 403 on branch Y.
## Definition of Done
Global DoD.
## Deliverables
Branches module + UI + settings.
## Completion log
**2026-12-15 — DONE.**

**Built**
- Backend: `Branch` model (+ `Tenant.branches`), `modules/branches/*` (list/create/get/patch/archive/unarchive, `assertBranchActive`), `modules/tenant-settings/*` (`GET`+`PATCH /tenant/settings`), real `branchScope(param, loader)` with a Prisma loader (T01 stub replaced; malformed ids → 404 without hitting Prisma). 409s carry `details[{path}]`.
- restaurant-web: Branches page (status filter, table/cards, create/edit sheet with prefix suggestion, archive/unarchive `ConfirmDialog`), Settings page (cutoff select + explanation). New shared composites `PageHeader`, `StatusBadge`, `ConfirmDialog`; UI primitives `badge`, `sheet`, `textarea` (copied from super-admin), `dialog`, `select` (shadcn).

**Verification**
- backend `npm run typecheck` ✔ · `npm run lint` ✔ · `npm test` → 4 files, **59 passed** (new `tests/branches.test.ts`: CRUD, duplicate name (case-insensitive)/prefix 409 with field details, other-tenant same name OK, 422 matrix incl. unknown keys / `tenantId` / `status`, prefix immutability, archive/unarchive idempotence + `archivedAt` kept, archived listed under ALL and editable, cross-tenant 404, COUNTER/SA 403, 401, counter scope (service level), `assertBranchActive` unit, `/tenant/settings` read/update/isolation/422/403) · `npm run build` ✔.
- restaurant-web `npm run typecheck` ✔ · `npm run lint` ✔ · `npm test` → 10 files, **43 passed** (new `branches/schemas.test.ts`, `settings/cutoff.test.ts`, `branches-view.test.tsx`: list + labels, empty, error retry, archive confirm explains consequences then calls API, 409 prefix mapped to field) · `npm run build` ✔.
- Live run (throwaway in-memory replica set, API :4010, `next start` :3010): SA → tenant + admin; admin created Gulshan (`gul`→`GUL`) and Banani; edited Gulshan's address (200); prefix PATCH → 422; duplicate `gulshan` → 409 `details[name]`; archived Banani → `ARCHIVED` + `archivedAt`; `?status=ALL` lists both (Banani Archived), `?status=ACTIVE` only Gulshan; cutoff 5 → 200, 24 → 422. A COUNTER of the tenant: `GET /branches/<Banani>` → **403 FORBIDDEN**, `GET /branches` → `[]`, archive → 403. `/admin/branches` and `/admin/settings` → 200 with tenant branding; signed-out → 307 `/login`; CORS preflight for PATCH allowed from the UI origin.

**Acceptance criteria**
- Admin creates 2 branches, edits one, archives one (Archived, still listed with ALL) — ✔ (API tests + live run + component test).
- Counter token for branch X gets 403 on branch Y — ✔ with a caveat: COUNTER→branch derivation (`resolveBranchId`) is T05 scope, so today a counter has no branch and gets 403 on **every** branch (HTTP-verified). The "allowed on own branch X, 403 on Y" pair is verified at service level with a real DB (`branch scope for COUNTER` test). **T05 must add the HTTP version** once StaffProfile exists.

**Deviations / additions (docs updated)**
- Added `GET /tenant/settings` (Settings page needs the current value). `?status` defaults to `ALL`. Prefix immutable from creation (database.md said "after first order"; T04/api.md already said immutable). Name uniqueness is case-insensitive.
- Not done here: visual click-through in a real browser (no browser tool in this session; covered by component tests + page smoke) — T11 Playwright covers it. Staff count column shows "—" until T05.

