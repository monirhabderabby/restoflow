# T08 — POS UI & printable receipt

**Status:** DONE · **Depends on:** T07 · **Size:** L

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
**2026-12-22 — DONE.**

**Built (restaurant-web)**
- `features/orders`: `api.ts` (checkout with `Idempotency-Key`, search, get, void, refund), `hooks.ts`, `cart.ts` (pure reducer + totals), `cart-store.tsx` (`useReducer`, `sessionStorage` key `rf_cart_<branchId>`), `payments.ts` (remaining / fill-remaining / confirm rule).
- Components: `pos-view` (New sale), `payment-sheet`, `receipt`, `reason-dialog` (void/refund), `order-receipt-page`, `orders-view` (counter + admin modes), `order-badges` (`OrderStatusBadge`, `PaymentChip`); shared `qty-stepper` (48 px).
- Pages: `/counter` (New sale), `/counter/orders`, `/counter/orders/[id]` (`?sold=1` focuses "New sale"), `/admin/orders`, `/admin/orders/[id]`. Admin nav gains **Orders**; the counter top bar shows the branch name and hides in print.
- `lib/datetime.ts` (`formatDhakaDateTime`, Asia/Dhaka 12 h), `sumMinor` in `lib/money.ts`, `useBranch`; `@media print` block in `globals.css` (80 mm page, only `.receipt-print` printed).

**Backend gap fixed (logged in notes)**
- The T07 list was `GET /branches/:branchId/orders?q=<phone>`: a phone search would put the number in the URL, and pino-http logs URLs (CLAUDE.md: never log phone numbers). The admin also needed a tenant-wide search for Q-005. Replaced by `POST /orders/search` (body filters; COUNTER = own branch, another → 403; ADMIN = one branch or all, read-only; foreign → 404). The old GET now 404s (tested). api.md updated.

**Decisions**
- Cart lines are re-priced from the live menu on every render (the server is still the authority); a line whose item disappeared is flagged "No longer on sale" and blocks Charge.
- One idempotency key per sale attempt: kept on network failure / 409 (retry = same key), renewed when the cart changes. A synchronous ref also blocks a second tap before React re-renders.
- Error handling: `ITEM_INACTIVE`/404 → refetch menu + flag lines; `BRANCH_ARCHIVED` → blocking banner; `PAYMENT_MISMATCH` → toast with the server message; phone 422 → field error; network → "Retry" keeps the key.
- After a sale the cart, category and search reset (Next keeps the page alive between tabs).
- VOID/REFUNDED stamp sits between the details and the items (first version overlapped and hid the receipt no./date; fixed after the print review). design.md updated.
- Admin sees **Refund only** (Q-005); Void/Refund buttons appear only on PAID orders.

**Verification**
- restaurant-web: `npm test` → **102 passed** (23 files) incl. `cart.test.ts`, `payments.test.ts`, `datetime.test.ts`, `money.test.ts` (taka↔poisha), `payment-sheet.test.tsx` (Confirm disabled until remaining 0, fill remaining, labels), `reason-dialog.test.tsx` (reason ≥3 chars), `pos-view.test.tsx` (acceptance sale, double-tap → one POST, network retry reuses the key, ITEM_INACTIVE, archived branch). typecheck, lint and `next build` clean.
- backend: `npm test` → **124 passed**; typecheck, lint, prettier clean.
- Live run (throwaway replica set + API :4010 + restaurant-web :3005, Chrome 1024×768):
  - Switched-off Lassi never shown; header "Spice Route / Gulshan".
  - **Acceptance:** Kacchi ×2, Borhani, Firni = ৳1,100.00 with phone empty, Cash 500 + bKash "Fill remaining" 600 in **10 taps**; Confirm double-tapped → **one** order (GUL-000001); receipt shows snapshot names/prices, both payments, branch, "Served by", Dhaka time; "New sale" focused.
  - Second sale with a phone → GUL-000002; phone search went out as `POST /orders/search` (no phone in any URL).
  - Void with empty reason → "Give a reason (at least 3 characters)."; void → stays listed as Voided, receipt shows the VOID stamp + reason, no more Void/Refund buttons.
  - Cart survives reload; phone width shows the "Cart · n" bottom bar.
  - Admin Orders: both orders, 0 Void buttons, refunded GUL-000001 (REFUNDED stamp).
  - Print: `page.pdf` at 80 mm width → single receipt column, chrome hidden, stamp readable (screenshots + PDFs kept outside the repo).
  - Console: only the expected 401 before login, the fake-logo 403 and the known `generateMetadata` dev warning (T05 discovery).

**Follow-ups**
- T09: bookings tab content and the advance-credit line on receipts (UI already renders `advanceCredit > 0` as "Advance paid").
- T11: Playwright smoke for the acceptance flow (deferred by the task).
