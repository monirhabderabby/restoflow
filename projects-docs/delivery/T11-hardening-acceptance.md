# T11 — Hardening & spec acceptance verification

**Status:** NOT STARTED · **Depends on:** T00–T10 · **Size:** M

## Objective
Prove every Done criterion in spec §8 end-to-end, audit security and non-goals, and make the system deployable.

## Business context
This is the sign-off task: the Product Owner should be able to watch each acceptance criterion pass.

## Requirements covered
DC-1..6, R-ROLE-5, NG-1..6, R-TEN-1..4 (final checks).

## Scope
**In:** Playwright acceptance suite, role/permission matrix test, demo seed, security review, dependency/non-goal audit, deployment notes, performance sanity. **Out:** new features.

## Work items
1. **Demo seed** (`backend/prisma/seed-demo.ts`): 2 tenants, 2–3 branches each, staff, menu, tables, ~2k orders across several business days incl. late-night cases.
2. **Playwright** (root of `restaurant-web/e2e/`, run against two instances on different ports/tenant ids):
   - DC-1 branding differs; DC-2 GENERAL can't log in, COUNTER blocked from finance & other branch; DC-3 price edit leaves receipt unchanged; DC-4 CASH+BKASH split reconciles in finance; DC-5 overlapping booking → 409 shown; DC-6 void drops from paid revenue, visible in void totals.
3. **Role matrix test** (backend): table-driven test hitting every route with every role + cross-tenant/cross-branch ids, asserting the [api.md authorization matrix](../api.md).
4. **Security review:** run `/security-review`; check cookie flags, CORS, rate limits, strict bodies, no secrets in logs, URL allowlist, `npm audit`.
5. **Non-goal audit:** grep dependencies/routes for payment gateways, SMS, KDS, inventory, host-header tenant logic; record result.
6. **Performance sanity:** finance summary on seeded data < 500 ms; orders list paginated < 200 ms.
7. **Deployment notes** in `projects-docs/deployment.md`: env matrix per app, Mongo replica set requirement, per-tenant restaurant-web build (env baked at build), cookie domain, EdgeStore keys, `db push` procedure.
8. Close all open questions' defaults or confirm with PO ([question.md](../question.md)).
## Acceptance criteria
All six DC scenarios automated and green; role matrix green; audit notes recorded; deployment doc complete; traceability table updated with "verified" + test names.
## Definition of Done
Global DoD; project status in [index.md](../index.md) set to "v1 accepted" only after PO review.
## Deliverables
E2E suite, demo seed, audit results, deployment.md.
## Completion log
_(empty)_
