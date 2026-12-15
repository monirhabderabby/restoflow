# T07 — POS backend: orders, receipts, void/refund

**Status:** NOT STARTED · **Depends on:** T05, T06 · **Size:** L (most financially critical)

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
_(empty)_
