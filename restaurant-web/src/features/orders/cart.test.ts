import { describe, expect, it } from 'vitest';
import { EMPTY_CART, cartCount, cartReducer, cartTotal, parseStoredCart, type CartState } from './cart';

const kacchi = { id: 'k', name: 'Kacchi', basePrice: 45000 };
const borhani = { id: 'b', name: 'Borhani', basePrice: 8050 };
const run = (...actions: Parameters<typeof cartReducer>[1][]): CartState => actions.reduce(cartReducer, EMPTY_CART);

describe('cart', () => {
  it('adding the same item increases its quantity; totals are integer poisha', () => {
    const s = run({ type: 'add', item: kacchi }, { type: 'add', item: borhani }, { type: 'add', item: kacchi });
    expect(s.lines.map((l) => [l.menuItemId, l.quantity])).toEqual([['k', 2], ['b', 1]]);
    expect(cartTotal(s)).toBe(98050);
    expect(cartCount(s)).toBe(3);
  });

  it('quantity is clamped to 1..999 and 0 removes the line', () => {
    let s = run({ type: 'add', item: borhani }, { type: 'setQty', menuItemId: 'b', quantity: 5000 });
    expect(s.lines[0]?.quantity).toBe(999);
    s = cartReducer(s, { type: 'setQty', menuItemId: 'b', quantity: 0 });
    expect(s.lines).toEqual([]);
  });

  it('remove, phone and clear', () => {
    let s = run({ type: 'add', item: kacchi }, { type: 'add', item: borhani }, { type: 'setPhone', phone: '017' });
    s = cartReducer(s, { type: 'remove', menuItemId: 'k' });
    expect(s.lines.map((l) => l.menuItemId)).toEqual(['b']);
    expect(s.phone).toBe('017');
    expect(cartReducer(s, { type: 'clear' })).toEqual(EMPTY_CART);
  });

  it('restores a stored cart, dropping malformed lines', () => {
    const raw = JSON.stringify({
      lines: [
        { menuItemId: 'k', name: 'Kacchi', unitPrice: 45000, quantity: 2 },
        { menuItemId: 'x', name: 'Bad', unitPrice: 1.5, quantity: 1 },
        { menuItemId: 'y', name: 'Bad', unitPrice: 100, quantity: 0 },
      ],
      phone: '01711',
    });
    expect(parseStoredCart(raw)).toEqual({ lines: [{ menuItemId: 'k', name: 'Kacchi', unitPrice: 45000, quantity: 2 }], phone: '01711' });
    expect(parseStoredCart('not json')).toEqual(EMPTY_CART);
    expect(parseStoredCart(null)).toEqual(EMPTY_CART);
  });
});
