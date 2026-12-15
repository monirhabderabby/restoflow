# Restoflow — Project Requirements

> Saved verbatim from the planning-session attachment (original file was not on disk). **Primary source of truth.** Note: the stack section's paths (`apps/*`, `services/api`) are superseded by the mandatory root layout `super-admin/`, `restaurant-web/`, `backend/` (see [architecture.md](architecture.md)).

Practice-grade restaurant management SaaS. Designed so Claude Code can implement end-to-end without guessing business rules.

## 1. Stack & Repo Shape

* **Frontend:** Next.js (App Router), shadcn/ui, Tailwind CSS
* **Backend:** Express.js
* **Database:** Prisma + MongoDB *(agent designs the schema from this spec)*
* **File storage:** EdgeStore (tenant logos, staff avatars)
* **Apps:**
  * `apps/super-admin` — tenant provisioning
  * `apps/restaurant-web` — shared restaurant dashboard, deployed once per restaurant with `NEXT_PUBLIC_TENANT_ID` and `NEXT_PUBLIC_APP_DOMAIN` (e.g., `kacchibhai.restoflow.app`)
  * `services/api` — Express API

## 2. Tenancy Model

* One shared MongoDB database.
* Each restaurant deployment reads `NEXT_PUBLIC_TENANT_ID` from `.env`, loads branding (logo, name, HQ address, slogan) on boot, and passes that tenant context to the API.
* Do not force `tenantId` onto every child document; keep it on tenant-owned roots (branches, users, menu) and derive scope from the branch or user.
* Super Admin has no tenant.

## 3. Roles & Permissions

| Role | Can log in | Allowed actions |
| --- | --- | --- |
| `SUPER_ADMIN` | Yes | Create/list tenants, create each tenant's first `ADMIN` |
| `ADMIN` | Yes | Manage branches, staff (`COUNTER` and `GENERAL`), staff profiles, menu items, and view branch financial statements |
| `COUNTER` | Yes | Assigned branch only: table bookings, post-meal counter POS, receipts, void/refund |
| `GENERAL` | No | Roster and profile record only (waiter, chef, cleaner) |

Reject unauthorized role or cross-branch actions with `403`.

## 4. Functional Requirements

### 4.1 Super Admin Dashboard
* Create a restaurant tenant:
  * Required: `logo` (EdgeStore upload), `name`, `hqAddress`, `subdomain` (e.g., `kacchibhai.restoflow.app`)
  * Optional: `slogan`
* Create the initial `ADMIN` login for a tenant (email + password, hashed server-side; do not store or return plaintext).

### 4.2 Branches (Restaurant Admin)
* Create and edit branches.
* Archive a branch instead of hard-deleting it. Archived branches cannot take new orders or bookings, but remain selectable in historical financial reports.

### 4.3 Staff & Profile Management (Restaurant Admin)
* Create staff assigned to a branch with type `COUNTER` or `GENERAL`.
* `COUNTER` requires login credentials; `GENERAL` creates no user account.
* Edit profile fields: avatar image (EdgeStore), name, phone, home address, and basic notes/designation.
* Transferring a staff member to another branch must not rewrite who handled past orders.

### 4.4 Menu (Restaurant Admin)
* Create, edit, and toggle availability (`isActive`) for menu items (name, category, base price).
* Counter POS can only select active items.

### 4.5 Post-Meal Counter POS (Counter Staff)
* Flow: customer finishes eating, comes to counter, staff picks items + quantities, system computes subtotal and total.
* `customerPhone` is optional — never block checkout if empty.
* Support one or more payment entries per order (`CASH`, `BKASH`, `NAGAD`, `CARD`) so split payments work. Sum of payments must equal `total`.
* Snapshot item name and unit price onto the order at checkout so later menu edits never alter old receipts.
* Generate a unique sequential receipt number and a printable receipt view (restaurant logo, name, HQ address, branch, items, payments, timestamp).
* Never hard-delete orders. Support marking an order `VOIDED` or `REFUNDED` with a required reason.

### 4.6 Table Management & Bookings (Counter Staff)
* Admin or counter setup maintains tables per branch (unique code per branch, capacity).
* Create phone bookings with `startAt` and `endAt` (default 90 minutes if staff only picks a start time).
* Block overlapping active bookings on the same table (`existing.startAt < newEnd && existing.endAt > newStart`).
* Optional manual fee with explicit type:
  * `ADVANCE` — credited against the final bill
  * `CHARGE` — standalone booking fee, not deducted from food total
* Status transitions: `BOOKED` -> `SEATED` -> `COMPLETED`, or `CANCELLED`.

### 4.7 Financial Statements (Restaurant Admin)
* Filter by branch (single branch or all branches) and period: `day`, `week`, `month` relative to a chosen date.
* Timezone: `Asia/Dhaka` with a configurable business-day cutoff hour (default `4`, so a 12:30 AM sale belongs to the previous business day).
* Return:
  * Gross paid sales, order count, average order value
  * Payment-method totals (`CASH`, `BKASH`, `NAGAD`, `CARD`)
  * Voided and refunded counts and totals (excluded from net paid sales)
  * Booking fees collected, split by `ADVANCE` vs `CHARGE`

## 5. EdgeStore Contract

* Route handler lives in Next.js (`app/api/edgestore/[...edgestore]/route.ts`).
* Buckets: `tenantLogos` and `staffAvatars`.
* Client uploads directly to EdgeStore and sends only the returned URL to Express.

## 6. Non-Goals (Do Not Build)

* Online payment gateways (bKash/SSLCommerz APIs)
* Kitchen Display System (KDS) or waiter handheld ordering
* Inventory, recipes, or wastage tracking
* Customer-facing delivery/ordering app
* Host-header multi-tenant routing (`.env` per deployment is intentional)
* SMS or WhatsApp gateway integration

## 7. Build Order for Claude Code

1. Auth (JWT + hashed passwords) and role guard middleware.
2. Super Admin tenant + initial `ADMIN` endpoints and UI.
3. Tenant branding boot in `apps/restaurant-web` from `NEXT_PUBLIC_TENANT_ID`.
4. Branches (with archive) + Staff (`COUNTER` / `GENERAL`) + EdgeStore avatar/logo uploads.
5. Menu items + branch dining tables.
6. Counter POS (item/price snapshots, split payments, receipt view, void/refund).
7. Table bookings (overlap check, `ADVANCE` vs `CHARGE` fee).
8. Branch finance aggregation (`day` / `week` / `month`, `Asia/Dhaka` + cutoff hour).

## 8. Done Criteria

* Two `apps/restaurant-web` instances with different `NEXT_PUBLIC_TENANT_ID` values show different logos, names, HQ addresses, and slogans.
* `GENERAL` staff cannot log in; `COUNTER` staff cannot access Admin finance or another branch.
* Editing a menu item's price leaves past receipts unchanged.
* Split payment (`CASH` + `BKASH`) reconciles cleanly in the branch financial statement.
* Double-booking the same table for an overlapping window returns `409`.
* Voided orders drop out of paid revenue while remaining visible in void totals.
