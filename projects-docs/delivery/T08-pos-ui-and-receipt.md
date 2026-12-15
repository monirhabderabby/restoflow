# T08 — POS UI & printable receipt

**Status:** NOT STARTED · **Depends on:** T07 · **Size:** L

## Objective
Touch-first Counter experience: build a sale, take split payments, show/print the receipt, browse orders, void/refund.

## Business context
Speed at the till is the product. A cashier must finish a typical sale in under ~10 taps and never be blocked by missing optional data (phone).

## Requirements covered
R-POS-1..6 (UI), R-MN-2 (UI), R-ROLE-3.

## Scope
**In:** Counter shell tabs "New sale" and "Orders", receipt screen, print stylesheet. **Out:** bookings/tables tabs content (T09), kitchen features (NG-2).

## Backend
None expected; fix small API gaps discovered (log them in notes).
## Frontend
Follow [design.md §4 Counter](../design.md) exactly:
- **New sale:** category chips, search, item grid (only active items from API), cart (qty stepper, remove, subtotal, 56 px total), optional phone, **Charge** → payment sheet with up to 4 method rows, "Fill remaining", live remaining indicator, confirm disabled until remaining = 0 (mirrors server rule; server remains authority). Send `Idempotency-Key` (uuid per sale attempt). On success → receipt view; "New sale" resets cart. Handle errors: `ITEM_INACTIVE` (refresh menu + highlight line), `PAYMENT_MISMATCH`, `BRANCH_ARCHIVED` (blocking banner), network failure (retry with same key).
- **Receipt view** (`/counter/orders/[id]` and post-sale): logo, tenant name, HQ address, branch name/address, receipt no., timestamp (Asia/Dhaka, 12 h), items (snapshots), payments, total, VOID/REFUNDED stamp with reason; `window.print()` button; `@media print` 80 mm layout.
- **Orders tab:** list + search (receipt no./phone), status filter, row → receipt; Void/Refund dialogs with required reason textarea (min 3 chars), result updates list.
- Cart state in a small zustand-free `useReducer`/context store; persists to `sessionStorage` to survive refresh.
- **Admin refund (Q-005):** in Admin shell add an "Orders" page (search by receipt/phone, branch filter) that opens the receipt and offers only **Refund** (reason required).
## Security
Role-gated routes; no price sent from client; no PII in logs/URLs (phone only in body/search param over POST or short-lived query — prefer body search).
## Implementation steps
Menu fetch + grid → cart store → payment sheet → checkout mutation → receipt → orders list → void/refund → print CSS → states/responsive pass → tests → docs.
## Testing
Unit: cart math, remaining-amount calculation, taka↔poisha conversion. Component: payment sheet disabled/enabled logic, void dialog validation. Manual: print preview 80 mm, 1024×768 tablet layout; Playwright smoke deferred to T11.
## Acceptance criteria
Sell items with CASH+BKASH split with phone empty → receipt shows correct snapshot data; inactive item never appears; void shows stamp and remains listed; double-tap Charge creates one order.
## Definition of Done
Global DoD + screenshots/print preview noted.
## Deliverables
Counter POS UI and receipt.
## Completion log
_(empty)_
