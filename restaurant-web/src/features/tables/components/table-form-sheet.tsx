'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/shared/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api-client';
import type { DiningTable } from '../api';
import { useCreateTable, useUpdateTable } from '../hooks';
import { tableFormSchema, type TableFormInput, type TableFormValues } from '../schemas';

const EMPTY: TableFormInput = { code: '', capacity: '4', isActive: true };
const FIELDS = ['code', 'capacity'] as const;
const isField = (p: string): p is (typeof FIELDS)[number] => (FIELDS as readonly string[]).includes(p);

/** Create (table = null) or edit a table of one branch. Tables are switched off, never deleted. */
export function TableFormSheet({
  open,
  onOpenChange,
  branchId,
  table,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: string;
  table: DiningTable | null;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl">{table ? `Edit table ${table.code}` : 'New table'}</SheetTitle>
          <SheetDescription>Table codes are unique within the branch.</SheetDescription>
        </SheetHeader>
        <TableForm key={table?.id ?? `new-${branchId}`} branchId={branchId} table={table} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function TableForm({ branchId, table, onDone }: { branchId: string; table: DiningTable | null; onDone: () => void }) {
  const create = useCreateTable();
  const update = useUpdateTable();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TableFormInput, unknown, TableFormValues>({
    resolver: zodResolver(tableFormSchema),
    defaultValues: table ? { code: table.code, capacity: String(table.capacity), isActive: table.isActive } : EMPTY,
  });

  const onSubmit = handleSubmit(async (v) => {
    try {
      if (table) {
        await update.mutateAsync({ id: table.id, body: v });
        toast.success(`Table ${v.code} updated`);
      } else {
        await create.mutateAsync({ branchId, body: { code: v.code, capacity: v.capacity } });
        toast.success(`Table ${v.code} added`);
      }
      onDone();
    } catch (e) {
      const details = e instanceof ApiError && (e.status === 409 || e.status === 422) ? (e.details ?? []) : [];
      const mapped = details.filter((d) => isField(d.path));
      mapped.forEach((d) => isField(d.path) && setError(d.path, { message: d.message }));
      if (mapped.length === 0) toast.error(e instanceof ApiError ? e.message : 'Could not save the table.');
    }
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4 px-4" noValidate>
      <FormField id="code" label="Table code" error={errors.code?.message} help="Shown on bookings, e.g. T1 or Patio 2.">
        <Input id="code" className="font-mono uppercase" maxLength={12} {...register('code')} aria-invalid={!!errors.code} />
      </FormField>
      <FormField id="capacity" label="Seats" error={errors.capacity?.message}>
        <Input
          id="capacity"
          type="number"
          inputMode="numeric"
          min={1}
          max={50}
          className="font-mono tabular-nums"
          {...register('capacity')}
          aria-invalid={!!errors.capacity}
        />
      </FormField>
      {table && (
        <div className="flex items-center justify-between gap-4 rounded-[10px] border bg-surface-sunken px-4 py-3">
          <div>
            <Label htmlFor="isActive">In use</Label>
            <p className="text-xs text-ink-muted">Switched-off tables cannot take new bookings.</p>
          </div>
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => <Switch id="isActive" checked={field.value} onCheckedChange={field.onChange} />}
          />
        </div>
      )}
      <SheetFooter className="mt-auto px-0">
        <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : table ? 'Save changes' : 'Add table'}
        </Button>
      </SheetFooter>
    </form>
  );
}
