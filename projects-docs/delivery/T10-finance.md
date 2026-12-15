# T10 — Branch financial statements

**Status:** NOT STARTED · **Depends on:** T07, T09 · **Size:** M

## Objective
Admin finance summaries by branch (or all) and day/week/month with Asia/Dhaka business-day cutoff.

## Business context
Owners reconcile cash/bKash/Nagad/card with sales. A midnight-to-4 AM sale belongs to the previous business day. Archived branches must remain reportable.

## Requirements covered
R-FIN-1..6, R-BR-2 (historical reports), R-ROLE-2, DC-4, DC-6. Answered: Q-003 Saturday week start; Q-004 cancelled bookings' fees are always returned (excluded from collected); Q-005 void/refund bucketed by original sale day.

## Scope
**In:** `lib/time.ts` business-day math, finance module, Admin Finance + Overview UI. **Out:** exports/PDF, charts beyond the specified, per-staff reports, taxes.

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
_(empty)_
