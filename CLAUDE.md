# Restoflow — Claude Code Instructions

Multi-tenant restaurant management SaaS (practice-grade, production-quality code). The repository and `projects-docs/` are the **only** source of project memory — never assume prior conversation history.

## 0. NEW SESSION PROTOCOL (mandatory, before any work)

1. Read this file.
2. Read `projects-docs/index.md` (navigation + status).
3. Read `projects-docs/delivery/README.md` (task board) — know which tasks are DONE / IN PROGRESS.
4. Read `projects-docs/question.md` — check for newly answered questions (apply them to docs) and open ones affecting your task.
5. Skim `projects-docs/notes.md` (assumptions, discoveries, lessons).
6. If the user names a task: read that task file fully, plus the docs it links (`architecture.md`, `database.md`, `api.md`, `design.md` for UI work, `traceability.md` rows).
7. Inspect the actual code (`git log` if a repo, directory tree, existing modules) before assuming anything. Code wins over docs for *current behaviour*; if they disagree, reconcile and fix the docs.
8. Requirements truth: `projects-docs/restoflow-final.md`. Never silently change, drop or simplify a requirement.

## 1. Repository layout (FIXED — never rename/move/add root dirs)

```text
CLAUDE.md   .claude/   backend/   super-admin/   restaurant-web/   projects-docs/
```
Never create `apps/`, `services/`, `packages/`, a root `package.json`, or workspace config. The spec's `apps/*` and `services/api` mean `super-admin/`, `restaurant-web/`, `backend/` here. All documentation lives in `projects-docs/` only.

## 2. Stack (see `projects-docs/architecture.md`)

TypeScript strict · Express + Prisma + MongoDB (replica set) + zod · Next.js App Router + Tailwind + shadcn/ui + react-hook-form + React Query · EdgeStore · vitest/supertest/Playwright.

## 3. Non-negotiable business rules

- Roles: `SUPER_ADMIN` (no tenant), `ADMIN`, `COUNTER` (one branch), `GENERAL` (**no user account, can never log in**). Unauthorized role/cross-branch → `403`.
- Backend is the sole authority; frontend role checks are UX only.
- POS, bookings, receipts, void = `COUNTER` only (own branch). **Orders are never refunded** (PO decision Q-007): money goes back only when a table booking is cancelled (advance: 80 % back, 20 % kept, Q-006). `ADMIN` may search and read orders only. Finance, branches, staff, menu = `ADMIN`.
- Money = integer minor units (poisha). Never floats. Server computes all prices/totals; clients never send prices.
- Orders snapshot item name + unit price; never hard-delete orders; void needs a reason; `Σ payments (+ advanceCredit) = total`.
- Receipt numbers: atomic counter inside the checkout transaction; unique, sequential.
- Booking overlap (`existing.startAt < newEnd && existing.endAt > newStart`) → `409`; default duration 90 min.
- Archive branches, never delete; archived = no new orders/bookings but reportable.
- Business day = Asia/Dhaka (+06:00) with `cutoffHour` (default 4).
- Staff transfer must not change historical order attribution.
- Passwords hashed server-side, never returned/logged.
- Tenancy by env: `NEXT_PUBLIC_TENANT_ID`; **no host-header routing**.
- Non-goals (never build): payment gateways, KDS/waiter ordering, inventory/recipes, customer delivery app, host-header tenancy, SMS/WhatsApp.

## 4. Coding standards

- TS `strict`, no `any` (use `unknown` + narrowing), no non-null `!` on external data. Explicit return types on exported functions.
- Naming: files `kebab-case` (backend: `<module>.service.ts`), components `PascalCase`, hooks `useX`, DB models singular PascalCase, enums UPPER_SNAKE values, API JSON `camelCase`.
- Small functions; business rules in **services**, never in routes/components. Prefer plain functions over class hierarchies and DI frameworks. No premature abstraction; no dependency without a clear need.
- Comments only for *why*. No dead code, no TODOs without a task reference.
- Errors: backend throws `AppError(status, code, message, details?)`; never leak stack traces or Prisma errors.
- Validation: zod `.strict()` on every request body/query; reject unknown keys.
- Logging: pino; never log secrets, tokens, passwords, full phone numbers.

## 5. Backend conventions

Module layout `modules/<name>/{routes,controller,service,schemas,test}`; every route = `authenticate → requireRole → (branchScope) → validate → controller`. Every id from a request is ownership-checked against `ctx` (tenant/branch); other-tenant ids → 404. Use `$transaction` for multi-write flows. Response/error envelopes and endpoints: `projects-docs/api.md`. Schema: `projects-docs/database.md` (update both when changing). Mongo → `prisma db push`, no migration files.

## 6. Frontend conventions

Feature folders `features/<feature>/{components,hooks,api.ts,schemas.ts}`; shared composites in `components/`; shadcn primitives in `components/ui/`. Server components for static/branding data, client components + React Query for interactive screens. All API calls through `lib/api-client.ts` (adds `X-Tenant-Id` in restaurant-web, `credentials: 'include'`). Money via `MoneyText`/`formatMoney`. Every screen defines loading, empty and error states. Follow `projects-docs/design.md` — tokens only, no raw hex, lucide icons, no new visual patterns without updating the doc. Two frontends duplicate shared UI deliberately (no shared package).

## 7. Security rules

Never commit secrets or `.env*` (only `.env.example`). Cookie JWT httpOnly. bcrypt cost 12. Login rate-limited, generic errors. EdgeStore URLs validated against host allowlist; client uploads direct to EdgeStore and sends URL only. CORS allowlist + credentials. Run `/security-review` before finishing T11 and after any auth change.

## 8. Testing standards

Backend: vitest + supertest against a real MongoDB test DB (`restoflow_test`, replica set) — no mocking Prisma for business logic. Each endpoint: happy path, 401, 403 (wrong role / cross-branch), 404 cross-tenant, validation 422. Financial and concurrency logic (receipt numbers, overlap, finance windows) require dedicated tests. Frontend: unit tests for pure logic (cart math, money, remaining amount) and component tests for tricky UI; Playwright acceptance in T11. Never claim "done" without running the tests and reading the output.

## 9. Documentation rules

- Docs stay in `projects-docs/`; new docs must be linked from `index.md`.
- When behaviour, schema, API or design deviates from docs → update the doc **in the same task**.
- `notes.md`: append discoveries/lessons/assumptions (no duplication). `question.md`: only genuine business questions; never edit a PO answer; apply answers into docs then mark `ANSWERED – applied`.
- Keep `traceability.md` truthful (mark verification with test names when done).

## 10. Task execution workflow

1. Recover context (§0). 2. Read the task + related docs. 3. Inspect code. 4. Check dependencies are DONE (stop and report if not). 5. Plan briefly (list files/steps). 6. Implement **only** the task scope. 7. Run typecheck, lint, tests; run the app when UI changed. 8. Verify each acceptance criterion; fill the task's *Completion log* with evidence. 9. Update docs, `delivery/README.md` + `index.md` status, `notes.md`. 10. Report, then **STOP — do not start another task; wait for the Product Owner.**

Status values: `NOT STARTED` → `IN PROGRESS` → `DONE` (only after verification) or `BLOCKED` (state why). Ask the PO only for business ambiguity (write it in `question.md`, proceed on the recommended default unless it truly blocks).

## 11. Claude Code configuration

`.claude/settings.json` denies reading `.env*` files. Project skills go in `.claude/skills/<skill-name>/SKILL.md` (see `.claude/skills/README.md`). Useful built-in skills: `/security-review`, `/code-review`, `dataviz` (finance charts).

## 12. Commands (keep in sync)

backend: `npm run dev | build | typecheck | lint | test | db:push | db:local` (`db:local` = persistent local Mongo replica set on :27017; `db:seed` creates the SUPER_ADMIN from `SEED_SUPER_ADMIN_EMAIL/PASSWORD`; run `npx prisma generate` after installs) · apps: `npm run dev | build | lint | typecheck | test`. Tests start their own ephemeral replica set unless `TEST_DATABASE_URL` is set. Prisma is pinned to v6; frontends use `clsx`+`tailwind-merge` (no `cn` npm package).
