# T00 — Project foundation & tooling

**Status:** DONE (2026-12-15) — `.env.example` ×3 deferred, see log · **Depends on:** — · **Size:** S

## Objective
Scaffold the three packages so every later task starts from a building, linted, testable baseline, and give developers a working local Mongo replica set.

## Business context
No business behaviour. Prevents rework: replica-set misconfiguration or inconsistent tooling surfaces here, not mid-POS.

## Requirements covered
R-STK-1, R-TEN-1.

## Scope
**In:** package scaffolds, TS config, lint/format, env validation, Prisma init + connection check, test runners, local Mongo replica-set instructions, `.env.example`s, root README pointer. **Out:** any model beyond a connectivity smoke check, any feature code.

## Backend
- `backend/` `package.json` (Node ≥20, scripts: `dev` (tsx watch), `build`, `start`, `typecheck`, `lint`, `test`, `db:push`, `db:seed`), `tsconfig` strict, ESLint + Prettier, vitest + supertest.
- `src/app.ts` (express factory with helmet, cors allowlist+credentials, json body limit 100kb, request-id + pino-http), `src/server.ts`, `src/config/env.ts` (zod; fail fast), `src/lib/{prisma,errors,logger,asyncHandler}.ts`, `errorHandler` middleware producing the [api.md](../api.md) envelope, `GET /api/v1/health` (checks DB).
## Database
- `prisma/schema.prisma` with generator/datasource + enums only (models arrive with their tasks; or the full schema from [database.md](../database.md) may be pasted now **only if** unused models cause no friction — prefer incremental).
- Document replica set: `mongod --replSet rs0 --dbpath ./.data/mongo --port 27017` then `mongosh --eval 'rs.initiate()'`; `DATABASE_URL=mongodb://localhost:27017/restoflow?replicaSet=rs0`. Separate `restoflow_test` DB for tests.
## Frontend
- `super-admin/` and `restaurant-web/`: `create-next-app` (TS, App Router, Tailwind, src dir, no turbopack assumptions), `shadcn init` (base color neutral; then apply [design.md](../design.md) tokens in `globals.css`), fonts via `next/font` (Bricolage Grotesque, Geist, Hind Siliguri), `lib/api-client.ts` skeleton, react-query provider, `.env.example` (see [architecture.md §6](../architecture.md)).
## API
`GET /api/v1/health` only.
## Security
Env validation; no secrets in repo; `.gitignore` covers `.env*`, `.data/`.
## Implementation steps
1. Scaffold backend + tooling. 2. Bring up local replica set; run health check. 3. Scaffold both Next apps; apply tokens + fonts. 4. Verify each builds. 5. Write one smoke test per package. 6. Update docs/index/notes.
## Testing
Backend: health endpoint test (supertest) against test DB; error handler returns envelope for unknown route (404) and thrown `AppError`. Frontends: `next build` succeeds; one render test of a token-styled Button.
## Acceptance criteria
- `npm run typecheck && npm run lint && npm test` pass in `backend/`; `npm run build` passes in both apps.
- `/api/v1/health` returns 200 only when Mongo is reachable; 503 otherwise.
- A Prisma `$transaction` smoke test succeeds (proves replica set).
- Both apps render a page using the saffron/ink tokens and the three fonts.
## Definition of Done
Global DoD + replica-set recipe verified on a clean shell.
## Deliverables
Three buildable packages, `.env.example` ×3, root `README.md` (3 lines pointing to CLAUDE.md), updated docs.
## Completion log
**2026-12-15 — all acceptance criteria verified; DONE. Only the `.env.example` ×3 deliverable is deferred.**
Evidence:
- `backend`: `npm run typecheck`, `npm run lint`, `npm test` (6 tests: health 200, health 503, 404 envelope, AppError envelope, 500 hides internals, **Prisma `$transaction` commit + rollback on a real replica set**), `npm run build` — all pass.
- `super-admin`, `restaurant-web`: `typecheck`, `lint`, `test` (4 tests each: Button tokens, `cn`, api-client success/error envelope), `next build` — all pass. Production build served; page renders `৳1,234.50` and Bricolage/Geist/Geist Mono/Hind Siliguri font assets are bundled.
- Local dev: `npm run db:local` started a persistent replica set on :27017 (no Docker/mongod install needed); `prisma db push` succeeded; API `GET /api/v1/health` → 200 against it.
Deviations / notes:
- Local Mongo: instead of the `mongod --replSet` recipe, `backend/scripts/local-mongo.ts` (mongodb-memory-server) runs the replica set. Tests start their own ephemeral replica set (or use `TEST_DATABASE_URL`).
- Prisma pinned to **v6** (Mongo support). `SmokeCheck` model exists only for the transaction test; **remove in T01**.
- Atlas: PO supplied a MongoDB Atlas replica-set URL in `backend/.env`; `prisma db push` synced the schema to it and `/health` returned 200. (`.env` is PO-managed; Claude cannot read/edit it.)
- **Deferred (PO decision):** `.env.example` for backend/super-admin/restaurant-web could not be created because `.claude/settings.json` denies `Edit(./**/.env.*)`, which also matches `.env.example`. Needs a PO decision (narrow the deny rule, e.g. to `.env`, `.env.local`, `.env.production`). Required variables are listed in [architecture.md §7](../architecture.md); frontend vars in §6.
