# T05 — Staff & profiles, transfer, avatar upload

**Status:** NOT STARTED · **Depends on:** T04 · **Size:** M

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
_(empty)_
