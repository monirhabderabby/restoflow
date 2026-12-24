# Restoflow — Design System & UX Direction

## 1. Philosophy

**"Warm precision."** Restaurants are warm, loud, hurried places; money screens must be calm, exact, and legible. Restoflow pairs a *warm paper* canvas and a *saffron* signature with *ink-dark* structure and monospaced, tabular numbers. It should feel like a well-run kitchen pass: nothing decorative, everything has a job.

Brand personality: confident, quick, trustworthy, a little appetising. Never corporate-blue, never glassmorphism, never gradient-everything.

Three surfaces, three moods (same tokens, different density/chrome):

| Surface | User | Mood | Density |
| --- | --- | --- | --- |
| `super-admin` | Platform owner | "Control room" — cool ink sidebar, restrained | Comfortable desktop |
| `restaurant-web` Admin | Restaurant owner/manager | "Back office" — warm, data-rich | Dense desktop, tablet OK |
| `restaurant-web` Counter | Cashier at the till | "Cash register" — big, touch-first, focused | Spacious, tablet landscape primary |

## 2. Tokens

Implemented as CSS variables in `globals.css` (shadcn naming) and mapped in `tailwind.config`. HSL shown as hex for clarity.

### Colour (light — primary theme; dark theme is optional/post-v1 except Counter "night mode" toggle later)

| Token | Hex | Use |
| --- | --- | --- |
| `--background` | `#FAF6EF` | Page canvas (warm paper) |
| `--surface` / card | `#FFFFFF` | Cards, tables, dialogs |
| `--surface-sunken` | `#F3EDE2` | Inputs bg, table header, side panels |
| `--border` | `#E6DDCC` | Hairlines |
| `--ink` (foreground) | `#1B1714` | Text, primary buttons |
| `--ink-muted` | `#6B6257` | Secondary text (4.9:1 on background) |
| `--ink-faint` | `#9A8F80` | Placeholders, disabled |
| `--primary` | `#1B1714` | Primary buttons (ink), text on it `#FAF6EF` |
| `--saffron` (brand accent; shadcn's own `--accent` stays the neutral hover tint) | `#F2A516` | Signature: active nav marker, focus ring, key CTA on Counter (Charge button), highlights. Text on saffron is `--ink` |
| `--accent-deep` | `#B87400` | Saffron as text/icon on light bg (4.6:1) |
| `--chili` (danger) | `#C62F1F` | Void/refund/destructive |
| `--herb` (success) | `#2F7D4F` | Paid, completed |
| `--tamarind` (info/booked) | `#6B3FA0` | Booked state |
| `--warn` | `#C26A00` | Pending / archived |
| Super-admin sidebar | `#14202E` (slate ink) with saffron active marker | Differentiates platform control room |
| Payment-method chips | CASH `#2F7D4F`, BKASH `#E2136E`, NAGAD `#F6921E`→ use `#D9780B` for AA, CARD `#2B4C9B` | Method recognition (always with text label) |

Status colour is **never the only signal** — always icon or label.

### Typography

- Display / headings: **Bricolage Grotesque** (600/700) — characterful but clean.
- Body / UI: **Geist Sans** (400/500/600).
- Numbers, receipts, receipt numbers, tables of money: **Geist Mono** with `font-variant-numeric: tabular-nums`.
- Bengali fallback: **Hind Siliguri** appended to every stack so Bangla names (customers, staff, dishes) render well.
- Scale (px / line-height): 12/16 caption · 14/20 body-sm (admin default) · 16/24 body (counter default) · 18/28 lead · 22/28 h3 · 28/34 h2 · 36/40 h1 · 56/56 POS total.
- Load via `next/font` (self-hosted, `display: swap`).

### Spacing, radius, elevation, motion

- 4-pt grid: 4, 8, 12, 16, 24, 32, 48, 64. Page padding 24 (desktop) / 16 (mobile). Card padding 20.
- Radius: 6 (inputs/chips), 10 (buttons, cards), 16 (dialogs, receipt sheet). No fully pill buttons except status chips.
- Elevation: borders first; shadow only for overlays: `0 8px 24px -8px rgba(27,23,20,.18)`.
- Motion: 120 ms (hover/press), 200 ms (dialogs, popovers, tab content), 320 ms (page-level list stagger, max 40 ms per item, first load only). Easing `cubic-bezier(.2,.8,.2,1)`. Honour `prefers-reduced-motion` (disable stagger/translate; keep opacity).

## 3. Core components (shadcn-based, restyled via tokens)

Button (primary ink, accent saffron for the single hero action per screen, ghost, destructive chili outline→solid on confirm) · Input/Select/Textarea (sunken bg, 2 px saffron focus ring offset 2) · DataTable (sticky header, zebra none, row hover sunken, mono numeric right-aligned columns, empty/loading/error rows) · `MoneyText` (mono, ৳ prefix, minor→display) · `StatusBadge` (icon + label, tinted bg at 12 % of status colour) · `PaymentChip` · `PageHeader` (title + description + actions) · `StatCard` (label, value mono 28, optional delta none in v1) · `EmptyState` · `ConfirmDialog` (destructive requires typed reason where spec demands) · `ImageUpload` (EdgeStore, drag/drop, preview, progress, remove; restaurant-web variant is the round staff-avatar uploader) · `SegmentedControl` (`role=radiogroup`, T04/T05) · `FormField` (label + optional marker + help/error `role=alert`) · `Stepper/Qty` (touch +/- 48 px) · `Toast` (sonner) · `Skeleton` · `Switch` (Base UI, 44×24, herb when on; T06).

## 4. Layouts & navigation

### Super Admin
Left sidebar 240 px (slate ink, logo mark "Restoflow" in Bricolage + saffron dot), items: **Tenants**. Content: tenants as a card grid (logo, name, subdomain, admin status chip "Admin created"/"Needs admin" warn). "New tenant" in a right-side sheet (logo upload at top, big preview). Tenant detail: branding card + "Initial admin" card (create form or created-state with email). Minimal; no charts.

### Restaurant Admin
- Top-left: **tenant logo + name + slogan (truncate)** (branding is the product's face); nav in left sidebar 232 px, warm ink `#1B1714`, text paper, active item has saffron 3 px left marker + sunken tint. Collapses to icon rail at ≤1100 px; bottom sheet drawer ≤768 px.
- Items: **Overview** (finance quick view), **Finance**, **Orders** (T08), **Branches**, **Staff**, **Menu**, **Tables** (via branch), **Settings** (cutoff hour).
- **Orders (T08, Q-005):** same list as the Counter Orders tab plus a branch `Select` ("All branches" default). Rows and receipts offer **Refund only** (never Void); no Void/Refund on orders that are already reversed.
- Branch selector lives in page header on Finance/Staff/Tables, not global; "All branches" explicit option on Finance.
- **Branches (T04):** `PageHeader` with "New branch"; status segmented control (All · Active · Archived, `role=radiogroup`); table (name + phone, address, mono prefix, `StatusBadge`, staff count, row actions Edit / Archive in chili ghost) → stacked cards <768. Create/edit in a right sheet; receipt prefix auto-suggested from the name (first 3 letters), mono, disabled in edit with helper text. Archive/unarchive via `ConfirmDialog` listing consequences. **Settings (T04):** one card "Business day cutoff" with a 24-hour select (12-hour labels, mono) and a live plain-language explanation (`aria-live`).
- **Staff (T05):** `PageHeader` with "New staff" (disabled until an active branch exists → empty state "Add a branch first"); filters row: branch `Select` ("All branches"; preselected from `?branchId=`, linked from the Branches staff count), type and status `SegmentedControl`s. Table: 40 px `StaffAvatar` + name (button opening the detail drawer, `aria-label="View <name>"`) + designation, badges (`Counter · Can log in` tamarind / `General` muted / `Inactive` warn — always icon + label), branch, mono phone, row actions Edit / Transfer → cards <768. Pagination: mono "1–20 of N" + prev/next. Create/edit right sheet: type segmented control (create only), avatar `ImageUpload` (96 px circle preview, Upload/Change/Remove, ≤1 MB), fields, "Counter login" fieldset (email + password) only for Counter on create; in edit the login is shown read-only and the branch select is disabled ("Use Transfer…"). Detail drawer: 96 px avatar, badges, actions (Edit, Transfer, Reset password for Counter, Deactivate in chili ghost), definition list, "Transfer history" list (newest first, Dhaka time). Transfer dialog lists consequences and offers only other active branches. Deactivate/activate via `ConfirmDialog`.
- **Menu (T06):** `PageHeader` with "New item"; search input (name or category); one section per category (heading + mono count) with rows: name, "Hidden from POS" badge (eye-off, muted) when off, `MoneyText` price right-aligned, `Switch` ("Sell <name> on the POS", optimistic, toast with **Undo**), Edit. Off rows use muted text. Item sheet: name, category (free text with existing categories as suggestions), price in taka (mono, up to 2 decimals → poisha). Empty: "No menu items yet — Add your first dish".
- **Tables (T06):** Admin `/admin/tables` with a branch `Select` in the header (archived branches labelled "(archived)"; `?branchId=` preselects). Counter uses the same list for its own branch (no selector). Grid of cards: mono code, seats with icon, Edit; inactive tables at 60 % opacity + "Inactive" badge. Sheet: code (mono, upper-case), seats, "In use" switch on edit. Archived branch: note above the grid, "New table" disabled.
- Finance: period segmented control (Day/Week/Month) + date picker + branch select; a hero row of 4 StatCards (Gross paid sales · Orders · Avg order · Booking fees), payment-method breakdown as a **horizontal stacked bar + legend table** (no pie charts), void/refund panel with chili accent, per-branch table when "All". Use the `dataviz` skill when building charts.
- **Finance (T10):** the date control has previous/next buttons that step by the chosen period, and "Today"; under it the period label and "each day runs 4 am to 4 am". Bar: 28 px, 2 px gaps, one block per method in fixed order (Cash, bKash, Nagad, Card), share printed inside from 10 %, tooltip on hover and focus. The table lists all methods, then "Booking advances used on bills" when any, and ends in Gross paid sales so it visibly adds up. Void/refund panel has a 3 px chili left edge. Archived branches carry the warn badge. No activity → empty state instead of zeros. **Overview** = today at all branches: the four StatCards, payment methods, By branch, and "Open finance".

### Counter (POS) — touch-first, tablet landscape ≥1024 px primary
- No sidebar. Slim top bar (`print:hidden`): tenant logo + tenant name with the branch name under it (left), tabs **New sale · Orders · Bookings · Tables** (centre), staff name + logout (right).
- **New sale:** two-pane. Left 62 %: category chips (horizontal scroll, 48 px), search, item grid of large cards (name, price mono; 88 px min height; tap adds 1; long-press nothing). Right 38 % sticky cart: lines with Qty stepper, line total, subtotal; **total in 56 px mono**; optional phone field (labelled "Phone (optional)"); big saffron **Charge ৳total** button → payment sheet: method rows (CASH/BKASH/NAGAD/CARD) each with amount input, "Fill remaining" shortcut, live "Remaining ৳0" indicator (green when 0; Confirm disabled otherwise). Success → receipt screen with Print and "New sale" (auto-focus); the cart, category and search reset.
- **New sale details (T08):** item cards are buttons labelled "Add <name>, ৳price"; only active items from the API appear. Cart lines are priced from the live menu; a line whose item disappeared is flagged "No longer on sale" and blocks Charge until removed. Archived branch → `role=alert` banner and Charge disabled. Each payment row has its own "Fill remaining with <Method>" button; amount inputs are labelled "<Method> amount in taka"; Confirm reads "Confirm ৳x" / "Saving sale…". The cart lives in `sessionStorage` per branch, so a reload keeps it. One `Idempotency-Key` per sale attempt; a network failure retries with the same key.
- Portrait/phone (<768): cart becomes a bottom bar → full-screen sheet.
- **Receipt:** centred 80 mm-wide sheet (Geist Mono body), logo, name, HQ address, branch, receipt no., timestamp, items, payments, total; `@media print` hides chrome, sets 80 mm width. VOID/REFUNDED shows a slightly tilted chili stamp banner with the reason (screen + print), placed **between the details and the items** so it never covers the receipt number, date or customer (T08); the total is struck through. Timestamp in Asia/Dhaka, 12 h ("22 Dec 2026, 4:05 pm").
- **Orders:** list + search by receipt/phone (sent as a POST body), status `SegmentedControl` (All · Paid · Voided · Refunded), paged; rows show mono receipt no. (struck when reversed), Dhaka time, item count, cashier, `PaymentChip`s, `StatusBadge`, total → receipt; Void/Refund buttons (chili outline) only on PAID rows open a dialog with a required reason textarea (≥3 characters after trimming).
- **Bookings/Tables:** day timeline per table (rows = tables, columns = time, 30-min grid, bookings as tamarind blocks, seated herb, cancelled struck/greyed hidden by default); tap empty slot → create sheet; conflicts shown inline from 409 as "Table 4 is booked 7:00–8:30 PM".
- **Bookings (T09):** `PageHeader` with "New booking"; day navigator (prev / "Tue, 22 Dec 2026" / next, "Today"), "Show cancelled (n)" `Switch`. Timeline: sticky table column (code mono + seats; switched-off tables only when they hold a booking, "Not in use"), hour labels mono, 44 px per 30 min, 64 px rows, a chili "now" line; it opens scrolled to now (today) or to the first booking. Blocks show guest name + compact time ("9:00–10:30 pm"), status by colour **and** the block's aria-label; completed muted, cancelled dashed/struck in the lower half of the row. Past slots are inert. Below: the day as a list (time, table, guest · guests, `FeeChip`, `BookingStatusBadge`) for keyboard/screen readers and phones. Create/edit sheet: table select ("T2 · 4 seats"), day, start, optional end ("Empty = 90 minutes", past midnight allowed), guest name, phone, guests, fee `SegmentedControl` (No fee · Advance · Charge) + taka amount with a plain explanation; edit shows the fee read-only. A 409 sits under Start plus "Pick another time or another table." Detail sheet: status badge, table, window, phone (tel: link), guests, fee, "Advance used → GUL-…" link, notes/reason; actions by status: Seat guests / Change time, table or details / Cancel booking (chili, two-step dialog with required reason and a sunken note "Hand back ৳400 … The restaurant keeps ৳100 (20%)", Q-006) or "Guests left · complete". Archived branch: warn banner, New booking disabled.
- **New sale, advance (T09):** when today has seated bookings with an unused ADVANCE, the cart shows an "Advance from booking" select ("T2 · Karim · ৳500.00"). Picking one adds "Bill" and a herb "Advance · T2 Karim −৳500" line; the 56 px figure becomes **To pay** and Charge shows the reduced amount. The payment sheet explains "Bill − advance = to pay"; if the advance covers everything it says so and Confirm works with no payment rows. Receipt: after Total, "Booking advance −৳x" and **Balance paid ৳y**. Refunding such a sale (T10, Q-006): the dialog states the total to hand back (paid + 80 % of the advance) and the 20 % kept; the refunded receipt adds "Advance returned" and "Advance kept (20%)".

## 5. Interaction patterns

- **Forms:** labels above fields, helper text below, errors in chili with icon, server field errors mapped; submit button shows spinner and disables; never clear form on error.
- **Destructive:** two-step (button → dialog). Archive branch dialog states consequences ("No new orders or bookings; still in reports").
- **Optimistic UI** only for qty steppers and toggles (menu active); never for payments/void/refund.
- **Keyboard (admin):** `/` focus search, `Esc` close sheet. Counter is touch-first but all controls reachable by keyboard.
- Toasts for success (3 s), inline banners for blocking errors.

## 6. States

- **Loading:** skeletons shaped like final content (never full-page spinners except boot). Tenant boot: centred logo-less Restoflow mark pulse ≤ 1 s.
- **Empty:** illustrated with a simple 1-colour line icon (lucide), one-sentence explanation + primary action ("No menu items yet — Add your first dish").
- **Error:** inline retry card for failed fetches; full-page "This restaurant isn't available" if branding boot fails (no stale/partial branding).
- **Archived branch:** warn badge "Archived", POS/booking actions disabled with tooltip reason.
- **Inactive menu item:** muted in admin with "Hidden from POS" badge; absent in POS.

## 7. Responsive

Breakpoints: 640 / 768 / 1024 / 1280. Admin tables become stacked cards <768. Counter targets 10" tablet landscape (1024×768) first, then ≥1280 desktop till, then phones as degraded-but-working. Minimum touch target 44 px (Counter 48 px).

## 8. Accessibility

WCAG 2.2 AA: contrast ≥4.5:1 text (saffron used as fill with ink text, never as thin text on white), visible 2 px focus ring, semantic landmarks, labelled inputs, `aria-live` on payment remaining and toasts, dialogs trap focus, reduced-motion respected, no colour-only status, tabular numerals for money, print-friendly receipt.

## 9. Imagery & branding

- Tenant logo shown in Admin sidebar, Counter top bar, login page card, and receipt; rendered in a 40 px rounded-10 container with `object-contain` on white; fallback = initials tile in saffron.
- Staff avatar: 40/96 px circle, initials fallback.
- Login screen: split layout — left ink panel with tenant logo, name, slogan (so each deployment visibly differs); right form card. Super-admin login: Restoflow mark on slate.
- Icons: lucide-react only, 1.75 stroke.

## 10. Implementation rules

1. Use tokens only — no raw hex in components. 2. Build shared components in `components/` of each app (duplicated across the two apps deliberately; keep them visually in sync by copying from this spec). 3. Every new screen must define loading/empty/error states before merge. 4. Update this file when tokens or patterns change.
