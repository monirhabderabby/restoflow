# Delivery Plan & Status Board

12 tasks (T00–T11), sequenced to follow the spec's build order (§7) with a foundation task up front and a hardening/acceptance task at the end. Tasks are **vertical where practical** (backend + UI for the same feature together) so every task ends in something demonstrable. The two big areas (POS, bookings) have backend and UI inside one task except POS, which is split because it is the largest and most financially critical piece.

**Rule:** do one task per instruction from the Product Owner. Never start the next automatically. Status only changes to `DONE` after the task's acceptance criteria are verified and recorded in the task's *Completion log*.

## Status

| Task | Title | Depends on | Status |
| --- | --- | --- | --- |
| [T00](T00-foundation.md) | Project foundation & tooling | — | DONE (`.env.example` ×3 deferred) |
| [T01](T01-auth-and-guards.md) | Backend core, auth & role guards | T00 | DONE |
| [T02](T02-super-admin-tenants.md) | Super Admin: tenants, initial admin, logo upload | T01 | DONE (manual upload check pending keys) |
| [T03](T03-restaurant-web-boot-and-login.md) | restaurant-web: tenant branding boot, login, shell | T01, T02 (needs a tenant) | DONE (`.env.example` deferred) |
| [T04](T04-branches.md) | Branches with archive | T03 | DONE |
| [T05](T05-staff-and-avatars.md) | Staff & profiles, transfer, avatar upload | T04 | DONE (avatar upload pending EdgeStore keys) |
| [T06](T06-menu-and-tables.md) | Menu items & dining tables | T04 | NOT STARTED |
| [T07](T07-pos-backend.md) | POS backend: orders, receipts, void/refund | T05, T06 | NOT STARTED |
| [T08](T08-pos-ui-and-receipt.md) | POS UI & printable receipt | T07 | NOT STARTED |
| [T09](T09-bookings.md) | Table bookings (overlap, fees, transitions) | T06, (T07 for advance credit) | NOT STARTED |
| [T10](T10-finance.md) | Branch financial statements | T07, T09 | NOT STARTED |
| [T11](T11-hardening-acceptance.md) | Hardening & spec acceptance verification | all | NOT STARTED |

Parallelism: after T04, **T05 and T06 are independent**. T09 backend can start once T06 is done; its advance-credit hook (Q-001) is wired after T07. T08 and T09 are independent of each other.

## Dependency graph

```text
T00 → T01 → T02 → T03 → T04 ─┬→ T05 ─┐
                             └→ T06 ─┼→ T07 → T08
                                     └→ T09 ──┐
                                T07 ───────────┴→ T10 → T11
```

## Task template (all tasks follow it)

Objective · Business context · Requirements covered (IDs from [traceability](../traceability.md)) · Dependencies · Scope (in / out) · Backend · Database · API · Frontend · Security · Implementation steps · Testing · Acceptance criteria · Definition of Done · Deliverables · Completion log.

## Global Definition of Done (applies to every task, in addition to its own)

1. Acceptance criteria demonstrably met (tests run, output recorded in Completion log).
2. `tsc --noEmit` and lint pass in every touched package; tests pass.
3. No new endpoint without role guard + ownership check + zod schema + test for 401/403/validation.
4. UI screens have loading, empty, error states per [design.md](../design.md).
5. Docs updated if behaviour/schema/API differs from plan ([database.md](../database.md), [api.md](../api.md), [design.md](../design.md)); [index.md](../index.md) status and this board updated; discoveries added to [notes.md](../notes.md).
6. No secrets committed; `.env.example` updated.
7. No non-goal functionality introduced.
