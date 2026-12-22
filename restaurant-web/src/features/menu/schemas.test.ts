import { describe, expect, it } from 'vitest';
import { groupMenu, menuItemFormSchema } from './schemas';

const ok = { name: 'Kacchi Biryani', category: 'Rice', price: '450' };

describe('menuItemFormSchema', () => {
  it('accepts taka with up to 2 decimals', () => {
    expect(menuItemFormSchema.safeParse(ok).success).toBe(true);
    expect(menuItemFormSchema.safeParse({ ...ok, price: '450.50' }).success).toBe(true);
    expect(menuItemFormSchema.safeParse({ ...ok, price: '0' }).success).toBe(true);
  });
  it('rejects negative, over-precise, empty and over-cap prices', () => {
    for (const price of ['-1', '1.234', '', '1000000.01']) {
      expect(menuItemFormSchema.safeParse({ ...ok, price }).success).toBe(false);
    }
  });
  it('requires a name and category', () => {
    expect(menuItemFormSchema.safeParse({ ...ok, name: ' a ' }).success).toBe(false);
    expect(menuItemFormSchema.safeParse({ ...ok, category: '  ' }).success).toBe(false);
  });
});

describe('groupMenu', () => {
  const items = [
    { name: 'Borhani', category: 'Drinks' },
    { name: 'Lassi', category: 'Drinks' },
    { name: 'Kacchi', category: 'Rice' },
  ];
  it('groups in server order', () => {
    expect(groupMenu(items, '')).toEqual([
      { category: 'Drinks', items: [items[0], items[1]] },
      { category: 'Rice', items: [items[2]] },
    ]);
  });
  it('searches name or category, ignoring case', () => {
    expect(groupMenu(items, 'LASS')).toEqual([{ category: 'Drinks', items: [items[1]] }]);
    expect(groupMenu(items, 'rice')).toEqual([{ category: 'Rice', items: [items[2]] }]);
    expect(groupMenu(items, 'zzz')).toEqual([]);
  });
});
