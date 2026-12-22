# T06 — Menu items & dining tables

**Status:** DONE · **Depends on:** T04 · **Size:** M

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
**2026-12-22 — DONE.**

**Built**
- backend: `MenuItem`, `DiningTable` models (+ `Tenant.menuItems`, `Branch.tables`); `modules/menu` (`GET /menu-items`, `GET /menu-items/categories`, `POST`, `PATCH /:id`) and `modules/tables` (`GET|POST /branches/:branchId/tables`, `PATCH /tables/:id`, no DELETE). Tests: `tests/menu.test.ts`, `tests/tables.test.ts`, shared login fixtures in `tests/helpers/session.ts`.
- restaurant-web: `lib/money.ts` (`formatMoney`, string-based `parseTaka`, `toTakaInput`) + `MoneyText`; `components/ui/switch.tsx` (Base UI); `features/menu` (grouped list, search, item sheet with taka price, optimistic switch + Undo toast, "Hidden from POS" badge); `features/tables` (Admin `/admin/tables` with branch select + `?branchId=`, new **Tables** nav item; Counter **Tables** tab = own branch; create/edit sheet with "In use" switch; inactive tables dimmed + "Inactive" badge; archived branch → New table disabled with a note).

**Decisions (docs updated)**
- On/off is `PATCH /menu-items/:id {isActive}`; no separate toggle endpoint (api.md had both as options).
- Menu name uniqueness is soft: same name in the same category, ignoring case → 409 `details[{path:'name'}]`. Categories are canonicalised: typing "rice" when "Rice" exists stores "Rice".
- `GET /menu-items` is unpaged (whole menu; POS needs it all). COUNTER is forced to active items and only sees categories that have active items.
- Table codes are trimmed + upper-cased (`T1` = `t1`), 1–12 of `A-Z 0-9 space -`; capacity 1–50. Unique per branch → 409 `details[{path:'code'}]`. Creating on an archived branch → 409 `BRANCH_ARCHIVED`; its tables stay readable/editable.
- `PATCH /tables/:id` loads the table's branch and applies the same checks as `branchScope` (other tenant 404, other branch for COUNTER 403).
- Prices up to 100,000,000 poisha (৳1,000,000).

**Verification**
- backend: `npm test` → **96 passed** (79 before + 17 new); typecheck + lint clean. Mutation check: removing the COUNTER active filter and the archived-branch check each made the matching test fail (then restored).
- restaurant-web: `npm test` → **81 passed** (56 + 25 new: `money.test.ts`, `menu/schemas.test.ts`, `tables/schemas.test.ts`, `menu-view.test.tsx`, `tables-view.test.tsx`); typecheck, lint, `next build` clean.
- Live run (throwaway Mongo replica set + API :4010 + `next dev` :3005, Chrome via playwright-core):
  - **AC1** Admin added 4 items in 3 categories (Desserts 1 · Drinks 1 · Rice 2; "rice" merged into "Rice"; ৳180.50 shown); duplicate "borhani" in Drinks → field error; switched Borhani off → "Hidden from POS" + toast, Undo restored it, off again. Admin API list: `Firni, Borhani(off), Kacchi Biryani, Plain Polao`; **counter** list: `Firni, Kacchi Biryani, Plain Polao`, categories `Desserts, Rice`; counter `POST /menu-items` → 403.
  - **AC2** Gulshan T1 (typed `t1`) and Banani T1 both created; a second T1 in Banani → "This branch already has a table with this code".
  - **AC3** Counter (Gulshan) Tables tab listed T1 and created T2; counter `POST /branches/<Banani>/tables` → 403 FORBIDDEN.
  - Banani archived → admin Tables shows the archived note and New table disabled; Banani T1 switched off shows dimmed + "Inactive".
  - Console: only the known `generateMetadata()` dev warning (T03), 403s for the fake test logo URL, and the deliberate 409s.

**Not done / follow-ups**
- Bookings timeline on the counter Tables tab is T09. POS enforcement of inactive items (`ITEM_INACTIVE`) is T07.
