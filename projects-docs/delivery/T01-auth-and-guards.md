# T01 — Backend core, authentication & role guards

**Status:** DONE (2026-12-15) · **Depends on:** T00 · **Size:** M

## Objective
Implement `Tenant` + `User` models, password hashing, JWT cookie login, the request-context middleware chain, and the reusable role/branch/tenant guards every later module relies on. Seed the first SUPER_ADMIN.

## Business context
Everything is gated on correct identity. Spec build order step 1. Roles: SUPER_ADMIN (no tenant), ADMIN, COUNTER; GENERAL never has an account.

## Requirements covered
R-AUTH-1, R-TEN-3, R-TEN-4, R-ROLE-4 (login side), R-ROLE-5.

## Scope
**In:** Tenant, User models; `auth` module; middleware `authenticate`, `requireRole`, `tenantContext`, `branchScope` helper (branch model arrives T04, so implement against an interface and test with a stub); login rate limit; seed script. **Out:** tenant CRUD (T02), branches (T04), staff-created users (T05).

## Backend
- `lib/password.ts` (bcryptjs cost 12, `hash`, `verify`), `lib/jwt.ts` (HS256; payload `{sub, role}` only).
- `POST /auth/login`: lower-case email; look up user; compare hash (constant-ish time: always run a dummy compare for unknown email); reject `isActive=false`, inactive tenant; if `X-Tenant-Id` present → user.tenantId must match; if absent → only SUPER_ADMIN permitted. Generic `INVALID_CREDENTIALS` 401. Set cookie `rf_token` (httpOnly, SameSite=Lax, Secure in prod, `domain` from env, maxAge 12 h). Return user DTO.
- `POST /auth/logout`, `GET /auth/me`.
- `authenticate`: cookie or Bearer → verify → load user (+staffProfile for COUNTER once T05 exists; until then `branchId=null`) → reject inactive → build `req.ctx`. Tenant header check for non-SA.
- `requireRole(...)`, `assertSameTenant`, `assertBranchAccess(ctx, branch)` (ADMIN: branch.tenantId === ctx.tenantId; COUNTER: and branch.id === ctx.branchId; else 403/404 per [architecture §3](../architecture.md)).
- Rate limit login: 10 attempts / 15 min per IP+email.
- `prisma/seed.ts`: create SUPER_ADMIN from env if absent.
## Database
Models `Tenant`, `User` (+ enums `Role`) exactly as in [database.md](../database.md). Run `db:push`.
## API
`/auth/login|logout|me` per [api.md](../api.md).
## Frontend
None.
## Security
Hash only; DTO mapper omits `passwordHash`; `.strict()` bodies; cookie flags; no user-enumeration; token carries no tenant/branch claims (state is always DB-derived); logout clears cookie.
## Implementation steps
1. Models + push. 2. password/jwt libs. 3. middleware. 4. auth routes. 5. seed. 6. tests. 7. docs.
## Testing
Supertest + real DB: login success/failure (wrong pw, unknown email, inactive user, inactive tenant); SA without header OK, ADMIN without header rejected; ADMIN with wrong tenant header → 401; `/me` without cookie → 401; Bearer works; response JSON never contains `passwordHash`; role guard returns 403; deactivated user's existing token rejected on next call; rate limit returns 429; test-only protected routes verify guard composition.
## Acceptance criteria
All tests above pass; seeded SUPER_ADMIN can log in; a user's role cannot be set from any request body (mass-assignment test).
## Definition of Done
Global DoD; [api.md](../api.md) Auth section matches implementation.
## Deliverables
Auth module, middleware, seed script, tests, `.env.example` updated.
## Completion log
**2026-12-15 — DONE.** Evidence:
- `npm run typecheck`, `npm run lint`, `npm run build` clean; `npm test`: 23 tests pass (2 files) on an ephemeral replica set (never Atlas).
- Login: SA without header OK; ADMIN with correct tenant header OK; ADMIN without header / wrong tenant / malformed id → 401; SA with header → 401; wrong password and unknown email return identical generic `INVALID_CREDENTIALS`; inactive user and inactive tenant → 401; cookie is `HttpOnly; SameSite=Lax`; no `passwordHash`/bcrypt string in any response.
- Mass-assignment: login body with `role`/`tenantId` → 422 (`.strict()`).
- Rate limit: 3 failures → 4th is 429; successful logins are not counted.
- `/auth/me`: cookie and Bearer work; none/garbage → 401; authenticated call with missing/wrong `X-Tenant-Id` → 403; deactivating a user kills their existing token on the next request; logout clears cookie.
- Guards (via test-only app): `requireRole` 403/200/401; `branchScope` — own-tenant 200, other-tenant and unknown 404; `assertBranchAccess` — COUNTER other branch 403, SUPER_ADMIN denied, ADMIN any own-tenant branch.
- Seed: `seedSuperAdmin` creates once (idempotent), hashes (`$2…`), account can log in; password < 10 chars rejected.
- `prisma db push` synced `Tenant`/`User` to the Atlas dev DB; `SmokeCheck` model removed (T00 transaction test now uses `Tenant`).
Notes / deviations:
- `resolveBranchId` returns `null` for COUNTER until T05 adds `StaffProfile` (marked `TODO(T05)` in `auth.service.ts`; UserDto `name` likewise).
- `branchScope(loader)` takes an injected loader; T04 supplies the real Branch loader.
- Authenticated non-SA requests require `X-Tenant-Id` equal to the user's tenant (403 otherwise) — Bearer clients must send it too.
- To seed a real super admin: set `SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD` (≥10 chars) in `backend/.env`, then `npm run db:seed`. Not yet run against Atlas (PO-managed `.env`).
