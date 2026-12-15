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
| `GET /tenant/settings` | AD | `{cutoffHour}` of own tenant (added in T04 for the Settings page) |
| `PATCH /tenant/settings` `{cutoffHour}` | AD | own tenant business-day cutoff (integer 0–23); returns `{cutoffHour}` |

### Branches (AD)
`GET /branches` (AD all; CO own branch only) · `POST /branches` `{name,address,phone?,receiptPrefix}` · `GET /branches/:id` · `PATCH /branches/:id` `{name?,address?,phone?}` · `POST /branches/:id/archive` · `POST /branches/:id/unarchive`. Query `?status=ACTIVE|ARCHIVED|ALL` (default `ALL`, so archived branches stay visible to admin and finance).

Branch DTO: `{id,name,address,phone|null,receiptPrefix,status,archivedAt|null,createdAt}`. Rules (T04): `receiptPrefix` 2–5 letters, upper-cased server-side, **never patchable** (an unknown key, so `PATCH` with it → 422); name unique per tenant **case-insensitively**; duplicates → 409 `CONFLICT` with `details:[{path:'name'|'receiptPrefix'}]` so forms can mark the field; `phone` `""`/`null` clears it on PATCH. Archive/unarchive are idempotent (re-archiving keeps the original `archivedAt`). COUNTER: `GET /branches` returns only their own branch (`[]` until T05 assigns one); `GET /branches/:otherId` → 403; all writes → 403. Other-tenant or malformed id → 404. Services call `assertBranchActive(branch)` → 409 `BRANCH_ARCHIVED` before creating orders/bookings (T07/T09).

### Staff (AD)
`GET /staff?branchId&type&page` · `POST /staff` `{branchId,type,name,phone?,homeAddress?,designation?,notes?,avatarUrl?, credentials?:{email,password}}` (credentials required iff `type=COUNTER`, forbidden for GENERAL) · `GET /staff/:id` · `PATCH /staff/:id` (profile fields; `type` immutable) · `POST /staff/:id/transfer` `{toBranchId}` · `POST /staff/:id/deactivate|activate` (COUNTER deactivation also blocks login) · `POST /staff/:id/reset-password` `{password}` (COUNTER only).

### Menu
`GET /menu-items?category&active` (AD all; CO active only — server forces `active=true` for CO) · `POST /menu-items` `{name,category,basePrice}` AD · `PATCH /menu-items/:id` AD · `POST /menu-items/:id/toggle` AD (or PATCH `{isActive}`) · `GET /menu-items/categories`.

### Tables
`GET /branches/:branchId/tables` (AD; CO own) · `POST /branches/:branchId/tables` `{code,capacity}` (AD, CO own branch — "admin or counter setup") · `PATCH /tables/:id` `{code?,capacity?,isActive?}` · no DELETE. Duplicate code → 409.

### Orders / POS (CO own branch only — spec §3 gives POS, receipts, void/refund to COUNTER)
| | | |
| --- | --- | --- |
| `POST /branches/:branchId/orders` | CO | Body `{items:[{menuItemId,quantity}], payments:[{method,amount}], customerPhone?, bookingId?}`. Server snapshots, totals, numbers. 422 `PAYMENT_MISMATCH`/`ITEM_INACTIVE`; 409 `BRANCH_ARCHIVED` |
| `GET /branches/:branchId/orders?from&to&status&q&page` | CO | `q` = receipt no / phone |
| `GET /orders/:id` | CO (own branch), AD (to refund / view) | full order incl. snapshots and receipt branding data |
| `POST /orders/:id/void` `{reason}` | CO (own branch) | PAID→VOIDED |
| `POST /orders/:id/refund` `{reason}` | CO (own branch), **AD (any branch of tenant, any time)** | PAID→REFUNDED |

Receipt view data = `GET /orders/:id` plus public tenant branding and branch name/address (receipt is rendered client-side, print CSS).

### Bookings (CO own branch only)
`POST /branches/:branchId/bookings` `{tableId,customerName,customerPhone,partySize?,startAt,endAt?,fee?:{type,amount},notes?}` · `GET /branches/:branchId/bookings?date&status&tableId` · `PATCH /bookings/:id` (reschedule/table/notes; re-checks overlap; only while `BOOKED`) · `POST /bookings/:id/seat` · `POST /bookings/:id/complete` · `POST /bookings/:id/cancel` `{reason}` · `GET /bookings/:id`.

### Finance (AD only)
`GET /finance/summary?branchId=<id|all>&period=day|week|month&date=YYYY-MM-DD` →
```json
{ "data": {
  "range": { "from": "…UTC", "to": "…UTC", "label": "…", "cutoffHour": 4 },
  "branchScope": "all" | "<branchId>",
  "grossPaidSales": 0, "orderCount": 0, "averageOrderValue": 0,
  "paymentTotals": { "CASH": 0, "BKASH": 0, "NAGAD": 0, "CARD": 0 },
  "voided":   { "count": 0, "total": 0 },
  "refunded": { "count": 0, "total": 0 },
  "bookingFees": { "ADVANCE": 0, "CHARGE": 0, "total": 0 },
  "perBranch": [ { "branchId": "", "name": "", "grossPaidSales": 0, "orderCount": 0 } ]
}}
```
Archived branches remain valid `branchId` values.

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
| Finance | ✘ | ✔ | ✘ | — |

> Spec §3 gives POS, bookings and receipts to COUNTER only, so ADMIN gets none of them. **PO decision (Q-005): ADMIN may additionally issue refunds at any time.** Otherwise ADMIN sees sales through finance only. `PATCH /tenant/settings` (cutoff hour) for ADMIN is an assumption (A-04) — spec says "configurable" without naming who configures it.
