# Restoflow — Architecture

Source of truth for requirements: `restoflow-final.md` (summarised and ID'd in [traceability.md](traceability.md)). This file records **how** we build it and **why**.

## 1. Repository layout (root is fixed — never add `apps/`, `services/`, `packages/`)

```text
restoflow/
├── CLAUDE.md
├── .claude/                 settings.json, skills/
├── backend/                 Express API (own package.json)
├── super-admin/             Next.js app (own package.json)
├── restaurant-web/          Next.js app (own package.json)
└── projects-docs/           all documentation + delivery tasks
```

**No npm workspace, no shared package.** Three independent packages. Rationale: root structure is fixed, the three apps have different deploy targets, and the only shared surface is the HTTP API. The API contract is documented in [api.md](api.md); each frontend keeps its own small typed client. Revisit only if duplication becomes painful.

## 2. Technology decisions

| Concern | Decision | Why |
| --- | --- | --- |
| Language | TypeScript strict everywhere | Type safety on money/permissions |
| Backend | Node 20+, Express, `zod` validation, `pino` logging, `helmet`, `cors`, `express-rate-limit` | Mandated Express; minimal set |
| DB | MongoDB (**replica set required**, even in dev) + Prisma | Mandated; Prisma transactions on Mongo need a replica set. Dev: `docker compose`-less single-node replica set (documented in T00) |
| Schema sync | `prisma db push` (Mongo has no migrations) | Prisma limitation; schema file is the source of truth |
| Passwords | `bcryptjs` cost 12 | Pure JS, no native build; adequate |
| Auth | JWT (HS256, 12h, no refresh in v1) in **httpOnly cookie** `rf_token` (`SameSite=Lax`, `Secure` in prod); `Authorization: Bearer` also accepted (tests/tools) | Avoids XSS token theft. API is served under the same registrable domain (e.g. `api.restoflow.app`) |
| Frontends | Next.js App Router, Tailwind, shadcn/ui, `react-hook-form` + `zod`, `@tanstack/react-query` for client data, `edgestore` | Mandated stack; React Query for mutations/caching of POS data |
| Tests | `vitest` + `supertest` (backend, against a real Mongo test DB), `vitest` + Testing Library for non-trivial UI logic, Playwright for acceptance flows in T11 | Financial/permission logic must be tested against a real DB |
| Money | **Integer minor units (poisha)** end-to-end; currency BDT; formatted only in UI | No floating point; Prisma Mongo Decimal is awkward |
| Time | Store UTC `DateTime`; business-day logic in `lib/time.ts` using fixed offset +06:00 (Bangladesh has no DST) | Deterministic, no tz library needed |
| IDs | Mongo ObjectId strings | Prisma default |

## 3. Tenancy & authorization

- One shared DB. `tenantId` is stored **only on tenant-owned roots**: `Branch`, `User`, `StaffProfile`, `MenuItem` (plus `Tenant` itself).
- `DiningTable`, `Order`, `Booking`, `ReceiptCounter`, `StaffTransfer` carry **no** `tenantId` (AD-04); scope is derived through `branchId` (→ `Branch.tenantId`). Finance and list queries filter `branchId in (tenant's branch ids)`.
- **Request context** (`req.ctx`), built by `authenticate` middleware on every request:
  `{ user, role, tenantId, branchId | null }`. The user row is loaded from DB each request (so deactivation, role change, and branch transfer take effect immediately); `branchId` for `COUNTER` comes from the user's `StaffProfile.branchId`, never from the token.
- **Tenant header:** restaurant-web sends `X-Tenant-Id: <NEXT_PUBLIC_TENANT_ID>` on every call. For authenticated requests the header must equal `user.tenantId`, else `403`. For `POST /auth/login` the header scopes the login: user must belong to that tenant (else generic `401`). `SUPER_ADMIN` has `tenantId = null`, logs in without the header, and may not call tenant-scoped endpoints.
- **Guards (middleware, composed per route):** `authenticate` → `requireRole(...roles)` → `loadBranchScope` (resolves `:branchId`, checks it belongs to the tenant; for `COUNTER` additionally equals `ctx.branchId`). Every service function takes the `ctx` and re-derives scope from it; services never trust a `tenantId`/`branchId` from the request body without verifying ownership. Unknown ids in another tenant return `404` (not `403`) to avoid leaking existence; role/branch violations return `403`.
- Public endpoint: `GET /tenants/:tenantId/branding` → `{name, logoUrl, hqAddress, slogan}` only.

## 4. Backend structure

```text
backend/
├── prisma/schema.prisma
├── src/
│   ├── server.ts            bootstrap
│   ├── app.ts               express app factory (used by tests)
│   ├── config/env.ts        zod-validated env
│   ├── lib/                 prisma.ts, errors.ts, money.ts, time.ts, logger.ts, asyncHandler.ts
│   ├── middleware/          authenticate, requireRole, branchScope, validate, errorHandler, rateLimit
│   └── modules/
│       ├── auth/ tenants/ branches/ staff/ menu/ tables/ orders/ bookings/ finance/
│       └── <module>/{ <m>.routes.ts, <m>.controller.ts, <m>.service.ts, <m>.schemas.ts, <m>.test.ts }
├── tests/helpers/           db reset, factories, auth helpers
└── .env.example
```

Rules: controllers parse/validate and call services; **business rules live in services**; routes only wire middleware. Services return plain objects; DTO mappers strip `passwordHash` and internal fields. Errors: throw `AppError(status, code, message, details?)`; one error handler serialises to the envelope in [api.md](api.md). Mongo write conflicts (Prisma `P2034`) map to `409`.

## 5. Critical correctness designs

1. **Receipt numbers:** `ReceiptCounter` document per branch, incremented atomically (`update { seq: { increment: 1 } }`) *inside the same transaction* as order creation. Unique index `(branchId, receiptSeq)` is the backstop. Format `<branch.receiptPrefix>-<zero-padded seq>` (scope pending Q-002; default per-branch).
2. **Order checkout** (single transaction): validate branch active → load menu items (must be `isActive`, same tenant) → compute snapshots, subtotal, total → validate payments sum → next receipt number → insert order with embedded `items[]` and `payments[]`. Client sends only `{menuItemId, quantity}`; **server** prices everything.
3. **Booking overlap:** inside a transaction, first "touch" the table (`update DiningTable set lockVersion += 1`) to serialise concurrent writers on that table (Mongo aborts the losers with a write conflict; the whole transaction is retried with jittered backoff by `lib/conflict-retry.ts`, shared with checkout, so every loser re-reads and gets the real `409 BOOKING_CONFLICT`), then query active bookings (`BOOKED`,`SEATED`) with `startAt < newEnd AND endAt > newStart`; any hit → `409 BOOKING_CONFLICT`. Same check on reschedule (excluding self).
4. **Void/refund:** status change only (`PAID → VOIDED|REFUNDED`, terminal), requires non-empty `reason`, records actor + timestamp; a refund also settles the booking advance the order used, in the same transaction (Q-006); no deletes anywhere on `Order`.
5. **Staff transfer:** updates `StaffProfile.branchId` and appends a `StaffTransfer` row. Orders store `branchId`, `createdByUserId` and `createdByName` snapshot, so history is unchanged.
6. **Finance:** pure aggregation module over `Order`/`Booking` using business-day windows (see [database.md §Finance](database.md)); computed in Mongo with `aggregateRaw` (one pass over orders, one over booking fees; results parsed with zod). Period math is pure (`lib/business-day.ts`). Money sums in integers, 64-bit.
7. **Archived branch:** `assertBranchActive` in order-create and booking-create/update services.

## 6. Frontend architecture (both Next.js apps)

```text
<app>/src/
├── app/                      App Router. (auth)/login, (dashboard)/..., api/edgestore/[...edgestore]/route.ts
├── components/ui/            shadcn primitives (generated)
├── components/               app-wide composites (PageHeader, DataTable, MoneyText, EmptyState, ConfirmDialog …)
├── features/<feature>/       components/, hooks/ (react-query), api.ts, schemas.ts (zod), types.ts
├── lib/                      api-client.ts (fetch wrapper, error envelope, X-Tenant-Id), money.ts, utils.ts, edgestore.ts
├── providers/                QueryProvider, TenantProvider, AuthProvider
└── middleware.ts             redirect unauthenticated → /login (cookie presence only; real auth is API-side)
```

- **Server vs client:** pages are server components where data is static (tenant branding fetched in root layout with `fetch(..., {next:{revalidate: 300}})`); interactive screens (POS, tables, bookings) are client components with React Query.
- **Auth state:** `GET /auth/me` on load; role-based nav; frontend checks are UX only, **backend is the authority**.
- **restaurant-web env:** `NEXT_PUBLIC_TENANT_ID`, `NEXT_PUBLIC_APP_DOMAIN`, `NEXT_PUBLIC_API_URL`, `EDGESTORE_ACCESS_KEY`, `EDGESTORE_SECRET_KEY`. Branding boot: root layout fetches the public branding endpoint; failure → full-page "Restaurant unavailable" error state (never render a half-branded app). Per-tenant deployments are the **only** tenant-routing mechanism (no host-header routing).
- **EdgeStore:** route handler in each app that uploads (restaurant-web: `staffAvatars`; super-admin: `tenantLogos`). Spec places both buckets in "the Next.js route handler"; each app's handler defines only the bucket it needs (`tenantLogos` in super-admin, `staffAvatars` in restaurant-web), each gated to the role allowed to upload. Upload in browser → receive URL → send URL string to Express. Backend validates URL host belongs to the EdgeStore domain (`EDGESTORE_URL_HOST` env) before saving.
- **Forms:** react-hook-form + zod; server field errors (`details`) mapped back onto fields.
- **Money in UI:** `MoneyText` component + `formatMoney(minor)`; inputs convert taka → minor units at the boundary.
- Visual rules: [design.md](design.md).

## 7. Environments & config

- `backend/.env`: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN=12h`, `CORS_ORIGINS` (comma list), `COOKIE_DOMAIN`, `EDGESTORE_URL_HOST`, `SEED_SUPER_ADMIN_EMAIL/PASSWORD` (seed script only), `NODE_ENV`, `PORT`.
- Each app has `.env.example` committed; real `.env*` never committed and denied to Claude via `.claude/settings.json`.
- Seed script (`backend/prisma/seed.ts`) creates the first `SUPER_ADMIN` only (no demo data in prod path; optional `seed:demo` for local acceptance checks in T11).

## 8. Logging, errors, observability

pino JSON logs with request id; never log passwords, tokens, or full phone numbers. Standard error envelope; unexpected errors → `500 INTERNAL` with request id only.

## 9. Security checklist (enforced across tasks)

bcrypt hashing server-side · no password in any response/log · login rate-limit (10/15 min/IP+email) and generic failure message · zod on all inputs with `.strict()` bodies (reject unknown keys → prevents mass-assignment of `role`, `tenantId`) · ownership check on every id · helmet · CORS allowlist with credentials · cookie flags · EdgeStore URL host allowlist · `GENERAL` can never obtain a token (no user row, and login rejects by role anyway).

## 10. Decisions log (short)

| ID | Decision | Date |
| --- | --- | --- |
| AD-01 | Three independent packages, no workspace | 2026-12-15 |
| AD-02 | Money as integer poisha | 2026-12-15 |
| AD-03 | httpOnly cookie JWT, user loaded per request | 2026-12-15 |
| AD-04 | No `tenantId` on Order/Booking/DiningTable; scope via branch | 2026-12-15 |
| AD-05 | Fixed +06:00 offset for business-day math | 2026-12-15 |
| AD-06 | Table-touch serialisation for booking overlap | 2026-12-15 |
