import { sumMinor } from '@/lib/money';

/** Display copy of the menu price; the server recomputes every amount at checkout. */
export type CartLine = { menuItemId: string; name: string; unitPrice: number; quantity: number };
export type CartState = { lines: CartLine[]; phone: string };

export const MAX_QTY = 999;
export const MAX_LINES = 100;
export const EMPTY_CART: CartState = { lines: [], phone: '' };

export type CartAction =
  | { type: 'add'; item: { id: string; name: string; basePrice: number } }
  | { type: 'setQty'; menuItemId: string; quantity: number }
  | { type: 'remove'; menuItemId: string }
  | { type: 'setPhone'; phone: string }
  | { type: 'clear' };

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add': {
      const { id, name, basePrice } = action.item;
      const existing = state.lines.find((l) => l.menuItemId === id);
      if (existing) {
        return cartReducer(state, { type: 'setQty', menuItemId: id, quantity: existing.quantity + 1 });
      }
      if (state.lines.length >= MAX_LINES) return state;
      return { ...state, lines: [...state.lines, { menuItemId: id, name, unitPrice: basePrice, quantity: 1 }] };
    }
    case 'setQty': {
      if (action.quantity < 1) return cartReducer(state, { type: 'remove', menuItemId: action.menuItemId });
      const quantity = Math.min(MAX_QTY, Math.trunc(action.quantity));
      return { ...state, lines: state.lines.map((l) => (l.menuItemId === action.menuItemId ? { ...l, quantity } : l)) };
    }
    case 'remove':
      return { ...state, lines: state.lines.filter((l) => l.menuItemId !== action.menuItemId) };
    case 'setPhone':
      return { ...state, phone: action.phone };
    case 'clear':
      return EMPTY_CART;
  }
}

export const lineTotal = (l: CartLine): number => l.unitPrice * l.quantity;
export const cartTotal = (s: CartState): number => sumMinor(s.lines.map(lineTotal));
export const cartCount = (s: CartState): number => s.lines.reduce((n, l) => n + l.quantity, 0);

/** Restores a cart saved in sessionStorage; anything malformed means an empty cart. */
export function parseStoredCart(raw: string | null): CartState {
  if (!raw) return EMPTY_CART;
  try {
    const v = JSON.parse(raw) as unknown;
    if (typeof v !== 'object' || v === null) return EMPTY_CART;
    const { lines, phone } = v as { lines?: unknown; phone?: unknown };
    if (!Array.isArray(lines)) return EMPTY_CART;
    const valid = lines.filter(
      (l): l is CartLine =>
        typeof l === 'object' &&
        l !== null &&
        typeof (l as CartLine).menuItemId === 'string' &&
        typeof (l as CartLine).name === 'string' &&
        Number.isSafeInteger((l as CartLine).unitPrice) &&
        Number.isSafeInteger((l as CartLine).quantity) &&
        (l as CartLine).quantity >= 1 &&
        (l as CartLine).quantity <= MAX_QTY,
    );
    return { lines: valid.slice(0, MAX_LINES), phone: typeof phone === 'string' ? phone : '' };
  } catch {
    return EMPTY_CART;
  }
}
