# Technical Notes (architect's working notebook)

Keep organised; append under the right heading; don't duplicate other docs — link instead.

## Discoveries

- 2026-12-15 — Repo at start contained only empty `backend/`, `restaurant-web/`, `super-admin/`, `projects-docs/` and `master-prompt.md`. `CLAUDE.md`, `.claude/`, and the files inside `projects-docs/` did **not** exist despite the brief; all created in the planning phase.
- 2026-12-15 — `restoflow-final.md` was not on disk; it was saved verbatim from the planning-session attachment to [restoflow-final.md](restoflow-final.md) and mapped in [traceability.md](traceability.md). If the PO has a newer original, replace it and diff against traceability.
- 2026-12-15 — Spec paths `apps/super-admin`, `apps/restaurant-web`, `services/api` are superseded by the mandatory root layout: `super-admin/`, `restaurant-web/`, `backend/`. Everything else in the spec is unchanged.
- ~~Not a git repository yet.~~ Now a git repo (GitHub, `main`; T00–T04 merged via PR #1 on 2026-12-15).

- 2026-12-22 (T05) — Pre-existing dev warning on **every** restaurant-web route (incl. `/login`): `Route "/…": Next.js encountered uncached data in generateMetadata()` from the root layout's branding metadata (T03). Pages still render (200); shows as an "Issue" in the Next dev overlay. Not T05 scope — worth fixing before T11 (e.g. make `generateMetadata` use the cached `loadBranding` path or move it inside a Suspense-safe boundary).
- 2026-12-22 (T05) — **Reset password does not end open sessions**: JWTs carry no version, so a token issued before the reset stays valid until it expires (`JWT_EXPIRES_IN`, 12 h). Deactivation *does* end them (user row checked per request). If the PO wants reset-to-logout, add a `tokenVersion` on `User` (small change, T11 candidate).
- 2026-12-22 (T05) — Emails are global (A-03), so `POST /staff` with an email used in another tenant returns 409: an ADMIN can learn that an email exists somewhere on the platform. Accepted consequence of A-03; message is generic.

## Assumptions (A-xx) — adopted by the architect, reversible; none change approved behaviour

| ID | Assumption | Basis |
| --- | --- | --- |
| A-01 | `total = subtotal` in v1 (no tax, service charge, discount) | Spec mentions none; "computes subtotal and total" |
| A-02 | Currency BDT, displayed `৳1,234.50`, stored as integer poisha | Dhaka timezone, bKash/Nagad |
| A-03 | `User.email` globally unique (lower-cased) | Simple login; tenant checked via header |
| A-04 | ADMIN can set tenant business-day cutoff hour; default 4 | Spec: "configurable" |
| A-05 | `SEATED` bookings cannot be cancelled (must complete); `BOOKED → CANCELLED` only | Spec lists CANCELLED as alternative to the SEATED path |
| A-06 | Exactly one initial ADMIN created by SUPER_ADMIN; further ADMINs out of scope | Spec: "first ADMIN" only |
| A-07 | Booking requires `customerName` + `customerPhone` (phone bookings) | Spec calls them phone bookings; POS phone stays optional |
| A-08 | ADMIN has no POS/booking/void powers; sees sales via finance. **Amended by Q-005:** ADMIN can refund any tenant order at any time | Spec §3 table + PO answer |
| A-09 | Deactivating (not deleting) users/staff/menu/tables; archived branch staff stay but cannot sell | Spec forbids hard delete of orders; consistency |
| A-10 | Tenant `isActive=false` blocks login for that tenant's users | Super-admin hygiene; no UI beyond a toggle in T02 |
| A-11 | Refunds/voids record state only; no money movement or payment-gateway reversal | Non-goal NG-1 |
| A-12 | Counter user sees receipt reprint for own branch orders any time | Receipt view requirement |
| A-13 | Booking window rules: start may be up to 5 min in the past (typing at the door), at most 1 year ahead; a booking lasts at most 12 h | Guards against typos; spec silent (T09) |
| A-14 | A booking advance can be credited only once the guests are **SEATED** (seated bookings can't be cancelled, A-05, so a fee can never be both returned and credited); one order per advance; voiding that order frees it again, refunding it pays the advance out (Q-006) | Q-001 + Q-004 consistency (T09, amended T10) |
| A-15 | Booking day views use the tenant's business day (cutoff hour), so a 1 am booking shows under the evening before; COUNTER may read `GET /tenant/settings` for this | Same rule as finance (T09) |
| A-16 | When a refunded order used only part of an advance (advance ৳1,000 on a ৳450 bill), the 80/20 split applies to the **whole** advance (৳800 back, ৳200 kept), not to the ৳450 credited | Literal reading of the Q-006 rule "keeps 20 % of the advance" (T10) |

## Technical considerations

- Prisma + Mongo requires a replica set for `$transaction`. Local dev recipe lives in T00 (single-node `mongod --replSet rs0` + `rs.initiate()`), and `DATABASE_URL` must include `?replicaSet=rs0`.
- Prisma Mongo composite `type` blocks are used for `Order.items` / `Order.payments` (embedded, immutable snapshot). Filtering on nested payment methods for finance may need `aggregateRaw`; prefer an in-service reduction over the bounded range first, measure, then optimise.
- Next.js `NEXT_PUBLIC_*` values are inlined at build time → each restaurant deployment is a separate build/env. Two-instance acceptance (DC-1) = two `next dev -p` processes with different env.
- Money formatting: use `Intl.NumberFormat('en-BD')` with manual `৳` prefix for consistent output.

## Lessons learned
- **T10 — `aggregateRaw` speaks extended JSON:** filter with `{$oid}` / `{$date}`, and parse results with zod accepting a number or `{$numberLong}`. Mongo sums are 64-bit; a test with ৳60M in one day guards this.
- **T10 — live checks without touching the developer's session:** open the app on `http://127.0.0.1:<port>` (API and `CORS_ORIGINS` too); cookies for `127.0.0.1` and `localhost` are separate. Build in a copy of `restaurant-web` without `.env*` so a running `next dev` is undisturbed.
- **T10 — admin sidebar clipped on desktop (fixed 2026-12-24):** in production CSS `md:w-14` (rem) sorted after `min-[1101px]:w-58` (px) and won, so the sidebar stayed 56 px wide with cut labels. Don't mix rem and px breakpoints on one property; use a complementary pair with the **same** value, `max-[1101px]:` / `min-[1101px]:`. Tailwind v4 `max-[N]` means `width < N`, so `max-[1100px]` + `min-[1101px]` leaves exactly 1100 px uncovered.
- **T09 — sticky column inside an overflowing grid:** a `position: sticky` grid cell is limited by the grid box, which is only as wide as the scroller unless told otherwise; once scrolled further than that, the "sticky" table names scroll away. Give the grid `w-max`.
- **T09 — Base UI Select in jsdom:** a bare `fireEvent.click` on an option does nothing; send pointerdown → mousedown → pointerup → mouseup → click (helper `choose()` in the POS and bookings tests).
- **T09 — the table-touch lock really matters:** with the `lockVersion` bump removed, 20 parallel creates for one slot all succeeded (20 × 201). With it, exactly 1 × 201 + 19 × 409, ten runs in a row. The same "touch one shared document, retry on write conflict" pattern now lives in `src/lib/conflict-retry.ts` (orders + bookings) and also guards a booking advance used by two checkouts at once.
- **T08 — Next keeps visited pages alive** (cacheComponents uses React Activity): leaving `/counter` and coming back keeps component state such as the category filter. Reset view state explicitly when a flow ends (POS resets category + search after a sale).
- **T08 — Base UI `Button render={<Link/>}`** gets `role="button"`, and `autoFocus` on it did nothing; focus with a ref + `useEffect`.
- **T08 — double-tap guard:** a React `isPending` flag updates too late to stop a second tap; a synchronous `useRef` flag does. The server `Idempotency-Key` is the real protection (one key per sale attempt, reused on retry).
- **T08 — PII and request logs:** pino-http logs URLs, so anything that searches by phone must send it in a POST body (`POST /orders/search`).
- **T07 — never `execSync` next to mongodb-memory-server:** `mongod` is a child of the test process; `execSync` blocks the event loop so nobody drains mongod's log pipe, and once it fills (more collections/indexes → more log lines) mongod stalls and `prisma db push` hangs with 0 % CPU. `tests/global-setup.ts` now awaits `execFile`. Same rule for any helper script that starts a `MongoMemoryReplSet` and then runs a child process.
- **T07 — concurrent Mongo transactions on one document** fail fast with a write conflict (Prisma P2034, mapped to 409), they don't wait. Gap-free counters need the whole transaction retried with jittered backoff (`withConflictRetry` in `orders.service.ts`); keep the transaction short (increment + insert only).
- **T07 — optional unique fields again:** `Order.idempotencyKey` is required and server-filled when absent (see T05 lesson on null in unique indexes).
- **T06 — tables routes live under two prefixes** (`/branches/:branchId/tables`, `/tables/:id`), so the tables router is mounted at `/api/v1` just before the branches router. The branches router has no `/:id/tables` route and applies roles per route, so today the order makes no difference. It is deliberate: if `branchRoutes` ever gains a router-level `requireRole('ADMIN')`, tables mounted after it would answer COUNTER table requests with 403. Keep tables first.
- **T06 — money input:** parse taka text as a string (`parseTaka`), never `Math.round(parseFloat(x) * 100)`; the form keeps the price as text and converts on submit, so react-hook-form/zod input and output types stay the same.
- **T06 — `PageProps<'/new/route'>`** fails typecheck until Next regenerates route types: run `npx next typegen` (or `next dev`/`build`) after adding a page.
- **T06 — Base UI Switch** exposes `data-checked`/`data-unchecked` (Tailwind `data-checked:`); a screenshot taken during the 150 ms colour transition can look "on" while `aria-checked=false`.
- **T06 — test fixtures:** `tests/helpers/session.ts` (`tenantFixture`, `loginHeaders`, `superAdminHeaders`) replaces per-suite login boilerplate; reuse it in T07+.

- **T05 — `.claude/settings.json` deny on `Edit(...)` did not stop the Write tool** creating `restaurant-web/.env.local` in the same session the rule was changed (settings may only load at session start, or `Edit` rules may not cover new files). Don't rely on the deny list alone to keep secrets away from Claude; re-check in a fresh session.
- **T05 — EdgeStore `init` must finish before `request-upload`:** `init` sets the context cookie; an upload fired in the same instant the page loads gets 401. Humans never hit it; automated tests must wait for the `/api/edgestore/init` response first.
- **T05 — app `.gitignore` files from create-next-app ignore `.env*`, including `.env.example`;** `!.env.example` added to both. Root `.gitignore` already had it.

- **T05 — Mongo + `@unique` on an optional field:** a unique index treats every `null`/missing value as equal, so `StaffProfile.userId String? @unique` allowed exactly one GENERAL (userId null) in the whole database. Prisma can't declare sparse/partial indexes on Mongo → use a plain `@@index` and enforce 1:1 in the service (create both in one transaction). Check every future optional unique field (none planned).
- **T05 — `makeUser('COUNTER')` creates a StaffProfile** (in `branchId` or a fresh branch) because a COUNTER without an active profile can no longer log in. Tests needing a profile-less counter must create the `User` directly.
- **T05 — EdgeStore provider scope:** `EdgeStoreProvider` calls `/api/edgestore/init` on mount; without keys that is a 500 + unhandled rejection in the dev overlay. Mount it only on pages that upload (restaurant-web: Staff page), not in a layout.
- **T05 — restaurant-web EdgeStore auth:** the route handler's `createContext` must forward the cookie **and** `X-Tenant-Id` to `/auth/me` (every non-SA request needs the tenant header), then require `role === 'ADMIN'`.
- **T05 — browser checks on this Mac:** no Playwright browsers are installed, but Google Chrome is. `npm i playwright-core` in a scratch folder (not the repo) + `chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })` drives real UI flows. T11 can use the same until Playwright is added to a package.
- **T05 — `/security-review` skill** diffs against `origin/HEAD`, which this clone doesn't have, and only sees committed work; run `git remote set-head origin -a` and review after committing, or review the diff by hand (done for T05).
- **T05 — react-hook-form + React Compiler:** `watch()` triggers `react-hooks/incompatible-library`; use `useWatch({ control, name })`.
- **T05 — Mongo `groupBy`** works with Prisma 6 (`staffProfile.groupBy({ by: ['branchId'], _count: { _all: true } })`), used for Branch `staffCount`.

- **super-admin port (2026-12-15):** `npm run dev|start` go through `super-admin/scripts/run-next.mjs`: 3000 if free, else 3001, else exit with a message; `PORT` overrides. Plain `next dev` would walk on to 3002+ and `next start` never falls back. Locally restaurant-web often holds 3000, so keep both `http://localhost:3000` and `:3001` in the API's `CORS_ORIGINS`.

- **T04 — counter scope before T05:** `resolveBranchId` still returns `null`, so every COUNTER is 403 on every branch. Counter-scope rules are tested with a hand-built `RequestContext` against the real DB (`getBranch`/`listBranches`); T05 owes the HTTP version.
- **T04 — `branchScope` loader lives in the middleware** (Prisma `findUnique` + ObjectId regex), not in `branches.service`, because the service imports `assertBranchAccess` from the middleware (circular import otherwise). Signature is now `branchScope(param = 'branchId', loader?)`.
- **T04 — form sheets without reset effects:** `eslint-plugin-react-hooks` (`set-state-in-effect`) rejects `useEffect(() => { setX(); reset() }, [open])`. Pattern: the sheet renders an inner `<Form key={entity?.id ?? 'new'} />` with `defaultValues`; Base UI unmounts popup content on close, so each open starts fresh.
- **T04 — RTL cleanup:** vitest runs with `globals: false`, so Testing Library does **not** auto-cleanup; component tests that render more than once must call `cleanup()` in `afterEach`.
- **T04 — shadcn `add dialog`** prompts to overwrite `button.tsx` (stdin closed → aborts). Back up `button.tsx`, run with `-o`, restore it, then apply the `cn` fix from the T02 lesson.
- **T04 — Base UI Select** shows the raw value in `SelectValue` unless the Root gets `items=[{value,label}]`; values can be numbers (cutoff hours).
- **T04 — 409 field mapping:** conflicts put the field in `error.details[{path}]` (same shape as 422) so forms map both generically; don't match on message text.
- **T04 — live checks without touching real data:** start a `MongoMemoryReplSet` from `backend/` (`node --input-type=module -e …`), `prisma db push`, `db:seed`, run the API with env on the command line (`PORT=4010`). `tsx -e` is CJS, so wrap top-level `await` in an async IIFE.

- **T03 — Cache Components boot pattern:** with `cacheComponents: true` the tenant fetch lives in a `'use cache'` function that *throws* on failure (errors are not cached); `TenantBoot` calls `await connection()` first so branding is request-time, wrapped in `<Suspense fallback={<BootScreen/>}>`. Catching inside the cached function would cache the "unavailable" result for 5 minutes.
- **T03 — shared cookie on localhost:** `rf_token` ignores ports, so two restaurant-web instances (and super-admin) share one cookie. A session from another tenant yields `403 Tenant mismatch` on `/auth/me`; the UI treats 401 *and* 403 as "signed out → /login". `proxy.ts` never redirects away from `/login`, so a stale cookie cannot loop.
- **T03 — running two instances:** `next dev` locks `.next/dev` per directory, so a second instance needs its own copy of the app (`cp -cR node_modules` clone on APFS; a symlinked `node_modules` breaks Turbopack's root detection). T11/DC-1 must account for this (or build per tenant and `next start`).
- **T03 — `.env.local` / `.env.example`:** both match the `.env.*` deny rules, so env was passed on the command line and `.env.example` is still deferred; required vars are documented in `restaurant-web/README.md`.
- **T03 — local ports:** :4000 may already be taken by a developer's own API; run a throwaway API with `PORT=4010` and point `NEXT_PUBLIC_API_URL` at it.

- **T02 — shadcn `cn`:** every `npx shadcn add` regenerates `import { cn } from "cn"` and re-adds the `cn` npm package. After adding components run `sed -i '' 's#import { cn } from "cn"#import { cn } from "@/lib/utils"#' src/components/ui/*.tsx && npm rm cn`. Use `-o` if the CLI prompts about overwriting `button.tsx`; stdin must be closed (`</dev/null`) or it hangs.
- **T02 — Next 16:** `middleware.ts` is now `proxy.ts` exporting `proxy()`; route `params` are Promises (`use(params)` in client pages).
- **T02 — EdgeStore 1.0:** env vars are `EDGESTORE_ACCESS_KEY`/`EDGESTORE_SECRET_KEY`; `createContext` must return string-valued objects (no `null`).
- **T02 — cookies across ports:** on `localhost` the API cookie (:4000) is visible to the Next proxy (:3001) because cookies ignore ports; in production the API must sit under the same parent domain (`COOKIE_DOMAIN`).
- **T01 — Express 5:** async middleware/handlers that throw are forwarded to the error handler natively; `req.query` is a getter, so `validate()` redefines it for queries.
- **T01 — tests & DB:** `tests/global-setup.ts` runs `prisma db push` on the ephemeral replica set so unique indexes exist; it sets `DATABASE_URL` before `src/config/env.ts` loads, so `backend/.env` (Atlas) is never used by tests.
- **T01 — fixtures:** bcrypt cost 12 is slow; test helpers hash once and reuse.
- **T00 — `.env.example` vs deny rule:** `.claude/settings.json` denies `Edit(./**/.env.*)`, which also matches `.env.example`; the allow entry only covers Read. Writes are blocked until the PO narrows the rule.
- **T00 — shadcn template:** current shadcn (base-nova, Base UI) generates `cn` as a re-export from an npm package literally named `cn`. Replaced with standard `clsx` + `tailwind-merge` in `src/lib/utils.ts` of both apps; do not re-introduce.
- **T00 — versions:** Next 16 + React 19 + Tailwind 4 (CSS-first config, no `tailwind.config`; tokens live in `globals.css` `@theme inline`). `create-next-app` also writes `AGENTS.md` into each app (Next's own agent hints: read `node_modules/next/dist/docs/` for Next 16 specifics).
- **T00 — Prisma:** pinned to v6 (v7 dropped the classic Mongo setup). npm blocked install scripts, so run `npx prisma generate` after `npm i`.
- **T00 — tests:** `mongodb-memory-server` gives a real replica set for vitest (global setup); `fileParallelism: false` because suites share one DB.
- **T00 — shadcn tokens:** shadcn's `--accent` is a neutral hover tint; the brand saffron is a separate `--saffron` token (design.md's "accent" = `--saffron`). `@types/node` must be ≥22 for vitest 5 peers.
