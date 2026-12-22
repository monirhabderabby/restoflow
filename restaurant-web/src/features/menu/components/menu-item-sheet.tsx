'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/shared/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ApiError } from '@/lib/api-client';
import { parseTaka, toTakaInput } from '@/lib/money';
import type { MenuItem } from '../api';
import { useCreateMenuItem, useMenuCategories, useUpdateMenuItem } from '../hooks';
import { menuItemFormSchema, type MenuItemFormValues } from '../schemas';

const EMPTY: MenuItemFormValues = { name: '', category: '', price: '' };
const FIELDS = ['name', 'category'] as const;
const isField = (p: string): p is (typeof FIELDS)[number] => (FIELDS as readonly string[]).includes(p);

/** Create (item = null) or edit. A price change only affects new orders (receipts keep a snapshot). */
export function MenuItemSheet({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: MenuItem | null;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl">{item ? 'Edit item' : 'New item'}</SheetTitle>
          <SheetDescription>
            {item ? 'Price changes apply to new orders only.' : 'Add a dish or drink to the menu of every branch.'}
          </SheetDescription>
        </SheetHeader>
        <MenuItemForm key={item?.id ?? 'new'} item={item} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function MenuItemForm({ item, onDone }: { item: MenuItem | null; onDone: () => void }) {
  const create = useCreateMenuItem();
  const update = useUpdateMenuItem();
  const categories = useMenuCategories();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MenuItemFormValues>({
    resolver: zodResolver(menuItemFormSchema),
    defaultValues: item ? { name: item.name, category: item.category, price: toTakaInput(item.basePrice) } : EMPTY,
  });

  const onSubmit = handleSubmit(async (v) => {
    const basePrice = parseTaka(v.price);
    if (basePrice === null) return; // unreachable: the schema already checked it
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, body: { name: v.name, category: v.category, basePrice } });
        toast.success(`${v.name} updated`);
      } else {
        await create.mutateAsync({ name: v.name, category: v.category, basePrice });
        toast.success(`${v.name} added to the menu`);
      }
      onDone();
    } catch (e) {
      const details = e instanceof ApiError && (e.status === 409 || e.status === 422) ? (e.details ?? []) : [];
      const mapped = details.filter((d) => isField(d.path));
      mapped.forEach((d) => isField(d.path) && setError(d.path, { message: d.message }));
      if (details.some((d) => d.path === 'basePrice')) setError('price', { message: 'Enter a valid price' });
      if (mapped.length === 0 && !details.some((d) => d.path === 'basePrice')) {
        toast.error(e instanceof ApiError ? e.message : 'Could not save the item.');
      }
    }
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4 px-4" noValidate>
      <FormField id="name" label="Item name" error={errors.name?.message}>
        <Input id="name" {...register('name')} aria-invalid={!!errors.name} />
      </FormField>
      <FormField
        id="category"
        label="Category"
        error={errors.category?.message}
        help="Pick an existing category or type a new one."
      >
        <Input id="category" list="menu-categories" autoComplete="off" {...register('category')} aria-invalid={!!errors.category} />
        <datalist id="menu-categories">
          {(categories.data ?? []).map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </FormField>
      <FormField id="price" label="Price (৳)" error={errors.price?.message} help="In taka, up to 2 decimals, e.g. 250.50.">
        <Input
          id="price"
          inputMode="decimal"
          className="font-mono tabular-nums"
          {...register('price')}
          aria-invalid={!!errors.price}
        />
      </FormField>
      <SheetFooter className="mt-auto px-0">
        <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : item ? 'Save changes' : 'Add item'}
        </Button>
      </SheetFooter>
    </form>
  );
}
