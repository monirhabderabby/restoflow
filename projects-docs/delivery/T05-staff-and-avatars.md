# T05 — Staff & profiles, transfer, avatar upload

**Status:** DONE · **Depends on:** T04 · **Size:** M

## Objective
Admin manages staff: `COUNTER` (login) and `GENERAL` (roster only), edits profiles incl. EdgeStore avatar, transfers staff between branches without altering history.

## Business context
COUNTER staff operate the POS for exactly one branch. GENERAL staff (waiter/chef/cleaner) are records only and must never be able to log in.

## Requirements covered
R-ST-1..4, R-ROLE-2, R-ROLE-4, R-ES-1/2/3 (restaurant-web, `staffAvatars`), DC-2 (GENERAL part).

## Scope
**In:** `StaffProfile`, `StaffTransfer`; staff module; Staff UI; EdgeStore route in restaurant-web; COUNTER branch derivation in `authenticate` (finishes T01 placeholder). **Out:** attendance, payroll, shifts (not in spec).

## Backend
- `POST /staff`: transaction — GENERAL: create profile only (reject any `credentials`). COUNTER: require `credentials`, create `User{role:COUNTER, tenantId}` + profile linked via `userId`; email unique 409. Branch must belong to tenant and be ACTIVE.
- `PATCH /staff/:id`: name, phone, homeAddress, designation, notes, avatarUrl (host allowlist). `type` immutable. 
- `POST /staff/:id/transfer {toBranchId}`: target in tenant, different, active; update `branchId`, insert `StaffTransfer`. Counter's effective branch changes immediately (derived per request).
- `activate/deactivate` (also toggles `User.isActive` for COUNTER), `reset-password` (COUNTER).
- `GET /staff` filters + pagination; DTO never contains password data.
- `authenticate`: for COUNTER set `ctx.branchId = staffProfile.branchId`; if profile inactive or missing → 403.
## Database
Models per [database.md](../database.md); indexes `(tenantId, branchId)`.
## Frontend
Staff page: filter by branch/type, table with avatar, name, type badge (COUNTER shows "Can log in"), branch, phone. Create sheet: type segmented control reveals credentials fields only for COUNTER; avatar `ImageUpload` (bucket `staffAvatars`, image ≤1 MB). Edit sheet (profile), Transfer dialog, Deactivate. Detail drawer shows transfer history. Route handler `app/api/edgestore/[...edgestore]/route.ts` requires ADMIN session.
## Security
Mass-assignment guard (no `role`, `tenantId`, `userId` in body); admin can only touch own tenant's staff; COUNTER cannot call any `/staff` route (403); GENERAL has no `userId` ⇒ no token possible; try-login for a GENERAL name/email impossible by construction (test with attempt using a fabricated email → 401).
## Implementation steps
Models → service (transactional) → routes → authenticate update → UI → EdgeStore → tests → docs.
## Testing
Create each type (+ invalid combos: GENERAL with credentials 422, COUNTER without 422); duplicate email 409; COUNTER can log in and `/me` shows branch; GENERAL absent from `User`; transfer changes ctx.branchId and appends history; transfer to archived/other-tenant branch rejected; deactivated COUNTER cannot log in nor use existing token; avatar URL allowlist; **order-history immutability test is completed in T07** (placeholder noted here). **Carried from T04:** HTTP test that a COUNTER of branch X gets 200 on `GET /branches/X`, 403 on `GET /branches/Y`, and `GET /branches` = `[X]` (T04 verified this only at service level); add the `staff` back-relation on `Branch`; replace the Branches page staff-count "—" with real counts.
## Acceptance criteria
Admin creates a COUNTER and a GENERAL; COUNTER logs in at the counter shell; GENERAL has no credentials path; transfer works with history entry; avatar uploads and displays.
## Definition of Done
Global DoD.
## Deliverables
Staff module, UI, EdgeStore route, tests.
## Completion log
**2026-12-22 — DONE.** Avatar upload verified with real EdgeStore keys the same day (see addendum).

**Built**
- Backend: `StaffProfile` + `StaffTransfer` models (back-relations on `Tenant`, `User`, `Branch`); `modules/staff/*` (`GET /staff` filters `branchId`/`type`/`status` + pagination, `GET /staff/:id` with transfer history, `POST`, `PATCH`, `POST /:id/transfer`, `/activate`, `/deactivate`, `/reset-password`). COUNTER create = `User` + profile in one transaction; GENERAL = profile only. Transfer is a conditional update (`id + old branchId`) plus history row in one transaction, so concurrent transfers can't both record. Deactivate toggles `User.isActive` with the profile.
- Auth (finishes the T01 placeholder): `resolveStaffLink(user)` reads the COUNTER's active profile in its own tenant on every request; `ctx.branchId` and `/auth/me` `name` come from it. COUNTER without an active profile: login → generic 401, existing token → 403.
- Branch DTO gains `staffCount` (active staff, one `groupBy`).
- restaurant-web: Staff page (branch select, type + status filters, table/cards, pagination), create/edit sheet (type segmented control; login fields only for Counter; avatar `ImageUpload`), detail drawer with transfer history, Transfer dialog (active branches other than the current one), Deactivate/Activate confirm, Reset password dialog. EdgeStore route `app/api/edgestore/[...edgestore]/route.ts` (`staffAvatars`, image ≤ 1 MB, ADMIN only via `/auth/me` + `X-Tenant-Id`); provider mounted on the Staff page only. Branches page shows real staff counts linking to `/admin/staff?branchId=…`. Shared `FormField`, `SegmentedControl`, `StaffAvatar` extracted (Branches now uses the first two). `apiPage()` keeps list `meta`.

**Verification**
- backend `npm run typecheck` ✔ · `npm run lint` ✔ · `npm run build` ✔ · `npm test` → 5 files, **79 passed** (baseline before T05: 59). New `tests/staff.test.ts` (19): COUNTER create (User row, hash, no secrets in body), several GENERAL coexist with no User, 422 matrix (GENERAL+credentials, COUNTER without, `role`/`tenantId`/`userId`/`isActive` mass assignment, short password, non-EdgeStore / http avatar, bad type), duplicate email 409 `credentials.email` with nothing half-created, other-tenant branch 404, archived branch 409 `BRANCH_ARCHIVED`, created COUNTER logs in and `/me` shows branch + name, GENERAL login attempt 401, profile-less COUNTER login 401 / inactive profile 403, list filters + pagination + tenant isolation, get/patch cross-tenant 404, patch clears with `null`/`""` and rejects `type`/`branchId`, transfer changes the same token's branch (old 403, new 200) and appends history, transfer same/archived/foreign/malformed rejected with no history row, deactivate blocks login and existing token then activate restores, reset password (new works, old fails, GENERAL 422), every route 401 anon / 403 COUNTER / 403 SUPER_ADMIN. `tests/branches.test.ts`: **carried from T04** HTTP test (counter of X: list `[X]`, 200 on X, 403 on Y) and `staffCount`. Fixtures: `makeUser('COUNTER')` now also creates a profile.
- restaurant-web `npm run typecheck` ✔ · `npm run lint` ✔ · `npm run build` ✔ · `npm test` → 12 files, **56 passed** (new `staff/schemas.test.ts`, `staff-view.test.tsx`: badges as labels, empty / no-branch / error states, Counter-only login fields, 409 email mapped to the field with the posted body checked, drawer with transfer history; branches test asserts the staff-count link).
- Live run (throwaway in-memory replica set, API :4010, `next dev` :3005, headless Chrome via `playwright-core`): admin created COUNTER "Rahim Uddin" and GENERAL "Karim Chef" through the UI (General hides Email/Password); duplicate email shown on the Email field; Transfer offered only the other active branch (archived "Old Dhanmondi" excluded), history "Banani → Gulshan"; Branches page counts correct; Rahim signed in and landed on `/counter` with his name in the shell; admin deactivated him and his session was rejected. Server log: no errors from T05 code.

**Acceptance criteria**
- Admin creates a COUNTER and a GENERAL — ✔ (API tests + live UI).
- COUNTER logs in at the counter shell — ✔ (live: `/counter`, name shown; API test for `/me`).
- GENERAL has no credentials path — ✔ (no `User` row by construction; 422 if credentials sent; UI hides fields; login attempt 401).
- Transfer works with history entry — ✔ (API test + live drawer).
- Avatar uploads and displays — ✔ (addendum below). Originally **partly**: the upload route, bucket, ADMIN gate and URL allowlist are in place and tested (API accepts EdgeStore https URLs only; the UI renders the stored URL), but a real upload needs `EDGESTORE_ACCESS_KEY/SECRET_KEY` (`/api/edgestore/init` → 500 "Missing …" without them, as in T02). PO manual check: set the keys in `restaurant-web/.env.local`, upload a photo in the staff sheet.

**Deviations / additions (docs updated)**
- `StaffProfile.userId` is **not** `@unique` (Mongo unique indexes treat all nulls as equal, which allowed only one GENERAL in the whole DB — caught by a test). Plain index; one profile per COUNTER user is guaranteed by the create transaction. `User.staff` is therefore `StaffProfile[]`. database.md updated.
- Added `status` filter (`ACTIVE|INACTIVE|ALL`) to `GET /staff`; staff DTO includes `branch {id,name,status}`, `email` (COUNTER only) and `canLogIn`. Branch DTO `staffCount`. api.md updated.
- Reset password does not end sessions already open (JWT has no version); deactivation does, because the user row is checked every request. Noted in notes.md.
- `/security-review` skill could not run (it diffs `origin/HEAD`, unset in this clone, and work is uncommitted); a manual review of the auth + staff diff was done instead and added the tenant match in `resolveStaffLink`.
- Order-history immutability after transfer (R-ST-4) is completed in T07, as planned.

**Addendum (2026-12-22) — avatar upload + `.env.example`**
- With the PO's EdgeStore keys (in git-ignored `restaurant-web/.env.local`; Next reported "Environments: .env.local, .env"): headless Chrome created a GENERAL with a photo through the staff sheet → `/api/edgestore/init` 200, `request-upload` 200, URL on `files.edgestore.dev` under `staffAvatars`, image GET 200 `image/png`; saved, and the avatar renders 256×256 in the list and the drawer; changing the photo in the edit sheet and saving works. Anonymous `request-upload` → 401 (ADMIN gate).
- `.env.example` written for backend, super-admin and restaurant-web (placeholders only), closing the item deferred in T00/T03. The two app `.gitignore` files ignored `.env*` including `.env.example`; added `!.env.example` (real `.env*` stay ignored, checked with `git check-ignore`).
