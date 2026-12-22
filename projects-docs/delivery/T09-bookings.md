# T09 — Table bookings

**Status:** DONE · **Depends on:** T06 (and T07 to finish advance credit) · **Size:** M–L

## Objective
Counter staff create/manage phone bookings with overlap protection, optional fee (`ADVANCE`/`CHARGE`), and status transitions; advance credit applies at checkout.

## Business context
Phone bookings reserve a table for a window. Double-booking is the #1 failure mode, so conflict handling must hold under concurrency. `ADVANCE` reduces the amount due at the final bill; `CHARGE` does not.

## Requirements covered
R-BK-1..4, R-BR-2 (blocking), R-ROLE-3, DC-5; completes R-BK-3 credit side with T07 (Q-001 default).

## Scope
**In:** `Booking` model, module, Counter Bookings & Tables-timeline UI, checkout linkage (order `bookingId`/`advanceCredit`). **Out:** SMS/WhatsApp confirmations (NG-6), online booking (NG-4), deposits via gateways (NG-1).

## Backend
- Create: table in branch, active; branch active; `startAt` required, `endAt` optional (default `startAt + 90 min`), `endAt > startAt`, not in the past by more than a small grace (5 min) — configurable constant; name + phone required (A-07).
- **Overlap:** transaction with table-touch lock then `existing.startAt < newEnd && existing.endAt > newStart` over `BOOKED|SEATED` → 409 `BOOKING_CONFLICT` with conflicting window in `details`. Back-to-back (end == start) allowed. Applied also on reschedule (`PATCH`, exclude self, only while `BOOKED`).
- Fee: `{type, amount>0}` both or neither → sets `feeCollectedAt=now`. 
- Transitions: seat (`BOOKED→SEATED`, `seatedAt`), complete (`SEATED→COMPLETED`), cancel (`BOOKED→CANCELLED`, body `{reason}`; per Q-004 answer the fee is **always returned**: set `feeReturnedAt = now` if a fee exists, so it drops out of collected totals; no money movement in-system). Invalid transition → 409 `INVALID_TRANSITION`.
- Complete T07 hook: order creation with `bookingId` validates and computes `advanceCredit`; marks nothing else (booking completion remains explicit).
- List by date/status/table; day timeline data = same list.
## Database
`Booking` + indexes per [database.md](../database.md); `DiningTable.lockVersion`.
## Frontend
Counter **Bookings** tab: date navigator, per-table timeline (design §4), create sheet (table, date/time, optional end, name, phone, party size, fee type + amount, notes), booking detail (seat/complete/cancel, reschedule), 409 shown inline with the conflicting window. In New sale: "Linked booking" picker (SEATED bookings with ADVANCE fee) showing credit line and reduced payable.
## Security
COUNTER own-branch only (ADMIN 403 per A-08; Admin's only order power is refund); booking id ownership via branch; table must belong to the same branch (cross-branch table id → 404).
## Implementation steps
Model → overlap service + concurrency tests → transitions → fees → routes → checkout linkage → UI → docs.
## Testing
Overlap matrix (before/after/inside/enclosing/identical/touching), cancelled & completed don't block, default 90 min, invalid ranges 422, **20 parallel creates for the same slot → exactly 1 success, rest 409**, transitions table, fee validation, archived branch 409, cross-branch 403, reschedule conflict, advance-credit checkout (payments = total − credit; credit capped at total; CHARGE gives no credit).
## Acceptance criteria
DC-5 demonstrated by test and UI; advance credit demonstrated end-to-end.
## Definition of Done
Global DoD.
## Deliverables
Bookings module + UI + checkout linkage.
## Completion log
**2026-12-22 — DONE.**

**Built (backend)**
- `Booking` model (+ `Branch.bookings`, `DiningTable.bookings`); `prisma db push`.
- `modules/bookings`: create, day list, get, reschedule/edit (`PATCH`), seat, complete, cancel. Routes COUNTER-only, guard chain `authenticate → requireRole('COUNTER') → branchScope → validate`.
- `lib/conflict-retry.ts` (moved out of orders; shared) and `lib/business-day.ts` (`businessDayWindow`, ready for T10).
- Q-001 hook finished: `orders/advance-credit.ts` (`resolveAdvanceCredit` + `claimAdvance` inside the checkout transaction). Order `payments` may be empty when the advance covers the bill.
- Tests: `tests/bookings.test.ts` (29 tests).

**Built (restaurant-web)**
- `features/bookings`: `api.ts`, `hooks.ts`, `time.ts` (Dhaka wall clock, business day, form → ISO window, timeline range), `schemas.ts` (form → create/update body).
- Components: `bookings-view` (day navigator, show-cancelled switch, timeline, day list, states), `booking-timeline`, `booking-form-sheet` (create + edit), `booking-detail-sheet` (seat / change / cancel with reason / complete), `booking-badges`.
- `/counter/bookings` now renders the view (was a placeholder).
- New sale: "Advance from booking" picker; cart shows Bill / Advance / **To pay**; payment sheet takes `credit`; confirm allowed with nothing due. Receipt shows "Booking advance −x" and "Balance paid" after the total.

**API gap fixed (logged in notes, A-15)**
- COUNTER could not read the cutoff hour (`GET /tenant/settings` was ADMIN-only), but the bookings view and the POS picker must know which business day "today" is. GET is now ADMIN + COUNTER; PATCH stays ADMIN. Test updated in `branches.test.ts`.

**Decisions (docs updated)**
- Overlap: table-touch lock (`lockVersion` +1) then the overlap query, in one transaction, retried on write conflict (AD-06). Losers always get a real `BOOKING_CONFLICT` naming the taken window in Dhaka time.
- Window rules A-13: start ≥ now − 5 min, ≤ 1 year ahead, length ≤ 12 h. Inactive table → 422; another branch's/tenant's table → 404.
- Reschedule keeps the booking's length when only the start moves; fee is never editable.
- Advance credit A-14: only from a SEATED booking (seated bookings can't be cancelled, so a fee is never both returned and credited); once per booking (re-checked inside the transaction after touching the booking, so two parallel checkouts can't both use it); a voided/refunded order frees it. Credit = min(advance, total).
- Day list = bookings overlapping the business day (A-15), unpaged (≤ 500).
- Cancel always returns the fee (Q-004): `feeReturnedAt = cancelledAt`.

**Verification**
- backend: `npm test` → **153 passed** (124 + 29); typecheck, lint, prettier clean.
- DC-5: "20 parallel creates for one slot → exactly 1 × 201, 19 × 409 BOOKING_CONFLICT" plus the other parallel tests ran **10 times in a row, all green**. Mutation check: without the table lock the same test got **20 × 201** (double bookings), so it really tests the lock.
- Overlap matrix (identical, inside, enclosing, overlapping start/end → 409; before, touching both sides, other table → 201); cancelled/completed free the table, seated blocks; transitions incl. A-05 and a seat-vs-cancel race; fee rules; archived 409; roles (ADMIN/SA 403, other branch 403, other tenant 404, cross-branch table 404, no DELETE); advance credit end to end (credit, cap, empty payments, CHARGE/BOOKED rejected, once only, parallel → 201 + 409, void frees it, other branch 404); `businessDayWindow` unit test.
- restaurant-web: `npm test` → **122 passed** (26 files) incl. `time.test.ts`, `schemas.test.ts`, `bookings-view.test.tsx` (timeline + list, seat, cancel reason ≥ 3 chars, inline 409 with the exact POST body, archived, no tables), `pos-view.test.tsx` (advance comes off the bill and `bookingId` is sent; advance > bill → no payments). typecheck, lint, `next build` clean.
- Live run (throwaway replica set + API :4010 + restaurant-web :3005, Chrome 1024×768 and 390×844):
  - Created T2 9:00–10:30 pm with a ৳500 advance via New booking (default 90 min).
  - Second booking on T2 at 9:30 pm → inline "Table T2 is booked 22 Dec, 9:00 pm – 10:30 pm"; switching to T3 saved it.
  - Tapping the free T4 10:00 pm slot opened the form prefilled with T4 / 22:00; saved with a ৳200 charge.
  - Cancel with empty reason → "Give a reason (at least 3 characters)."; cancelled block hidden, shown struck with "Show cancelled".
  - Seated Karim; 10 parallel API creates for one slot → 1 × 201, 9 × 409.
  - New sale: Kacchi ×2 = ৳900, picked "T2 · Karim Uddin · ৳500.00" → To pay ৳400, sheet "Bill ৳900.00 − advance ৳500.00 = ৳400.00 to pay", Cash 400 → receipt GUL-000001 "Total ৳900.00 · Booking advance −৳500.00 · Balance paid ৳400.00".
  - Booking detail links "Advance used GUL-000001"; reusing the advance via the API → 409 "This advance was already used on GUL-000001"; Complete worked.
  - Next day shows the single race booking; admin `GET …/bookings` → 403.
  - Console: only the expected 401 before login, fake-logo 403, the 409 from the conflict check and the known `generateMetadata` dev warning (T05 discovery).
- Fixed during the live run: the receipt listed the advance above the total (read as wrong arithmetic); timeline block times were cut off (now "9:00–10:30 pm"); on phones the sticky table column scrolled away (grid needed `w-max`, see notes); the timeline now opens at "now" or the first booking.

**Follow-ups**
- T10: booking fees bucket by `feeCollectedAt` and exclude returned fees; `businessDayWindow` is ready; advance credits applied = Σ `Order.advanceCredit` (PAID).
- T11: Playwright smoke for DC-5 in the browser.
