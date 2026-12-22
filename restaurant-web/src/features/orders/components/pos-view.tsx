'use client';

import { ArchiveIcon, SearchIcon, ShoppingCartIcon, SoupIcon, Trash2Icon, TriangleAlertIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type Dispatch } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { MoneyText } from '@/components/shared/money-text';
import { QtyStepper } from '@/components/shared/qty-stepper';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/features/auth/hooks';
import { useBranch } from '@/features/branches/hooks';
import type { Booking } from '@/features/bookings/api';
import { useBookings } from '@/features/bookings/hooks';
import { businessDate } from '@/features/bookings/time';
import type { MenuItem } from '@/features/menu/api';
import { useMenuItems } from '@/features/menu/hooks';
import { useTenantSettings } from '@/features/settings/hooks';
import { ApiError } from '@/lib/api-client';
import { formatMoney, sumMinor } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { OrderPayment } from '../api';
import { cartCount, type CartAction, type CartLine, type CartState } from '../cart';
import { useCart } from '../cart-store';
import { useCheckout } from '../hooks';
import { PaymentSheet } from './payment-sheet';

const ALL = '__all__';
const NO_BOOKING = '__none__';

/** Q-001: a seated booking whose ADVANCE has not been used or returned can come off this bill. */
const hasUsableAdvance = (b: Booking): boolean =>
  b.status === 'SEATED' && b.fee?.type === 'ADVANCE' && b.fee.returnedAt === null && b.advanceAppliedTo === null;

export function PosView() {
  const me = useMe();
  const branchId = me.data?.user.branchId ?? null;
  if (me.isPending) return <PosSkeleton />;
  if (!branchId) return <ErrorCard message="Could not find your branch. Sign in again." onRetry={() => void me.refetch()} />;
  return <Pos branchId={branchId} />;
}

/** A cart line priced from the live menu; `stale` = no longer on sale (switched off or removed). */
type PricedLine = CartLine & { stale: boolean };

function Pos({ branchId }: { branchId: string }) {
  const router = useRouter();
  const menu = useMenuItems();
  const branch = useBranch(branchId);
  const checkout = useCheckout();
  const [cart, dispatch] = useCart(branchId);
  const [category, setCategory] = useState(ALL);
  const [search, setSearch] = useState('');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [linkedId, setLinkedId] = useState<string | null>(null);
  const settings = useTenantSettings();
  const today = settings.data ? businessDate(new Date(), settings.data.cutoffHour) : null;
  const dayBookings = useBookings(branchId, today);
  const advances = (dayBookings.data ?? []).filter(hasUsableAdvance);
  // One key per sale attempt: a retry after a lost response reuses it, so the server
  // returns the order it already saved instead of creating a second one.
  const attemptKey = useRef<string | null>(null);
  // Taps can land before React re-renders the disabled button; this blocks them synchronously.
  const inFlight = useRef(false);

  const change: Dispatch<CartAction> = (action) => {
    attemptKey.current = null;
    dispatch(action);
  };

  const items = useMemo(() => menu.data ?? [], [menu.data]);
  const byId = useMemo(() => new Map(items.map((m) => [m.id, m])), [items]);
  const categories = useMemo(() => [...new Set(items.map((m) => m.category))], [items]);
  const q = search.trim().toLowerCase();
  const visible = items.filter(
    (m) => (category === ALL || m.category === category) && (!q || m.name.toLowerCase().includes(q)),
  );

  // Prices shown and charged come from the current menu (the server uses the same).
  const lines: PricedLine[] = cart.lines.map((l) => {
    const live = byId.get(l.menuItemId);
    return live
      ? { ...l, name: live.name, unitPrice: live.basePrice, stale: false }
      : { ...l, stale: menu.isSuccess };
  });
  const total = sumMinor(lines.filter((l) => !l.stale).map((l) => l.unitPrice * l.quantity));
  // A link to a booking that has since been used or closed simply drops off.
  const linked = advances.find((b) => b.id === linkedId) ?? null;
  const credit = linked?.fee ? Math.min(linked.fee.amount, total) : 0;
  const due = total - credit;
  const link = (id: string | null) => {
    attemptKey.current = null;
    setLinkedId(id);
  };
  const hasStale = lines.some((l) => l.stale);
  const archived = branch.data?.status === 'ARCHIVED';
  const canCharge = lines.length > 0 && !hasStale && !archived && menu.isSuccess;

  const openPayment = () => {
    setPayError(null);
    setCartOpen(false);
    setPaying(true);
  };

  const confirm = (payments: OrderPayment[]) => {
    if (inFlight.current) return;
    inFlight.current = true;
    attemptKey.current ??= crypto.randomUUID();
    const phone = cart.phone.trim();
    setPayError(null);
    checkout.mutate(
      {
        branchId,
        key: attemptKey.current,
        body: {
          items: cart.lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity })),
          payments,
          ...(phone ? { customerPhone: phone } : {}),
          ...(linked ? { bookingId: linked.id } : {}),
        },
      },
      {
        onSettled: () => {
          inFlight.current = false;
        },
        onSuccess: (order) => {
          attemptKey.current = null;
          dispatch({ type: 'clear' });
          setLinkedId(null);
          // Next keeps this page alive in the background: start the next sale from a clean screen.
          setCategory(ALL);
          setSearch('');
          setPaying(false);
          router.push(`/counter/orders/${order.id}?sold=1`);
        },
        onError: (e) => {
          if (!(e instanceof ApiError)) {
            setPayError("Couldn't reach the server. Nothing was charged twice: press Confirm again to retry.");
            return;
          }
          const bookingProblem =
            e.details?.some((d) => d.path === 'bookingId') || (e.status === 404 && linked !== null && e.message === 'Booking not found');
          if (bookingProblem) {
            // Advance already used, booking closed or gone: drop the link and let the cashier recharge.
            setPaying(false);
            setLinkedId(null);
            void dayBookings.refetch();
            toast.error(e.message);
          } else if (e.code === 'ITEM_INACTIVE' || e.status === 404) {
            setPaying(false);
            void menu.refetch();
            toast.error('Some items are no longer on sale. Remove them and charge again.');
          } else if (e.code === 'BRANCH_ARCHIVED') {
            setPaying(false);
            void branch.refetch();
          } else if (e.code === 'PAYMENT_MISMATCH') {
            void menu.refetch();
            setPayError('The total changed (a price was updated). Check the amounts and confirm again.');
          } else if (e.status === 422 && e.details?.some((d) => d.path === 'customerPhone')) {
            setPaying(false);
            toast.error('That phone number looks wrong. Fix it or leave it empty.');
          } else if (e.status === 409) {
            setPayError('The till is busy. Press Confirm again.');
          } else {
            setPayError(e.message);
          }
        },
      },
    );
  };

  const cartPanel = (
    <CartPanel
      lines={lines}
      cart={cart}
      total={total}
      credit={credit}
      advances={advances}
      linked={linked}
      onLink={link}
      dispatch={change}
      canCharge={canCharge}
      hasStale={hasStale}
      onCharge={openPayment}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      {archived && (
        <div role="alert" className="flex items-center gap-3 rounded-[10px] border border-warn/40 bg-warn/12 px-4 py-3 text-warn">
          <ArchiveIcon className="size-5 shrink-0" aria-hidden />
          <p className="text-sm font-medium">
            {branch.data?.name ?? 'This branch'} is archived, so new sales are turned off. Past orders stay in Orders.
          </p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-[minmax(0,62fr)_minmax(0,38fr)] md:items-start">
        <section aria-label="Menu" className="flex min-w-0 flex-col gap-3 pb-24 md:pb-0">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-faint" aria-hidden />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes"
              aria-label="Search dishes"
              className="h-12 pl-10 text-base"
            />
          </div>
          {categories.length > 0 && (
            <div role="radiogroup" aria-label="Category" className="flex gap-2 overflow-x-auto pb-1">
              {[ALL, ...categories].map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={category === c}
                  onClick={() => setCategory(c)}
                  className={cn(
                    'min-h-12 shrink-0 rounded-full border px-5 text-base font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-saffron',
                    category === c ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-surface-sunken',
                  )}
                >
                  {c === ALL ? 'All' : c}
                </button>
              ))}
            </div>
          )}

          {menu.isPending ? (
            <GridSkeleton />
          ) : menu.isError ? (
            <ErrorCard message="Could not load the menu." onRetry={() => void menu.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon={SoupIcon} title="Nothing on sale yet" description="Ask your manager to add menu items (or switch them on)." />
          ) : visible.length === 0 ? (
            <EmptyState icon={SearchIcon} title="No dishes match" description="Try another name or category." />
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
              {visible.map((m) => (
                <li key={m.id}>
                  <ItemCard item={m} disabled={archived} onAdd={() => change({ type: 'add', item: m })} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside aria-label="Cart" className="sticky top-4 hidden md:block">
          {cartPanel}
        </aside>
      </div>

      {/* Phones / portrait: the cart is a bottom bar that opens full screen. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card p-3 md:hidden">
        <Button className="h-14 w-full justify-between px-4 text-base" onClick={() => setCartOpen(true)} disabled={lines.length === 0}>
          <span className="flex items-center gap-2">
            <ShoppingCartIcon aria-hidden /> Cart · {cartCount(cart)}
          </span>
          <span className="font-mono tabular-nums">{formatMoney(due)}</span>
        </Button>
      </div>
      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="bottom" className="h-[100dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Cart</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">{cartPanel}</div>
        </SheetContent>
      </Sheet>

      <PaymentSheet
        open={paying}
        onOpenChange={setPaying}
        total={total}
        credit={credit}
        pending={checkout.isPending}
        error={payError}
        onConfirm={confirm}
      />
    </div>
  );
}

function ItemCard({ item, disabled, onAdd }: { item: MenuItem; disabled: boolean; onAdd: () => void }) {
  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={disabled}
      aria-label={`Add ${item.name}, ${formatMoney(item.basePrice)}`}
      className="flex min-h-[88px] w-full flex-col justify-between gap-2 rounded-[10px] border bg-card p-3 text-left transition-colors hover:border-saffron hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-saffron active:translate-y-px disabled:pointer-events-none disabled:opacity-50"
    >
      <span className="line-clamp-2 text-base font-medium leading-snug">{item.name}</span>
      <MoneyText minor={item.basePrice} className="text-sm text-ink-muted" />
    </button>
  );
}

function CartPanel({
  lines,
  cart,
  total,
  credit,
  advances,
  linked,
  onLink,
  dispatch,
  canCharge,
  hasStale,
  onCharge,
}: {
  lines: PricedLine[];
  cart: CartState;
  total: number;
  credit: number;
  advances: Booking[];
  linked: Booking | null;
  onLink: (id: string | null) => void;
  dispatch: Dispatch<CartAction>;
  canCharge: boolean;
  hasStale: boolean;
  onCharge: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      {lines.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-center">
          <ShoppingCartIcon className="mb-3 size-8 text-ink-faint" strokeWidth={1.75} aria-hidden />
          <p className="font-medium">Cart is empty</p>
          <p className="text-sm text-ink-muted">Tap a dish to add it.</p>
        </div>
      ) : (
        <ul className="flex max-h-[45vh] flex-col divide-y overflow-y-auto">
          {lines.map((l) => (
            <li
              key={l.menuItemId}
              className={cn('flex flex-col gap-2 py-3', l.stale && 'rounded-[10px] border border-chili/40 bg-chili/8 px-3')}
              data-stale={l.stale || undefined}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{l.name}</p>
                  {l.stale ? (
                    <p className="flex items-center gap-1 text-xs font-medium text-chili">
                      <TriangleAlertIcon className="size-3.5" aria-hidden /> No longer on sale
                    </p>
                  ) : (
                    <p className="font-mono text-xs tabular-nums text-ink-muted">{formatMoney(l.unitPrice)} each</p>
                  )}
                </div>
                {!l.stale && <MoneyText minor={l.unitPrice * l.quantity} className="text-base font-medium" />}
              </div>
              <div className="flex items-center justify-between">
                {l.stale ? (
                  <span />
                ) : (
                  <QtyStepper
                    value={l.quantity}
                    label={l.name}
                    onChange={(quantity) => dispatch({ type: 'setQty', menuItemId: l.menuItemId, quantity })}
                  />
                )}
                <Button
                  variant="ghost"
                  className="min-h-12 px-3 text-chili hover:text-chili"
                  onClick={() => dispatch({ type: 'remove', menuItemId: l.menuItemId })}
                  aria-label={`Remove ${l.name}`}
                >
                  <Trash2Icon aria-hidden /> Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="customer-phone">Phone (optional)</Label>
        <Input
          id="customer-phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={cart.phone}
          onChange={(e) => dispatch({ type: 'setPhone', phone: e.target.value })}
          className="h-12 text-base"
        />
      </div>

      {(advances.length > 0 || linked) && (
        <AdvancePicker advances={advances} linked={linked} onLink={onLink} />
      )}

      {credit > 0 && linked && (
        <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t pt-3 text-sm">
          <dt className="text-ink-muted">Bill</dt>
          <dd className="text-right">
            <MoneyText minor={total} />
          </dd>
          <dt className="text-herb">
            Advance · {linked.tableCode} {linked.customerName}
          </dt>
          <dd className="text-right font-mono tabular-nums text-herb">−{formatMoney(credit)}</dd>
        </dl>
      )}
      <div className="flex items-end justify-between border-t pt-3">
        <span className="text-sm text-ink-muted">{credit > 0 ? 'To pay' : 'Total'}</span>
        <MoneyText minor={total - credit} className="text-[56px] leading-none font-semibold" />
      </div>
      {hasStale && <p className="text-sm text-chili">Remove items that are no longer on sale to charge.</p>}
      <Button
        onClick={onCharge}
        disabled={!canCharge}
        className="h-16 w-full bg-saffron text-xl font-semibold text-foreground hover:bg-saffron/90"
      >
        Charge {formatMoney(total - credit)}
      </Button>
    </div>
  );
}

function AdvancePicker({
  advances,
  linked,
  onLink,
}: {
  advances: Booking[];
  linked: Booking | null;
  onLink: (id: string | null) => void;
}) {
  const items = [
    { value: NO_BOOKING, label: 'No booking' },
    ...advances.map((b) => ({
      value: b.id,
      label: `${b.tableCode} · ${b.customerName} · ${formatMoney(b.fee?.amount ?? 0)}`,
    })),
  ];
  return (
    <div className="space-y-1.5">
      <Label htmlFor="advance-booking">Advance from booking</Label>
      <Select items={items} value={linked?.id ?? NO_BOOKING} onValueChange={(v) => onLink(typeof v === 'string' && v !== NO_BOOKING ? v : null)}>
        <SelectTrigger id="advance-booking" className="h-12 w-full text-base">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((i) => (
            <SelectItem key={i.value} value={i.value}>
              {i.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" aria-busy="true" aria-label="Loading menu">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-[88px] rounded-[10px]" />
      ))}
    </div>
  );
}

function PosSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
      <GridSkeleton />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
