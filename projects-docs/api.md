# Restoflow — API Design

Base path `/api/v1`. JSON only. Auth: httpOnly cookie `rf_token` (or `Authorization: Bearer`). Restaurant-web sends `X-Tenant-Id`. Money is integer minor units. Dates ISO-8601 UTC.

## Conventions

- **Success:** `{ "data": <object|array>, "meta"?: { page, pageSize, total } }`
- **Error:** `{ "error": { "code": "BOOKING_CONFLICT", "message": "…", "details"?: [{ "path": "payments.0.amount", "message": "…" }] } }`
- **Status codes:** 200/201 ok · 400 malformed · 401 unauthenticated/bad credentials · 403 role/branch/tenant violation · 404 not found (or other-tenant) · 409 conflict (booking overlap, duplicates, write conflict) · 422 validation (zod) / business-rule violation · 429 rate limit · 500.
- Error codes: `VALIDATION_ERROR, UNAUTHENTICATED, INVALID_CREDENTIALS, FORBIDDEN, NOT_FOUND, CONFLICT, BOOKING_CONFLICT, BRANCH_ARCHIVED, ITEM_INACTIVE, PAYMENT_MISMATCH, INVALID_TRANSITION, RATE_LIMITED, INTERNAL`.
- Request bodies are `.strict()`; unknown keys → 422.
- Lists: `?page=1&pageSize=20` (max 100) where lists can grow (orders, bookings, staff); small lists (branches, tables, menu categories) unpaged.
- Role legend: **SA** super admin · **AD** admin · **CO** counter (own branch only) · **PUB** public.

## Endpoints

### Auth
| Method & path | Roles | Notes |
| --- | --- | --- |
| `POST /auth/login` `{email,password}` | PUB | Sets cookie; returns `{user:{id,role,email,tenantId,branchId,name}}`. With `X-Tenant-Id`: user must be in that tenant. Without: only SUPER_ADMIN. Generic 401 otherwise. Rate-limited |
| `POST /auth/logout` | any | Clears cookie |
| `GET /auth/me` | any | `{user:{id,role,email,tenantId,branchId,name}}`. Non-SA callers must send `X-Tenant-Id` equal to their tenant on **every** authenticated request (403 otherwise) |

### Tenants (super admin)
| | | |
| --- | --- | --- |
| `GET /tenants` | SA | list with `adminCount` |
| `POST /tenants` `{name,hqAddress,subdomain,logoUrl,slogan?}` | SA | subdomain lower-case slug, unique → 409 |
| `GET /tenants/:id` | SA | includes `adminCount` and `admin:{id,email}\|null` |
| `PATCH /tenants/:id` `{isActive}` | SA | suspend/reactivate (A-10) |
| `POST /tenants/:id/admin` `{email,password}` | SA | creates first ADMIN; 409 if tenant already has one or email taken. Password ≥10 chars, hashed; never returned |
| `GET /tenants/:id/branding` | PUB | `{name,logoUrl,hqAddress,slogan}` only |
| `GET /tenant/settings` | AD, CO (read-only, T09) | `{cutoffHour}` of own tenant (added in T04 for the Settings page; COUNTER reads it to know the business day for bookings) |
| `PATCH /tenant/settings` `{cutoffHour}` | AD | own tenant business-day cutoff (integer 0–23); returns `{cutoffHour}` |

### Branches (AD)
`GET /branches` (AD all; CO own branch only) · `POST /branches` `{name,address,phone?,receiptPrefix}` · `GET /branches/:id` · `PATCH /branches/:id` `{name?,address?,phone?}` · `POST /branches/:id/archive` · `POST /branches/:id/unarchive`. Query `?status=ACTIVE|ARCHIVED|ALL` (default `ALL`, so archived branches stay visible to admin and finance).

Branch DTO: `{id,name,address,phone|null,receiptPrefix,status,archivedAt|null,createdAt,staffCount}` (`staffCount` = active staff currently assigned, T05). Rules (T04): `receiptPrefix` 2–5 letters, upper-cased server-side, **never patchable** (an unknown key, so `PATCH` with it → 422); name unique per tenant **case-insensitively**; duplicates → 409 `CONFLICT` with `details:[{path:'name'|'receiptPrefix'}]` so forms can mark the field; `phone` `""`/`null` clears it on PATCH. Archive/unarchive are idempotent (re-archiving keeps the original `archivedAt`). COUNTER: `GET /branches` returns only their own branch (from their staff profile, T05); `GET /branches/:otherId` → 403; all writes → 403. Other-tenant or malformed id → 404. Services call `assertBranchActive(branch)` → 409 `BRANCH_ARCHIVED` before creating orders/bookings (T07/T09).

### Staff (AD)
`GET /staff?branchId&type&status&page&pageSize` · `POST /staff` `{branchId,type,name,phone?,homeAddress?,designation?,notes?,avatarUrl?, credentials?:{email,password}}` (credentials required iff `type=COUNTER`, forbidden for GENERAL) · `GET /staff/:id` · `PATCH /staff/:id` (profile fields; `type` immutable) · `POST /staff/:id/transfer` `{toBranchId}` · `POST /staff/:id/deactivate|activate` (COUNTER deactivation also blocks login) · `POST /staff/:id/reset-password` `{password}` (COUNTER only).

Rules (T05): every route ADMIN only (COUNTER / SUPER_ADMIN → 403). `status` = `ACTIVE|INACTIVE|ALL` (default `ALL`); paged `meta`. Bodies `.strict()`: `role`, `tenantId`, `userId`, `isActive`, and on PATCH `type`/`branchId` → 422. Credential/type mismatch → 422 with `details[{path:'credentials'}]`; password ≥ 10 chars. Duplicate email (emails are global, A-03) → 409 with `details[{path:'credentials.email'}]`. `branchId`/`toBranchId` of another tenant (or a `branchId` list filter) → 404; archived target → 409 `BRANCH_ARCHIVED`; transfer to the current branch → 422 (`toBranchId`). `avatarUrl` must be an https EdgeStore URL (`EDGESTORE_URL_HOST`). Optional text: `""` omitted on create; `""`/`null` clears on PATCH. Activate/deactivate idempotent. Reset password on GENERAL → 422; it does not end sessions already open.

Staff DTO: `{id,type,name,phone,homeAddress,designation,notes,avatarUrl,isActive,branch:{id,name,status},email|null,canLogIn,createdAt,updatedAt}` — `email` only for COUNTER; never any password data. `GET /staff/:id` adds `transfers:[{id,from:{id,name},to:{id,name},at}]` (newest first).

Auth effect: a COUNTER's `branchId` and `name` (in `ctx` and `/auth/me`) come from its active staff profile on every request, so transfer/deactivation apply immediately. COUNTER without an active profile: login → 401 `INVALID_CREDENTIALS`, existing token → 403.

### Menu
`GET /menu-items?category&active` (AD all; CO active only — server forces `active=true` for CO; unpaged, ordered category → name; `category` matches ignoring case) · `POST /menu-items` `{name,category,basePrice}` AD · `PATCH /menu-items/:id` `{name?,category?,basePrice?,isActive?}` AD — **on/off is this PATCH with `{isActive}`; there is no toggle endpoint** · `GET /menu-items/categories` (AD all; CO only categories with active items).
Rules: `basePrice` integer poisha 0…100,000,000 (floats/negatives → 422); name 2–80, category 1–40, trimmed; same name in the same category ignoring case → 409 `details[{path:'name'}]`; a category typed in another case reuses the existing spelling.

### Tables
`GET /branches/:branchId/tables` (AD; CO own; natural order T2 < T10) · `POST /branches/:branchId/tables` `{code,capacity}` (AD, CO own branch — "admin or counter setup") · `PATCH /tables/:id` `{code?,capacity?,isActive?}` (same branch checks: other tenant 404, CO other branch 403) · no DELETE.
Rules: code trimmed + upper-cased, `^[A-Z0-9][A-Z0-9 -]{0,11}$`; capacity integer 1–50; duplicate code in the branch → 409 `details[{path:'code'}]` (same code in another branch is fine); create on an archived branch → 409 `BRANCH_ARCHIVED` (listing/editing still allowed).

### Orders / POS (CO own branch only — spec §3 gives POS, receipts, void/refund to COUNTER)
| | | |
| --- | --- | --- |
| `POST /branches/:branchId/orders` | CO | Body `{items:[{menuItemId,quantity}], payments:[{method,amount}], customerPhone?, bookingId?}` (`.strict()`: no prices/totals from the client). Optional header `Idempotency-Key` (`[A-Za-z0-9_-]{8,100}`): a replay returns the stored order with **200** (new order 201). Server merges duplicate items, snapshots name + price, totals, numbers. 422 `PAYMENT_MISMATCH` (`details[0].message` "Expected <due>, received <paid>") / `ITEM_INACTIVE` (one detail per item) / `VALIDATION_ERROR`; 404 unknown item or booking; 409 `BRANCH_ARCHIVED`; 409 `CONFLICT` if write-conflict retries run out (resend with the same key) |
| `POST /orders/search` | CO (own branch; another branch → 403), AD (read-only: one branch or all tenant branches) | Body `{branchId?, from?, to?, status?, q?, page=1, pageSize=20 (≤100)}` (`.strict()`). A search is a POST so a phone number never lands in a URL or the request log (T08; it replaced T07's `GET /branches/:branchId/orders`, which is gone). COUNTER without `branchId` = own branch; ADMIN without it = every branch of the tenant; other-tenant `branchId` → 404; SUPER_ADMIN → 403. Newest first, paged (`meta`); `from` inclusive / `to` exclusive (ISO with offset); `q` = receipt no (any case) or part of the phone |
| `GET /orders/:id` | CO (own branch), AD (to refund / view) | full order incl. snapshots and receipt branding data |
| `POST /orders/:id/void` `{reason}` | CO (own branch); AD → 403 | PAID→VOIDED; reason trimmed 3–300; otherwise 409 `INVALID_TRANSITION`; stores reason, actor, time |
| `POST /orders/:id/refund` `{reason}` | CO (own branch), **AD (any branch of tenant, any time)** | PAID→REFUNDED. If the order used a booking advance, the same transaction marks 80 % of the whole advance as returned and 20 % as kept; the advance can't be used again (Q-006) |

Payments: 1–4 entries, each method at most once, integer amount > 0. `customerPhone`: absent/""/null → null; non-phone text → 422. Order JSON: `id, branchId, receiptNo, receiptSeq, status, customerPhone, items[{menuItemId,name,unitPrice,quantity,lineTotal}], payments[{method,amount}], subtotal, total, advanceCredit, bookingId, createdById, createdByName, statusReason, statusChangedAt, statusChangedById, createdAt`, plus `advanceRefund {returned, kept} | null` (T10, Q-006: only for orders that used a booking advance; PAID = what a refund would hand back and keep, REFUNDED = what it did, VOIDED = null); `GET /orders/:id` adds `branch{id,name,address,phone}`. No PUT/PATCH/DELETE on orders.

Receipt view data = `GET /orders/:id` plus public tenant branding and branch name/address (receipt is rendered client-side, print CSS).

### Bookings (CO own branch only; AD / SA → 403, A-08) — implemented T09

| Endpoint | Notes |
| --- | --- |
| `POST /branches/:branchId/bookings` `{tableId, customerName, customerPhone, partySize?, startAt, endAt?, fee?:{type: ADVANCE\|CHARGE, amount}, notes?}` | 201. `.strict()`. Name + phone required (A-07). Times ISO with offset. No `endAt` → +90 min. `endAt > startAt`, ≤ 12 h, start ≥ now − 5 min and ≤ 1 year ahead (A-13) → else 422. Fee type and amount together (amount integer poisha > 0) and sets `fee.collectedAt`. Table must be this branch's (other branch / tenant → 404) and in use (422 `tableId`). Archived branch → 409 `BRANCH_ARCHIVED`. Overlap with a BOOKED/SEATED booking on the table → 409 `BOOKING_CONFLICT`, `message` = `details[0].message` = "Table T4 is booked 22 Dec, 7:00 pm – 8:30 pm" (Dhaka time, `path: startAt`). Touching windows (end == start) are allowed. |
| `GET /branches/:branchId/bookings?date=YYYY-MM-DD&status?&tableId?` | Bookings overlapping that **business day** (cutoff hour, A-15), ordered by start; unpaged (≤ 500). `date` required; unknown params → 422. |
| `GET /bookings/:id` | Booking DTO. Another branch → 403, other tenant → 404. |
| `PATCH /bookings/:id` `{tableId?, customerName?, customerPhone?, partySize?\|null, startAt?, endAt?, notes?\|null}` | Only while `BOOKED` (else 409 `INVALID_TRANSITION`); fee is not editable (unknown key → 422). A new start without an end keeps the length. Moving time/table re-runs the overlap check excluding itself. Archived branch → 409. |
| `POST /bookings/:id/seat` · `/complete` · `/cancel` `{reason}` | `BOOKED→SEATED` (`seatedAt`), `SEATED→COMPLETED` (`completedAt`), `BOOKED→CANCELLED` (`cancelledAt`, `cancelReason` 3–300 chars; any fee gets `returnedAt` = now: a CHARGE goes back in full (Q-004), an ADVANCE minus the 20 % kept (Q-006)). Anything else → 409 `INVALID_TRANSITION`; of two simultaneous transitions one wins. Allowed on archived branches. |

Booking DTO: `id, branchId, tableId, tableCode, customerName, customerPhone, partySize, startAt, endAt, status, fee {type, amount, collectedAt, returnedAt, refund {returned, kept}} | null, notes, createdById, seatedAt, completedAt, cancelledAt, cancelReason, advanceAppliedTo {orderId, receiptNo} | null, createdAt`. `fee.refund` is the recorded split once returned, otherwise the split that would apply now. No DELETE.

**Advance credit at checkout (Q-001, T09):** `POST /branches/:branchId/orders` with `bookingId`: the booking must be this branch's (else 404), `SEATED` (else 422 `bookingId`), with an `ADVANCE` fee not returned (else 422), and not already used by another order that is not VOIDED (else 409 `CONFLICT` "This advance was already used on GUL-000123"). `advanceCredit = min(advance, total)`; payments must equal `total − advanceCredit` and may be **empty when that is 0**. Two checkouts using one advance at once → one 201, one 409. Voiding that order frees the advance; refunding it pays the advance out and uses it up (Q-006).

### Finance (AD only)
`GET /finance/summary?branchId=<id|all>&period=day|week|month&date=YYYY-MM-DD` (implemented T10; defaults `all`, `day`, today's business day; COUNTER / SA → 403; other tenant's branch → 404; bad or unknown parameters → 422) →
```json
{ "data": {
  "range": { "from": "…UTC", "to": "…UTC", "date": "2026-12-22", "label": "22 Dec 2026", "cutoffHour": 4 },
  "branchScope": "all" | "<branchId>",
  "grossPaidSales": 0, "orderCount": 0, "averageOrderValue": 0,
  "paymentTotals": { "CASH": 0, "BKASH": 0, "NAGAD": 0, "CARD": 0 },
  "advanceCreditsApplied": 0,
  "voided":   { "count": 0, "total": 0 },
  "refunded": { "count": 0, "total": 0 },
  "bookingFees": { "ADVANCE": 0, "CHARGE": 0, "total": 0 },
  "perBranch": [ { "branchId": "", "name": "", "status": "ACTIVE", "grossPaidSales": 0, "orderCount": 0 } ]
}}
```
Archived branches remain valid `branchId` values and appear in `perBranch` (one row per tenant branch for `all`, otherwise `[]`). `range.to` is exclusive. `Σ paymentTotals + advanceCreditsApplied = grossPaidSales`. Weeks run Saturday–Friday. Bucketing rules: [database.md](database.md).

## Authorization matrix

| Resource | SA | AD | CO | GENERAL |
| --- | --- | --- | --- | --- |
| Tenants / initial admin | ✔ | ✘ | ✘ | — |
| Branches | ✘ | ✔ | read own | — |
| Staff | ✘ | ✔ | ✘ | — (no login) |
| Menu write | ✘ | ✔ | ✘ | — |
| Menu read | ✘ | all | active only | — |
| Tables | ✘ | ✔ | own branch | — |
| Orders create | ✘ | ✘ | own branch | — |
| Orders read / void | ✘ | ✘ (read-by-id only for refund) | own branch | — |
| Order refund | ✘ | ✔ any branch, no time limit | own branch | — |
| Bookings | ✘ | ✘ | own branch | — |
| Tenant settings (cutoff) | ✘ | read + change | read (T09) | — |
| Finance | ✘ | ✔ | ✘ | — |

> Spec §3 gives POS, bookings and receipts to COUNTER only, so ADMIN gets none of them. **PO decision (Q-005): ADMIN may additionally issue refunds at any time.** Otherwise ADMIN sees sales through finance only. `PATCH /tenant/settings` (cutoff hour) for ADMIN is an assumption (A-04) — spec says "configurable" without naming who configures it.
