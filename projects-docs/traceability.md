# Requirements Traceability

Every requirement in `restoflow-final.md` gets an ID, an implementing task, and a verification. Task IDs refer to [delivery/](delivery/README.md). "Verify" = how the task proves it.

## Requirements

| ID | Requirement (source §) | Task(s) | Verify |
| --- | --- | --- | --- |
| R-STK-1 | Next.js App Router + shadcn + Tailwind; Express; Prisma+Mongo; EdgeStore (§1) | T00 | Scaffolds boot; `prisma db push` works |
| R-TEN-1 | One shared MongoDB (§2) | T00 | Single `DATABASE_URL` used by API |
| R-TEN-2 | Restaurant deployment reads `NEXT_PUBLIC_TENANT_ID`, loads branding on boot, passes tenant context to API (§2) | T03 | Component test + DC-1 — verified T03: `lib/env.test.ts`, `tenant.test.tsx`; two live instances (see T03 log) |
| R-TEN-3 | `tenantId` only on tenant-owned roots; scope derived otherwise (§2) | T01, T04–T09 | Schema review; cross-tenant 404 tests — T04: `branches.test.ts` ("admin reads own branch; other tenant … -> 404", PATCH/archive "cross-tenant -> 404", settings "only touches the caller tenant") |
| R-TEN-4 | Super Admin has no tenant (§2) | T01, T02 | Login test; tenant endpoints reject SA |
| R-ROLE-1 | SUPER_ADMIN: create/list tenants, first ADMIN (§3) | T02 | API tests |
| R-ROLE-2 | ADMIN: branches, staff, profiles, menu, branch finance (§3) | T04, T05, T06, T10 | API tests + role matrix test — branches part verified T04: `branches.test.ts` (COUNTER/SA → 403 on writes, counter scope 403) |
| R-ROLE-3 | COUNTER: own branch bookings, POS, receipts, void/refund (§3) | T07–T09 | API tests incl. cross-branch 403 — POS/receipts/void/refund verified T07: `orders.test.ts` (cross-branch 403 on create/list/get/void/refund, other tenant 404); search scope verified T08: `orders.test.ts` "POST /orders/search" (counter own branch, other branch 403, admin read-only all/one branch, foreign 404); UI T08: counter routes, admin Orders has no Void; bookings verified T09: `bookings.test.ts` "roles and scope" (ADMIN/SA 403, other branch 403, other tenant 404, cross-branch table 404) |
| R-ROLE-4 | GENERAL cannot log in; roster only (§3) | T05 | Test: no user row, login impossible — UI side T03: `role-routing.test.ts`, `session-gate.test.tsx`; backend verified T05: `staff.test.ts` ("creates GENERAL staff with no User row…", "GENERAL has no login path…", 422 GENERAL+credentials) |
| R-ROLE-5 | Unauthorized role / cross-branch → 403 (§3) | T01 + every module | Role-matrix test in T11 |
| R-AUTH-1 | JWT + hashed passwords + role guard (§7.1) | T01 | Auth tests; no hash in responses |
| R-SA-1 | Create tenant: logo, name, hqAddress, subdomain required; slogan optional (§4.1) | T02 | API + UI |
| R-SA-2 | Create initial ADMIN, hashed, never returned (§4.1) | T02 | API test asserts no password fields |
| R-BR-1 | Create/edit branches (§4.2) | T04 | API + UI — verified T04: `branches.test.ts` (POST/PATCH suites), `branches-view.test.tsx`, live API run (T04 log) |
| R-BR-2 | Archive instead of delete; archived blocks orders/bookings; still in historical reports (§4.2) | T04 (archive), T07/T09 (block), T10 (reports) | Tests in each — archive part verified T04: `branches.test.ts` ("archive / unarchive", "assertBranchActive"); orders blocked verified T07: `orders.test.ts` "409 BRANCH_ARCHIVED…" (refunds still allowed); bookings verified T09: `bookings.test.ts` "archived branch: 409 BRANCH_ARCHIVED on create and reschedule"; reports T10 |
| R-ST-1 | Create COUNTER/GENERAL staff in a branch (§4.3) | T05 | API — verified T05: `staff.test.ts` "POST /staff" suite (+ archived 409, other tenant 404), `staff-view.test.tsx`, live run |
| R-ST-2 | COUNTER needs credentials; GENERAL none (§4.3) | T05 | API — verified T05: `staff.test.ts` 422 matrix, "created COUNTER logs in", `schemas.test.ts` |
| R-ST-3 | Profile: avatar, name, phone, address, notes/designation (§4.3) | T05 | API + UI — verified T05: `staff.test.ts` "patch: edits profile fields…", avatar URL allowlist; UI sheet + drawer (live run), real avatar upload verified (T05 addendum) |
| R-ST-4 | Transfer must not rewrite past orders (§4.3) | T05 (transfer), T07 (snapshots) | Test: transfer then fetch old order — transfer part verified T05: `staff.test.ts` "moves a COUNTER…" (history row, branch derived per request); order part verified T07: `orders.test.ts` "R-ST-4: transferring the cashier…" |
| R-MN-1 | Menu CRUD + `isActive` toggle: name, category, base price (§4.4) | T06 | API + UI — verified T06: `menu.test.ts` (create/validation/409/PATCH, 403/404/401), `menu-view.test.tsx`, `money.test.ts`, live run (T06 log) |
| R-MN-2 | POS only selects active items (§4.4) | T06 (filter), T07 (enforce) | `ITEM_INACTIVE` test — filter verified T06: `menu.test.ts` acceptance (counter list/categories exclude switched-off items), live run; enforcement verified T07: `orders.test.ts` "422 ITEM_INACTIVE…"; UI T08: `pos-view.test.tsx` (ITEM_INACTIVE refreshes the menu, line flagged), live run (switched-off Lassi not shown) |
| R-POS-1 | Pick items+qty, system computes subtotal and total (§4.5) | T07, T08 | API test; UI — API verified T07: `orders.test.ts` "computes lines…", "merges the same item…"; UI verified T08: `cart.test.ts`, `pos-view.test.tsx` acceptance, live run (৳1,100.00 sale in 10 taps) |
| R-POS-2 | `customerPhone` optional (§4.5) | T07, T08 | Test with/without — API verified T07: "customer phone is optional…"; UI verified T08: `pos-view.test.tsx` acceptance (phone empty), live run with and without phone |
| R-POS-3 | Split payments CASH/BKASH/NAGAD/CARD; sum = total (§4.5) | T07, T08 | `PAYMENT_MISMATCH` tests — API verified T07: "accepts every payment method…split", "422 PAYMENT_MISMATCH…"; UI verified T08: `payments.test.ts`, `payment-sheet.test.tsx` (Confirm disabled until remaining = 0, fill remaining), live CASH+BKASH split |
| R-POS-4 | Snapshot item name+price on order (§4.5) | T07 | DC-3 test — verified T07: "DC-3: a later price change…" |
| R-POS-5 | Unique sequential receipt no.; printable receipt (logo, name, HQ, branch, items, payments, timestamp) (§4.5) | T07 (number), T08 (view) | Concurrency test; print preview — number verified T07: "50 parallel checkouts…" (10 runs green), "each branch has its own sequence…"; view verified T08: `receipt` in `pos-view.test.tsx`, live receipt + 80 mm print PDF |
| R-POS-6 | Never hard-delete; VOIDED with required reason (§4.5); refund removed by the PO (Q-007) | T07, T08 (counter UI), T05-style Admin refund UI in T08 | Tests; no DELETE route — API verified T07: `orders.test.ts` "void / refund" suite (now "void": reason, PAID-only, terminal, race, refund route gone for everyone, older refunded orders readable, no DELETE/PATCH/PUT); UI: `void-dialog.test.tsx`, `orders-view.test.tsx` (no Refund, admin read-only), live void T08 |
| R-TB-1 | Tables per branch: unique code, capacity; admin or counter setup (§4.6) | T06 | API — verified T06: `tables.test.ts` (same code in two branches, 409, counter own branch / 403, archived 409, tenant 404, no DELETE), `tables-view.test.tsx`, live run |
| R-BK-1 | Phone bookings with start/end; default 90 min (§4.6) | T09 | API — verified T09: `bookings.test.ts` "creates a booking: default 90 minutes…", "…keeps an explicit end time", validation 422 suite; UI `bookings-view.test.tsx`, live run (T2 9:00–10:30 pm) |
| R-BK-2 | Block overlapping active bookings on same table → 409 (§4.6, DC-5) | T09 | Overlap + concurrency tests — verified T09: `bookings.test.ts` "DC-5 overlap matrix", "cancelled and completed bookings free the table", "20 parallel creates → exactly 1 success" (10 runs green; fails without the table lock), reschedule conflict + parallel reschedule; UI inline 409 (`bookings-view.test.tsx`, live run) |
| R-BK-3 | Optional fee, type `ADVANCE` (credited against final bill) vs `CHARGE` (§4.6) | T09 (record), T07 (credit), see Q-001 | Tests — verified T09: `bookings.test.ts` fee validation, "advance credit at checkout" suite (credit, cap at total, empty payments, CHARGE no credit, once only, parallel, void frees it); UI `pos-view.test.tsx` advance tests; live ৳900 − ৳500 = ৳400 |
| R-BK-4 | Status BOOKED→SEATED→COMPLETED or CANCELLED (§4.6) | T09 | Transition tests — verified T09: `bookings.test.ts` "transitions" suite (timestamps, Q-004 / Q-006 fee returned, invalid 409, seat vs cancel race) |
| R-FIN-1 | Filter branch/all + day/week/month relative to date (§4.7) | T10 | API tests — verified T10: `finance.test.ts` boundaries + scope suites, `business-day.test.ts`; UI `finance-view.test.tsx` |
| R-FIN-2 | Asia/Dhaka, configurable cutoff default 4 (§4.7) | T04 (setting), T10 | 12:30 AM boundary test — configurable part verified T04: `branches.test.ts` "/tenant/settings" suite, `cutoff.test.ts`; boundary math verified T10: `finance.test.ts` (12:30 am with cutoff 4 and 0, exactly 04:00:00) |
| R-FIN-3 | Gross paid sales, order count, AOV (§4.7) | T10 | Fixture tests — verified T10: `finance.test.ts` DC-4, average rounding, zero orders, sums beyond 32 bits |
| R-FIN-4 | Payment-method totals (§4.7) | T10 | DC-4 — verified T10: `finance.test.ts` "DC-4"; live recount from raw orders matched |
| R-FIN-5 | Voided/refunded counts+totals, excluded from paid sales (§4.7) | T10 | DC-6 — verified T10: `finance.test.ts` "DC-6" (Q-005 original day) |
| R-FIN-6 | Booking fees split ADVANCE vs CHARGE (§4.7) | T10 | Fixture tests — verified T10: `finance.test.ts` booking-fee tests; Q-006 split on cancel in `bookings.test.ts` |
| R-ES-1 | EdgeStore route handler at `app/api/edgestore/[...edgestore]/route.ts` (§5) | T02 (super-admin), T05 (restaurant-web) | Upload works — restaurant-web verified T05 with real keys (staff photo uploaded, stored, displayed; anonymous upload 401); super-admin logo upload still pending (T02) |
| R-ES-2 | Buckets `tenantLogos`, `staffAvatars` (§5) | T02, T05 | Config review — `staffAvatars` (image ≤ 1 MB) in restaurant-web route (T05) |
| R-ES-3 | Client uploads directly; only URL sent to Express (§5) | T02, T05 | Network inspection / API accepts URL only — staff: `staff.test.ts` rejects non-EdgeStore/http `avatarUrl` (T05) |

## Non-goals (must stay unbuilt)

| ID | Non-goal | Guard |
| --- | --- | --- |
| NG-1 | Online payment gateways | No gateway SDK/deps; T11 dependency audit |
| NG-2 | KDS / waiter handheld ordering | No kitchen/waiter screens; GENERAL is roster-only |
| NG-3 | Inventory, recipes, wastage | No such models |
| NG-4 | Customer delivery/ordering app | No public ordering routes |
| NG-5 | Host-header multi-tenant routing | Tenant via env only; no host parsing |
| NG-6 | SMS/WhatsApp | No messaging deps |

## Done criteria (spec §8) → verification

| ID | Criterion | Task | Verification |
| --- | --- | --- | --- |
| DC-1 | Two restaurant-web instances (different tenant ids) show different logo/name/HQ/slogan | T03, T11 | Run two instances on two ports; Playwright asserts distinct branding — partial T03 (two dev instances, distinct login HTML); Playwright in T11 |
| DC-2 | GENERAL can't log in; COUNTER can't reach finance or another branch | T05, T11 | API + Playwright: 403s — GENERAL part + COUNTER cross-branch verified T05 (`staff.test.ts`, `branches.test.ts` "counter of branch X (HTTP)"); finance part verified T10 (`finance.test.ts`: COUNTER 403); Playwright T11 |
| DC-3 | Editing a menu price leaves past receipts unchanged | T07, T11 | Test: order → patch price → refetch order — verified T07: `orders.test.ts` "DC-3…"; T11 end-to-end |
| DC-4 | CASH+BKASH split reconciles in finance | T10, T11 | Fixture: payments sum equals gross — verified T10 (API + live UI): `finance.test.ts`; Playwright T11 |
| DC-5 | Overlapping booking → 409 | T09, T11 | Sequential + parallel requests — verified T09 (API tests above; live: 10 parallel requests → 1 × 201, 9 × 409); browser smoke T11 |
| DC-6 | Voided orders drop out of paid revenue but stay in void totals | T10, T11 | Fixture test — verified T10 (API): `finance.test.ts`; Playwright T11 |

## Assumptions & open questions touching requirements

See [notes.md](notes.md) (assumptions A-xx) and [question.md](question.md) (Q-xxx). Requirements marked "see Q-001" proceed on the stated default until answered.
