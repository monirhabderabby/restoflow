# T10 — Branch financial statements

**Status:** DONE · **Depends on:** T07, T09 · **Size:** M

## Objective
Admin finance summaries by branch (or all) and day/week/month with Asia/Dhaka business-day cutoff.

## Business context
Owners reconcile cash/bKash/Nagad/card with sales. A midnight-to-4 AM sale belongs to the previous business day. Archived branches must remain reportable.

## Requirements covered
R-FIN-1..6, R-BR-2 (historical reports), R-ROLE-2, DC-4, DC-6. Answered: Q-003 Saturday week start; Q-004 cancelled bookings' fees are always returned (excluded from collected); Q-005 void/refund bucketed by original sale day.

## Scope
**In:** `lib/time.ts` business-day math, finance module, Admin Finance + Overview UI. **Out:** exports/PDF, charts beyond the specified, per-staff reports, taxes.

## PO decision to implement here (Q-006)
Booking ADVANCE refund charge (confirmed by the PO): when a guest takes an advance back (booking cancelled, or an order that used the advance is refunded), the restaurant keeps 20 % of the advance and returns 80 % to the guest as money; the advance can never be credited again. See [question.md Q-006](../question.md). Touches `bookings.service` (cancel records returned 80 % / kept 20 %), `orders/advance-credit.ts` (a refunded order no longer frees the advance; voided still does, since that sale never happened), the cancel dialog / booking detail / receipt copy, and finance totals (kept 20 % = collected booking-fee income).

## Backend
- `time.ts`: `businessDayRange(date, cutoffHour)`, `weekRange` (Saturday start default), `monthRange`; all return UTC `[from,to)`; pure + heavily unit-tested.
- `GET /finance/summary` per [api.md](../api.md): validate `branchId` (`all` or tenant branch incl. archived), `period`, `date` (default today's business date). `all` → every tenant branch. Aggregate orders by `createdAt` in range: PAID → gross/count/AOV/paymentTotals; VOIDED & REFUNDED → counts/totals (excluded from gross); bookings with `feeCollectedAt` in range and `feeReturnedAt` null → ADVANCE/CHARGE sums; `perBranch` rows when scope is all. Include `advanceCreditsApplied` informational field so `Σ paymentTotals + advanceCreditsApplied = grossPaidSales` reconciles (Q-001).
- ADMIN only.
## Database
No new models; verify indexes with realistic volume (e.g. 50k orders) via a seed script in T11.
## Frontend
Finance page per [design.md §4](../design.md): period segmented control, date picker, branch select (incl. "All branches" and archived marked), StatCards, stacked payment-method bar + table, void/refund panel, booking fees panel, per-branch table. Overview page reuses today's summary. Use the `dataviz` skill before building the bar. Empty state for no sales.
## Security
ADMIN-only (COUNTER 403); branch ids validated within tenant; no cross-tenant aggregation (tenant branch list is the filter source).
## Implementation steps
time util + tests → aggregation service → route → UI → docs.
## Testing
Fixtures: 12:30 AM order lands in previous day with cutoff 4, and in same day with cutoff 0; boundary exactly at 04:00:00; week & month boundaries; split CASH+BKASH reconciles (DC-4); voided/refunded excluded from gross and counted in void totals (DC-6); AOV rounding & zero orders; fees by type; returned fee excluded; archived branch included; all-branches equals sum of per-branch; tenant isolation; COUNTER 403.
## Acceptance criteria
DC-4 and DC-6 demonstrated; time-boundary tests pass; UI matches API numbers on a seeded dataset.
## Definition of Done
Global DoD.
## Deliverables
Finance module, time lib, Finance UI.
## Completion log
**2026-12-24 — DONE**

**Built**
- Backend: `modules/finance` (`GET /finance/summary`, ADMIN only); `periodWindow` / `businessDateOf` added to the existing `lib/business-day.ts` (instead of a new `lib/time.ts`); index `Booking(branchId, feeCollectedAt)`.
- Q-006: `bookings/advance-refund.ts` (split), `Booking.feeReturnedAmount`; booking cancel and order refund record 80 % returned / 20 % kept; refund settles the booking in the order's transaction; only a void frees the advance.
- restaurant-web: Finance and Overview pages, `StatCard`; refund dialog, cancel dialog, fee chip, booking form help and receipt show the split. Removed the now unused `PlaceholderPage`.

**Decisions**
- A-16: the split applies to the whole advance even if the bill used only part of it.
- All order figures come from one aggregation pass, so a sale landing meanwhile can't make gross and payment totals disagree.

**Verification**
- backend: **177 passed** (153 + 24); typecheck, lint, build clean. restaurant-web: **130 passed** (28 files); typecheck, lint, `next build` clean.
- DC-4: CASH+BKASH split, NAGAD+CARD and advance credits reconcile to gross. DC-6: void and refund through the API leave paid sales and appear in their own totals on the original sale's day.
- Boundaries: 12:30 am with cutoff 4 → previous day, cutoff 0 → same day; 03:59:59.999 vs 04:00:00.000; Sat–Fri week; month edges; year change; leap February.
- Q-006: 80/20 with rounding, CHARGE in full, capped advance, reuse rejected, void frees it, refund racing 5 re-checkouts never reuses the advance.
- Scope: archived included, all = Σ branches, tenant isolation, COUNTER / SA 403, no token 401, other tenant 404, 422s.
- Live (throwaway DB, about 650 seeded orders, production build, Chrome 1399 px and 606 px): day/week/month × all/one branch matched a separate recount from raw orders (6 of 6). A ৳900 sale with a ৳500 advance refunded by the admin: dialog "Hand back ৳800.00 … keeps ৳100.00", receipt shows returned/kept, booking fees show ৳200.00 (two kept shares).

**Follow-ups**
- Existing databases: run `npm run db:push` once for the new index (no data change needed; fees returned earlier count as returned in full).
- T11: finance with 50k orders; Playwright for DC-4 / DC-6.
- ~~Admin sidebar is clipped on wide screens in production builds~~ (existed before T10): fixed 2026-12-24, see notes.md.

**2026-12-24 — follow-up: order refunds removed (Q-007)**
- Removed `POST /orders/:id/refund`, the Refund buttons (counter and admin) and the advance pay-out on order refund. Money goes back only by cancelling a booking (80/20 on advances). Admin Orders is read-only.
- Older `REFUNDED` orders stay searchable, printable and in finance totals; the Refunded row on Finance shows only when there are any.
- backend **176 passed**, restaurant-web **131 passed**; typecheck, lint and `next build` clean.
