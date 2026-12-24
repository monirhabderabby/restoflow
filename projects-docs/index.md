# Restoflow — Project Index

Central navigation and status. Read this first after `CLAUDE.md`.

**Phase:** Delivery · T00–T10 done; T11 (hardening & acceptance) next.
**Last updated:** 2026-12-24

## What Restoflow is
Multi-tenant restaurant management SaaS: Super Admin provisions restaurants; each restaurant runs its own `restaurant-web` deployment (tenant chosen by env) for Admin (branches, staff, menu, finance) and Counter staff (POS, receipts, void, table bookings).

## Documents

| Doc | Purpose |
| --- | --- |
| [restoflow-final.md](restoflow-final.md) | **Requirements — source of truth** |
| [architecture.md](architecture.md) | Stack, tenancy/auth design, module structure, critical correctness designs, decision log |
| [database.md](database.md) | Prisma schema draft, integrity rules, finance bucketing |
| [api.md](api.md) | Conventions, endpoints, authorization matrix |
| [design.md](design.md) | Visual identity, tokens, layouts, states, accessibility |
| [traceability.md](traceability.md) | Requirement → task → verification; non-goals; done criteria |
| [delivery/README.md](delivery/README.md) | Task board, dependency graph, global Definition of Done |
| [notes.md](notes.md) | Architect's notebook: discoveries, assumptions (A-xx), lessons |
| [question.md](question.md) | Open/answered business questions (Q-xxx) for the Product Owner |
| [deployment.md](deployment.md) | Vercel deployment: three projects, env variables, API proxy for first-party cookies |

## Delivery status (mirror of [delivery/README.md](delivery/README.md))

| Task | Title | Status |
| --- | --- | --- |
| [T00](delivery/T00-foundation.md) | Project foundation & tooling | DONE (`.env.example` ×3 added in T05) |
| [T01](delivery/T01-auth-and-guards.md) | Backend core, auth & role guards | DONE |
| [T02](delivery/T02-super-admin-tenants.md) | Super Admin tenants + initial admin | DONE (manual upload check pending keys) |
| [T03](delivery/T03-restaurant-web-boot-and-login.md) | restaurant-web branding boot, login, shell | DONE (`.env.example` added in T05) |
| [T04](delivery/T04-branches.md) | Branches with archive | DONE |
| [T05](delivery/T05-staff-and-avatars.md) | Staff, profiles, transfer, avatars | DONE |
| [T06](delivery/T06-menu-and-tables.md) | Menu & dining tables | DONE |
| [T07](delivery/T07-pos-backend.md) | POS backend | DONE |
| [T08](delivery/T08-pos-ui-and-receipt.md) | POS UI & receipt | DONE |
| [T09](delivery/T09-bookings.md) | Bookings | DONE |
| [T10](delivery/T10-finance.md) | Finance statements | DONE |
| [T11](delivery/T11-hardening-acceptance.md) | Hardening & acceptance | NOT STARTED |

## Open business questions
Q-001 advance credit · Q-002 receipt scope · Q-003 week start · Q-004 fee on cancel · Q-005 void bucketing · Q-006 advance refund charge · Q-007 no order refunds — all ANSWERED – applied (Q-004: fee returned on cancel; Q-006: 20 % of a returned advance is kept; Q-007: refund only by cancelling a booking, replacing Q-005's admin refund). No open questions. See [question.md](question.md).

## Key decisions at a glance
Three independent packages (no workspace) · integer poisha money · httpOnly-cookie JWT with per-request user load · scope via branch, `tenantId` only on Branch/User/StaffProfile/MenuItem · fixed +06:00 business-day math · table-lock serialisation for booking overlap · embedded immutable order snapshots. Details: [architecture.md §10](architecture.md).

## Maintenance rules
Update this file whenever a task status, document, or open question changes. Every new doc under `projects-docs/` must be linked here.
