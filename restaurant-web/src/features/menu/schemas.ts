import { z } from 'zod';
import { parseTaka } from '@/lib/money';

/** Server cap is 100,000,000 poisha (৳1,000,000). */
export const MAX_PRICE_POISHA = 100_000_000;

/** Mirrors backend rules for instant feedback; the server stays the authority. Price stays text until submit. */
export const menuItemFormSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(80, 'At most 80 characters'),
  category: z.string().trim().min(1, 'Choose or type a category').max(40, 'At most 40 characters'),
  price: z.string().refine((v) => {
    const minor = parseTaka(v);
    return minor !== null && minor <= MAX_PRICE_POISHA;
  }, 'Enter a price in taka, e.g. 250 or 250.50'),
});
export type MenuItemFormValues = z.infer<typeof menuItemFormSchema>;

export type MenuGroup<T> = { category: string; items: T[] };

/** Groups items by category (already sorted by the server) after a case-insensitive name/category search. */
export function groupMenu<T extends { name: string; category: string }>(items: T[], search: string): MenuGroup<T>[] {
  const q = search.trim().toLowerCase();
  const groups = new Map<string, T[]>();
  for (const item of items) {
    if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) continue;
    const list = groups.get(item.category) ?? [];
    list.push(item);
    groups.set(item.category, list);
  }
  return [...groups].map(([category, list]) => ({ category, items: list }));
}
