# Questions for the Product Owner

Only genuine business ambiguities live here. Technical decisions are made by the architect (see [architecture.md](architecture.md)). **Never overwrite an answer.** When answered, fold the decision into the affected docs and set Status to `ANSWERED – applied`.

Until answered, implementation uses the **Recommended** option, so no work is blocked. Tasks that depend on an answer are noted.

---

## Q-001 — How is an ADVANCE booking fee credited against the final bill?
- **Module:** Bookings ↔ POS ↔ Finance (T07, T09, T10)
- **Context:** Spec: `ADVANCE` is "credited against the final bill", and also "sum of payments must equal `total`". These can conflict: if the guest paid ৳500 in advance and the bill is ৳2000, the counter collects only ৳1500.
- **Why it matters:** Determines checkout payment validation and whether finance double-counts or loses money.
- **Question:** At checkout, should the order link to the booking and record the advance as a credit, so that `payments + advanceCredit = total`?
- **Recommended:** Yes. Order optionally has `bookingId` + `advanceCredit` (≤ booking's ADVANCE fee, ≤ total). `total` stays the full food total; payments cover `total − advanceCredit`. Finance: gross sales = Σ total; payment-method totals = Σ payments; booking fees (ADVANCE) reported separately as collected; the report states `methodTotals + advanceCreditsApplied = grossPaidSales`.
- **Alternatives:** (B) Advance becomes a synthetic payment entry with method `ADVANCE` (adds a fifth method, conflicts with spec's four). (C) Do not link; staff manually types a discounted total (breaks snapshot/total integrity).
- **My answer:** Yes, go with the **Recommended (A)** option. Collect the advance payment during booking, link `bookingId` + `advanceCredit` to the order at checkout, and adjust the remaining payable amount (`payments + advanceCredit = total`).
- **Status:** ANSWERED – applied

## Q-002 — Receipt number scope and format
- **Module:** POS (T07)
- **Context:** "Unique sequential receipt number" doesn't say per branch or per restaurant.
- **Why it matters:** Counters at different branches would contend on one counter if tenant-wide; per-branch numbers need a prefix to stay unique on paper.
- **Question:** Sequence per branch or across the restaurant?
- **Recommended:** Per branch, with a 2–5 letter branch prefix: `GUL-000123`. Never resets; no gaps except from rolled-back transactions (which cannot occur as the counter increments in the order transaction).
- **Alternatives:** Tenant-wide sequence (`000123`).
- **My answer:** Use the **Recommended** option: sequential per branch with a 2–5 letter branch prefix (e.g., `GUL-000123`), never resetting.
- **Status:** ANSWERED – applied

## Q-003 — First day of the week for weekly statements
- **Module:** Finance (T10)
- **Context:** "week relative to a chosen date" is ambiguous on week start.
- **Why it matters:** Changes which orders land in a weekly total.
- **Question:** Which day does a business week start on?
- **Recommended:** Saturday (Bangladesh working-week convention); week = Sat 04:00 → next Sat 04:00.
- **Alternatives:** Monday (ISO), Sunday, or "rolling 7 days ending on chosen date".
- **My answer:** Use the **Recommended** default option: Saturday (Bangladesh working-week convention; Sat 04:00 → next Sat 04:00).
- **Status:** ANSWERED – applied

## Q-004 — What happens to a booking fee when the booking is cancelled?
- **Module:** Bookings / Finance (T09, T10)
- **Context:** Spec has no refund path for fees.
- **Why it matters:** Whether cancelled bookings' fees still count as "collected".
- **Question:** On cancellation, is the fee forfeited (stays collected) or returned?
- **Recommended:** Staff chooses at cancel time: `keepFee` true (default for `CHARGE`) → stays counted; false → fee marked returned (`feeReturnedAt`) and excluded from collected totals. Both recorded; no money movement is processed by the system.
- **Alternatives:** Always keep; always return.
- **My answer:** **Always return** on cancellation. Mark the fee as returned (`feeReturnedAt`), exclude it from collected totals, and refund the customer.
- **Status:** ANSWERED – applied

## Q-005 — Which business day do voided/refunded orders belong to?
- **Module:** Finance (T10)
- **Context:** An order from Monday may be voided on Tuesday.
- **Why it matters:** Determines whether Monday's report changes after the fact.
- **Question:** Report void/refund in the sale's business day or the day the void/refund happened?
- **Recommended:** The original sale's business day (past reports then always show what was sold and later reversed; matches "excluded from net paid sales" within one consistent bucket).
- **Alternatives:** Day of void/refund (cash-drawer view).
- **My answer:** Use the **Recommended** option (report under the original sale's business day). **Additional requirement:** An Admin must be able to issue a refund at any time without time restrictions.
- **Status:** ANSWERED – applied

## Q-006 — What happens to a booking ADVANCE when the guest asks for their money back?
- **Module:** Bookings / POS / Finance (T09 follow-up, T10)
- **Context:** T09 security review: refunding an order that used a booking advance frees the whole advance for reuse, and Q-004 returns the whole fee when a booking is cancelled. Nothing stops a guest from booking with an advance and then taking it all back.
- **Why it matters:** Decides how much of an advance is returned, how much the restaurant keeps, and what finance reports as collected booking fees.
- **Question:** When a guest wants an advance back, is all of it returned?
- **Recommended:** (architect) Free the advance only on void, not on refund.
- **Alternatives:** Keep a percentage as a charge; leave as is.
- **My answer:** "Refund korle 20% charge cost hisebe neya hobe." Only for booking advances (not other payments): "Keo refund caile advance takar upor 20% charge nite hobe. Jate keo advance table book kore refund na cay." Implement together with T10.
- **PO confirmation (2026-12-23):** "Dhoro keo table booking diye cancel/refund caile. Taile 20% ami rakhbo 80% customer er booking money ferot diye dibo simple."
- **Agreed rule:** applies to `ADVANCE` fees only (`CHARGE` and order payments unchanged). Whenever a guest takes a booking advance back — the booking is cancelled, or the order that used the advance is refunded — the restaurant keeps 20 % of the advance as a charge and returns 80 % to the guest as money. The advance is then used up: it can **not** be credited to another sale (reuse after refund is removed). Amends Q-004 for advances. The kept 20 % counts as collected booking-fee income in finance; computed in poisha, rounded half up.
- **Status:** ANSWERED – applied (T10)

## Q-007 — Should the Refund action on paid orders stay?
- **Module:** POS / Orders / Bookings (T07, T08, T10)
- **Context:** Asked in T10 how the 20 % applies when a refunded order used only part of an advance (A-16). The PO answered that guests can get money back only by cancelling a table booking. The spec (§4.5) and Q-005 still give COUNTER and ADMIN a Refund action on paid orders.
- **PO statement (2026-12-24):** "customer refund cabe only for table booking ta cancel korar jonno. ar kono way nai refund cawar."
- **Why it matters:** Read strictly, the Refund action on orders should be removed, which changes the spec and Q-005.
- **Question:** Remove Refund from paid orders (void stays for mistakes), or keep it for staff as a rarely used correction?
- **Recommended:** Confirm before removing, because it reverses Q-005. Until then the action stays as built, and A-16 only matters if staff use it.
- **My answer (2026-12-24):** "ha, paid order theke Refund button ar API soriye dao."
- **Applied:** the Refund button and `POST /orders/:id/refund` are gone for COUNTER and ADMIN. Replaces the admin refund in Q-005 and the order-refund part of Q-006, and narrows spec §3/§4.5 (void stays, with a reason). Orders refunded earlier stay visible and in reports.
- **Status:** ANSWERED – applied
