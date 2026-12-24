# Restoflow — Database Design (Prisma + MongoDB)

Planned schema. The real file lives at `backend/prisma/schema.prisma` (created in task T01+). If implementation diverges, update **this file** in the same change.

Conventions: ids `String @id @default(auto()) @map("_id") @db.ObjectId`; money = `Int` minor units (poisha); timestamps UTC; `createdAt/updatedAt` on every model; no hard deletes on `Order`, `Booking`, `Branch`, `StaffProfile`, `MenuItem` (use status/isActive).

## Draft schema

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "mongodb"; url = env("DATABASE_URL") }

enum Role          { SUPER_ADMIN ADMIN COUNTER }          // GENERAL has no User row
enum StaffType     { COUNTER GENERAL }
enum BranchStatus  { ACTIVE ARCHIVED }
enum OrderStatus   { PAID VOIDED REFUNDED }
enum PaymentMethod { CASH BKASH NAGAD CARD }
enum BookingStatus { BOOKED SEATED COMPLETED CANCELLED }
enum BookingFeeType{ ADVANCE CHARGE }

model Tenant {
  id         String   @id @default(auto()) @map("_id") @db.ObjectId
  name       String
  subdomain  String   @unique
  logoUrl    String
  hqAddress  String
  slogan     String?
  cutoffHour Int      @default(4)          // business-day cutoff, 0-23
  isActive   Boolean  @default(true)
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  users      User[]
  branches   Branch[]
  menuItems  MenuItem[]
  staff      StaffProfile[]
}

model User {
  id           String   @id @default(auto()) @map("_id") @db.ObjectId
  tenantId     String?  @db.ObjectId        // null only for SUPER_ADMIN
  role         Role
  email        String   @unique             // stored lower-case
  passwordHash String
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  tenant       Tenant?  @relation(fields: [tenantId], references: [id])
  staff        StaffProfile[]                 // at most one (COUNTER only); see StaffProfile.userId (T05)
  @@index([tenantId, role])
}

// Implemented in T04 without the staff/tables/orders/bookings back-relations; each later task adds its own (`staff` added in T05).
model Branch {
  id            String       @id @default(auto()) @map("_id") @db.ObjectId
  tenantId      String       @db.ObjectId
  name          String
  address       String
  phone         String?
  receiptPrefix String                       // e.g. "GUL"; immutable (never patchable, T04)
  status        BranchStatus @default(ACTIVE)
  archivedAt    DateTime?
  createdAt     DateTime     @default(now())
  updatedAt     DateTime     @updatedAt
  tenant        Tenant       @relation(fields: [tenantId], references: [id])
  staff         StaffProfile[]
  tables        DiningTable[]
  orders        Order[]
  bookings      Booking[]
  @@unique([tenantId, name])
  @@unique([tenantId, receiptPrefix])
}

model StaffProfile {
  id          String    @id @default(auto()) @map("_id") @db.ObjectId
  tenantId    String    @db.ObjectId
  branchId    String    @db.ObjectId          // CURRENT branch; history in StaffTransfer
  type        StaffType
  name        String
  phone       String?
  homeAddress String?
  designation String?                          // waiter / chef / cleaner / cashier ...
  notes       String?
  avatarUrl   String?
  isActive    Boolean   @default(true)
  userId      String?   @db.ObjectId           // set only for COUNTER. NOT @unique: Mongo unique indexes treat every null as equal (would allow one GENERAL in the whole DB) — T05
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  tenant      Tenant    @relation(fields: [tenantId], references: [id])
  branch      Branch    @relation(fields: [branchId], references: [id])
  user        User?     @relation(fields: [userId], references: [id])
  transfers   StaffTransfer[]
  @@index([tenantId, branchId])
  @@index([userId])
}

model StaffTransfer {
  id           String   @id @default(auto()) @map("_id") @db.ObjectId
  staffId      String   @db.ObjectId
  fromBranchId String   @db.ObjectId
  toBranchId   String   @db.ObjectId
  byUserId     String   @db.ObjectId
  at           DateTime @default(now())
  staff        StaffProfile @relation(fields: [staffId], references: [id])
  @@index([staffId])
}

model MenuItem {
  id        String   @id @default(auto()) @map("_id") @db.ObjectId
  tenantId  String   @db.ObjectId
  name      String
  category  String
  basePrice Int                                 // minor units, 0..100,000,000
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  tenant    Tenant   @relation(fields: [tenantId], references: [id])
  @@index([tenantId, isActive, category])
}
// Name uniqueness per (tenant, category) is soft (service-level, case-insensitive, 409), not an index.
// NOTE: orders reference menuItemId inside embedded OrderItem WITHOUT a relation,
// so menu edits/deactivation can never touch order data.

model DiningTable {
  id          String  @id @default(auto()) @map("_id") @db.ObjectId
  branchId    String  @db.ObjectId
  code        String                            // trimmed + upper-cased ("t1" = "T1")
  capacity    Int
  isActive    Boolean @default(true)
  lockVersion Int     @default(0)               // bumped to serialise booking writes
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  branch      Branch  @relation(fields: [branchId], references: [id])
  bookings    Booking[]
  @@unique([branchId, code])
}

type OrderItem { menuItemId String @db.ObjectId  name String  unitPrice Int  quantity Int  lineTotal Int }
type OrderPayment { method PaymentMethod  amount Int }

model Order {
  id              String      @id @default(auto()) @map("_id") @db.ObjectId
  branchId        String      @db.ObjectId       // branch where sale happened; never rewritten
  receiptSeq      Int
  receiptNo       String                          // "<prefix>-000123"
  status          OrderStatus @default(PAID)
  customerPhone   String?
  items           OrderItem[]
  subtotal        Int
  total           Int                              // == subtotal in v1 (no tax/discount)
  advanceCredit   Int         @default(0)          // see Q-001
  bookingId       String?     @db.ObjectId
  idempotencyKey  String                           // client retry guard; server generates srv_<uuid> when absent
                                                   // (required: a Mongo unique index treats all nulls as equal)
  payments        OrderPayment[]
  createdById     String      @db.ObjectId
  createdByName   String                           // snapshot
  statusReason    String?
  statusChangedAt DateTime?
  statusChangedById String?   @db.ObjectId
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt
  branch          Branch      @relation(fields: [branchId], references: [id])
  @@unique([branchId, receiptSeq])
  @@unique([branchId, idempotencyKey])
  @@index([branchId, createdAt])
  @@index([branchId, status, createdAt])
}

model ReceiptCounter {
  id       String @id @default(auto()) @map("_id") @db.ObjectId
  branchId String @unique @db.ObjectId
  seq      Int    @default(0)                      // last number issued; created once per branch, incremented inside the checkout transaction
}

model Booking {
  id            String        @id @default(auto()) @map("_id") @db.ObjectId
  branchId      String        @db.ObjectId
  tableId       String        @db.ObjectId
  customerName  String
  customerPhone String
  partySize     Int?
  startAt       DateTime
  endAt         DateTime
  status        BookingStatus @default(BOOKED)
  feeType       BookingFeeType?
  feeAmount     Int?                               // both set or both null
  feeCollectedAt DateTime?
  feeReturnedAt DateTime?                          // fee given back: cancel, or refund of the order that used it
  feeReturnedAmount Int?                           // Q-006: poisha handed back (80 % of ADVANCE, all of CHARGE); null = all (pre-T10 rows)
  notes         String?
  createdById   String        @db.ObjectId
  seatedAt      DateTime?
  completedAt   DateTime?
  cancelledAt   DateTime?
  cancelReason  String?
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
  branch        Branch        @relation(fields: [branchId], references: [id])
  table         DiningTable   @relation(fields: [tableId], references: [id])
  @@index([tableId, startAt, endAt])
  @@index([branchId, startAt])
  @@index([branchId, feeCollectedAt])
  @@index([branchId, feeCollectedAt])
}
```

## Integrity rules (service-enforced; DB can't)

| Rule | Where |
| --- | --- |
| `COUNTER` staff ⇔ has `userId`; `GENERAL` ⇒ `userId = null`; one profile per COUNTER user (User + profile created in one transaction; no unique index, see above) | staff.service |
| `StaffProfile.type` immutable; branch changes only via transfer (conditional update + `StaffTransfer` row in one transaction) | staff.service |
| COUNTER usable only with an active profile in its own tenant (login 401, requests 403); deactivation flips `User.isActive` and profile together | auth.service / staff.service |
| `User.tenantId` null ⇔ role `SUPER_ADMIN` | auth/tenants.service |
| One initial ADMIN per tenant via super-admin endpoint; more ADMINs not in scope | tenants.service |
| `sum(payments.amount) + advanceCredit == total`, each amount > 0, ≥1 payment unless total−credit = 0 | orders.service |
| Order status transitions: `PAID → VOIDED` or `PAID → REFUNDED` only; reason required (≥3 chars) | orders.service |
| Booking transitions: `BOOKED→SEATED→COMPLETED`, `BOOKED→CANCELLED`, `SEATED→CANCELLED` forbidden (decision A-05) | bookings.service |
| `endAt > startAt`; default `endAt = startAt + 90 min` | bookings.service |
| Overlap among `BOOKED`/`SEATED` on same table | bookings.service (see architecture §5.3) |
| Booking window: start ≥ now − 5 min, ≤ 1 year ahead; length ≤ 12 h (A-13) | bookings.service |
| Booking advance credited at most once: booking `SEATED`, fee `ADVANCE` not returned, no other order with that `bookingId` that is not VOIDED; checked again inside the checkout transaction after touching the booking (A-14) | orders/advance-credit.ts |
| Giving a fee back sets `feeReturnedAt` + `feeReturnedAmount`: on cancel (Q-004), and for an advance when the order that used it is refunded (same transaction as the order). `CHARGE` → all; `ADVANCE` → amount − 20 % (kept part rounded half up, Q-006). The kept part is always `feeAmount − feeReturnedAmount` | bookings/advance-refund.ts, orders/advance-credit.ts |
| `feeType` and `feeAmount` both or neither; amount > 0 | bookings.service |
| Archived branch: no new orders/bookings; reads allowed | orders/bookings.service |
| Tables/menu referenced by active orders/bookings are deactivated, never deleted | tables/menu.service |
| `receiptPrefix` 2–5 uppercase letters, unique per tenant, immutable from creation (stricter than "locked after first order"; keeps printed numbers unambiguous) | branches.schemas (PATCH has no such key) |
| Branch `name` unique per tenant, case-insensitive (service pre-check; unique index is the backstop) | branches.service |

## Finance bucketing

- `cutoffHour` (default 4) from `Tenant`. Business day *D* = `[D 04:00, D+1 04:00)` in +06:00. Convert to UTC for queries.
- Periods relative to chosen date *D*: `day` = that business day; `week` = 7 consecutive business days starting at the week-start day (Saturday, Q-003); `month` = calendar month of *D* using business-day boundaries (1st 04:00 → next 1st 04:00).
- Order metrics bucket by `Order.createdAt`. Booking fees bucket by `Booking.feeCollectedAt`. Voids/refunds stay on the original sale's day (Q-005); a returned fee stays on the day it was collected.
- Output sums: `grossPaidSales = Σ total (status=PAID)`, `orderCount = count(PAID)`, `averageOrderValue = round(gross/count)` (0 if none), `paymentTotals[m] = Σ payments.amount where order PAID`, `voided/refunded = {count, total}`, `advanceCreditsApplied = Σ advanceCredit where order PAID` (so `Σ paymentTotals + advanceCreditsApplied = grossPaidSales`), `bookingFees = {ADVANCE, CHARGE, total}` = Σ `feeAmount` − what was given back (a returned advance leaves its kept 20 %, Q-006).
- Computed in Mongo (`aggregateRaw`), all order figures in one pass so they always agree with each other; sums are 64-bit.

## Indexes rationale

Finance queries: `(branchId, createdAt)` for orders, `(branchId, feeCollectedAt)` for booking fees. Overlap: `(tableId, startAt, endAt)`. Receipt uniqueness: `(branchId, receiptSeq)`. Login: `email` unique. Branch list: `(tenantId, name)`.

## Deliberate non-modelling

No customer entity (phone is a plain optional field), no tax/discount/tip fields, no inventory, no payment-gateway records (non-goals).
