# T06 — Menu items & dining tables

**Status:** NOT STARTED · **Depends on:** T04 · **Size:** M

## Objective
Admin manages the tenant's menu; admin or counter manages each branch's tables.

## Business context
Menu is tenant-wide; price edits must never affect past receipts (enforced in T07 via snapshots). Tables feed bookings (T09).

## Requirements covered
R-MN-1, R-MN-2 (visibility side), R-TB-1.

## Scope
**In:** `MenuItem`, `DiningTable` models, modules, Admin Menu page, Tables management (Admin per branch; Counter for own branch). **Out:** modifiers, variants, photos, per-branch pricing.

## Backend
- Menu: create/patch/toggle; name+category trimmed, `basePrice` integer ≥ 0 minor units; unique `(tenantId, name, category)` soft (409 on exact duplicate); COUNTER `GET` forced to `isActive=true`; categories list endpoint.
- Tables: create `{code,capacity≥1}` unique per branch (409); patch (code, capacity, isActive); no delete; creating on archived branch → 409; COUNTER restricted to own branch.
## Database
`MenuItem`, `DiningTable` per [database.md](../database.md).
## Frontend
- Admin **Menu**: grouped by category, search, "New item" sheet, price input in taka → minor units, active switch (optimistic, with undo toast), "Hidden from POS" badge.
- **Tables**: Admin: branch selector page; Counter: tab "Tables" (setup list only here; timeline arrives T09). Create/edit sheet; inactive tables dimmed.
## Security
Menu writes ADMIN-only; table writes ADMIN or COUNTER-of-that-branch; tenant/branch ownership on every id.
## Implementation steps
Models → services/tests → routes → UI → docs.
## Testing
CRUD, toggle, price integer validation (rejects floats/negatives), counter sees only active items, counter cannot write menu (403), duplicate table code 409 (but same code in another branch OK), counter cross-branch 403, tenant isolation.
## Acceptance criteria
Admin builds a menu with 3 categories and toggles an item off (disappears from counter list); two branches can both own table "T1"; counter creates a table in own branch only.
## Definition of Done
Global DoD.
## Deliverables
Menu + tables modules and UI.
## Completion log
_(empty)_
