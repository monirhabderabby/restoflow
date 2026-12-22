# T07 — POS backend: orders, receipts, void/refund

**Status:** DONE · **Depends on:** T05, T06 · **Size:** L (most financially critical)

## Objective
Server-side checkout with snapshots, split payments, atomic sequential receipt numbers, and void/refund — fully tested before any POS UI.

## Business context
Post-meal counter POS: customer eats, then pays. Receipts are legal-ish records: they must never change after the fact and numbers must never duplicate.

## Requirements covered
R-POS-1..6, R-MN-2 (enforcement), R-ST-4, R-BR-2 (blocking orders), R-ROLE-3, R-BK-3 (advance credit hook per Q-001 default), DC-3.

## Scope
**In:** `Order`, `ReceiptCounter` models; orders module. **Out:** UI (T08), tax/discount (A-01), gateway integrations (NG-1), print rendering.

## Backend
`POST /branches/:branchId/orders` — one `$transaction`:
1. `assertBranchAccess` (COUNTER own branch) + `assertBranchActive`.
2. Zod: `items` 1–100 lines, `quantity` int 1–999, unique `menuItemId` (merge duplicates), `payments` 1–4 entries (≥1), method ∈ enum, amount int > 0, `customerPhone` optional (trimmed; BD-ish pattern lenient; empty string → null; **never blocks**).
3. Load items by ids scoped to tenant; any missing/other-tenant → 404; any `isActive=false` → 422 `ITEM_INACTIVE`.
4. Compute `lineTotal = unitPrice × qty`, `subtotal`, `total = subtotal`.
5. Optional `bookingId`: must be same branch, status `SEATED` or `BOOKED`, with `feeType=ADVANCE` and not returned → `advanceCredit = min(feeAmount, total)`; (T09 may not exist yet — implement behind a repository function that returns null until bookings exist; completed fully when T09 lands; log in T09).
6. Require `Σ payments + advanceCredit == total` else 422 `PAYMENT_MISMATCH` with expected/actual in `details`.
7. Atomically increment `ReceiptCounter` (upsert-then-increment) → `receiptNo = prefix-000001` (6-digit pad, grows past).
8. Insert order with embedded `items` (menuItemId, name, unitPrice, quantity, lineTotal), `payments`, `createdById`, `createdByName` (snapshot of staff name), status `PAID`.
`GET` list (filters from/to/status/q, paginated, newest first) and `GET /orders/:id` (adds branch name/address for receipt). `POST /orders/:id/void|refund {reason}` — COUNTER (own branch) may void or refund; **ADMIN may refund (not void) any order of the tenant at any time, no time limit (Q-005 answer)**. Reason trimmed ≥3 chars; only from `PAID`; stores reason, actor, time; 409 `INVALID_TRANSITION` otherwise. Idempotency: optional `Idempotency-Key` header stored on order (unique per branch) to avoid duplicate orders on double-tap/retry.
## Database
`Order`, `ReceiptCounter` + `type OrderItem/OrderPayment` per [database.md](../database.md). Unique `(branchId, receiptSeq)`; add sparse unique `(branchId, idempotencyKey)`.
## API
Per [api.md](../api.md) Orders. No `PUT/PATCH/DELETE` on orders.
## Frontend
None.
## Security
Server computes all prices (client price fields rejected by `.strict()`); COUNTER limited to own branch for list/read/void/refund (order's branch checked); cross-tenant → 404; ADMIN → 403 on every order route **except** `POST /orders/:id/refund` and the `GET /orders/:id` needed to view the order being refunded (Q-005, A-08 amended).
## Implementation steps
Models → money util → checkout service → receipt counter → void/refund → list/get → idempotency → tests → docs ([api.md](../api.md), [database.md](../database.md) if changed).
## Testing (must all be automated)
Happy path totals; optional phone absent/empty; each payment method; split CASH+BKASH exact; underpay/overpay/zero amount → 422; inactive item 422; archived branch 409; cross-branch 403; **price change after sale leaves order unchanged (DC-3)**; item deactivated later doesn't affect old order; **transfer COUNTER to another branch, old order still shows original branch and creator (R-ST-4)**; receipt numbers: 50 parallel checkouts → 50 unique consecutive numbers; two branches independent sequences; void/refund require reason, only from PAID, terminal; ADMIN refund works on any tenant branch incl. archived and on old orders, ADMIN void → 403, ADMIN create → 403; no DELETE route exists (404/405); idempotency replay returns same order.
## Acceptance criteria
All tests green; DC-3 and R-ST-4 scenarios demonstrated; concurrency test stable across 10 runs.
## Definition of Done
Global DoD.
## Deliverables
Orders module + tests + doc updates.
## Completion log
**2026-12-22 — DONE.**

**Built**
- `Order` (embedded `OrderItem` / `OrderPayment` snapshots) and `ReceiptCounter` models; `Branch.orders` relation.
- `src/lib/money.ts` (`multiplyMinor`, `sumMinor`: safe-integer poisha only).
- `modules/orders`: `POST|GET /branches/:branchId/orders`, `GET /orders/:id` (adds the branch block for the receipt), `POST /orders/:id/void|refund`. No PUT/PATCH/DELETE.
- `modules/orders/advance-credit.ts`: the Q-001 hook. Bookings don't exist yet, so any `bookingId` → 404 "Booking not found"; T09 replaces the body (rules written in the file).
- Tests: `tests/orders.test.ts` (26 tests).

**How checkout works**
1. Guard chain: `authenticate → requireRole('COUNTER') → branchScope → validate`; in the service, `assertBranchAccess`. A replay with a known `Idempotency-Key` returns the stored order (200) before anything else, then `assertBranchActive`.
2. Lines with the same `menuItemId` are merged (merged quantity still ≤ 999). Items are loaded by id **and tenant** (missing/other tenant → 404, switched off → 422 `ITEM_INACTIVE`, naming each item).
3. `lineTotal`, `subtotal`, `total = subtotal` computed server-side; `Σ payments` must equal `total − advanceCredit` → else 422 `PAYMENT_MISMATCH` (`details[0].message = "Expected <due>, received <paid>"`). Nothing is written and no number is used on any failure.
4. The counter document is created once outside the transaction (upsert, a parallel duplicate is ignored); inside one `$transaction` the counter is incremented and the order inserted, so a number is only consumed by a saved order (no gaps). Mongo aborts concurrent transactions on the same counter with a write conflict (P2034); the whole transaction is retried with jittered backoff (up to 60 attempts). If retries ever run out the client gets 409 and can resend with the same key.
5. `createdByName` = the cashier's active StaffProfile name at sale time.

**Decisions (docs updated)**
- `idempotencyKey` is **required** in the schema: the server generates `srv_<uuid>` when the client sends no header. Reason: a Mongo unique index treats every null as equal (T05 lesson) and Prisma can't declare a sparse index, so `@@unique([branchId, idempotencyKey])` with nulls would allow one key-less order per branch. Header format `[A-Za-z0-9_-]{8,100}` (else 422). A replay returns the original order even if the body differs; the key is not returned in the DTO.
- `customerPhone`: absent, `""`, whitespace or `null` → stored `null` (never blocks a sale). Text that isn't a phone at all (e.g. "call me") → 422 so the cashier can fix the typo; the pattern is lenient (`+`, digits, spaces, dashes, brackets, 3–20 chars).
- `payments`: 1–4 entries, **each method at most once**; amounts are integers 1…10,000,000,000 poisha.
- List: `from` inclusive, `to` exclusive (ISO with offset); `q` matches the receipt number (any case) or part of the phone; newest first; `pageSize` ≤ 100.
- Void/refund: atomic `PAID →` transition (`updateMany` filtered by status), so of simultaneous requests exactly one wins (others 409 `INVALID_TRANSITION`). Reason trimmed 3–300. Allowed on archived branches (history). ADMIN → 403 on create/list/void; ADMIN may `GET /orders/:id` and refund any order of the tenant at any age.

**Verification**
- `npm test` → **122 passed** (96 before + 26 new); typecheck, lint, prettier, build clean.
- Required scenarios, each an automated test in `tests/orders.test.ts`: totals + snapshots; phone absent/empty/null; every method; CASH+BKASH split; under/over/zero/negative/float → 422; client price/total/status fields → 422 (`.strict()`); inactive item 422; other-tenant item 404; archived branch 409; cross-branch 403; ADMIN/SUPER_ADMIN create 403; **DC-3** (price, name and switch-off after the sale leave the order unchanged); **R-ST-4** (transfer + rename the cashier: the old order keeps branch Gulshan and the original name; new sales go to Banani as `…-000001`); **50 parallel checkouts → 1…50, unique**; per-branch sequences `GUL-000001/2`, `BAN-000001`, growth past 6 digits (`BAN-1000000`); void/refund reasons, PAID-only, terminal, one-of-three simultaneous voids wins; ADMIN refund on an archived branch and a 2025 order; ADMIN void 403; no DELETE/PATCH/PUT (404); idempotent replay (sequential and 3 parallel requests → one order).
- Concurrency stability: the receipt/idempotency/simultaneous tests ran **10 times in a row, all green** (5–8 s each). Mutation check: with retries disabled, 49 of 50 parallel checkouts failed (409), so the test really exercises write conflicts.
- No UI in this task; no live app run needed.

**Also fixed**
- `tests/global-setup.ts`: `prisma db push` ran via `execSync`, which blocks the event loop while `mongod` (a child of the same process) writes logs; with the two new collections the log pipe filled and the push hung forever. Now runs async (`execFile` + `await`, 120 s timeout). See notes.

**Follow-ups**
- T09: implement `resolveAdvanceCredit`; if an advance covers the whole bill, `payments` (min 1, amount > 0) needs revisiting.
- T08: send an `Idempotency-Key` per checkout attempt; a 409 after retries means "try again with the same key".
