# T09 — Table bookings

**Status:** NOT STARTED · **Depends on:** T06 (and T07 to finish advance credit) · **Size:** M–L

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
_(empty)_
