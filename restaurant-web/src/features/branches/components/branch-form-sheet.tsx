'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ApiError } from '@/lib/api-client';
import type { Branch } from '../api';
import { useCreateBranch, useUpdateBranch } from '../hooks';
import { branchFormSchema, suggestPrefix, type BranchFormValues } from '../schemas';

const EMPTY: BranchFormValues = { name: '', address: '', phone: '', receiptPrefix: '' };
const FIELDS = ['name', 'address', 'phone', 'receiptPrefix'] as const;
const isField = (p: string): p is (typeof FIELDS)[number] => (FIELDS as readonly string[]).includes(p);

/** Create (branch = null) or edit. The receipt prefix is fixed after creation. */
export function BranchFormSheet({
  open,
  onOpenChange,
  branch,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branch: Branch | null;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl">{branch ? 'Edit branch' : 'New branch'}</SheetTitle>
          <SheetDescription>
            {branch ? 'Update the branch details shown on receipts.' : 'Add a location where your counters sell.'}
          </SheetDescription>
        </SheetHeader>
        {/* Keyed so each open starts from that branch's values (no reset effect). */}
        <BranchForm key={branch?.id ?? 'new'} branch={branch} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function BranchForm({ branch, onDone }: { branch: Branch | null; onDone: () => void }) {
  const isEdit = branch !== null;
  const create = useCreateBranch();
  const update = useUpdateBranch();
  const [prefixTouched, setPrefixTouched] = useState(isEdit);
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BranchFormValues>({
    resolver: zodResolver(branchFormSchema),
    defaultValues: branch
      ? { name: branch.name, address: branch.address, phone: branch.phone ?? '', receiptPrefix: branch.receiptPrefix }
      : EMPTY,
  });

  const onSubmit = handleSubmit(async (v) => {
    try {
      if (branch) {
        await update.mutateAsync({
          id: branch.id,
          body: { name: v.name, address: v.address, phone: v.phone === '' ? null : v.phone },
        });
        toast.success(`${v.name} updated`);
      } else {
        await create.mutateAsync({
          name: v.name,
          address: v.address,
          receiptPrefix: v.receiptPrefix,
          ...(v.phone ? { phone: v.phone } : {}),
        });
        toast.success(`${v.name} created`);
      }
      onDone();
    } catch (e) {
      const fieldErrors = e instanceof ApiError && (e.status === 409 || e.status === 422) ? (e.details ?? []) : [];
      const mapped = fieldErrors.filter((d) => isField(d.path));
      mapped.forEach((d) => isField(d.path) && setError(d.path, { message: d.message }));
      if (mapped.length === 0) toast.error(e instanceof ApiError ? e.message : 'Could not save the branch.');
    }
  });

  const name = register('name');
  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4 px-4" noValidate>
      <Field id="name" label="Branch name" error={errors.name?.message}>
        <Input
          id="name"
          {...name}
          onChange={(e) => {
            void name.onChange(e);
            if (!prefixTouched) setValue('receiptPrefix', suggestPrefix(e.target.value));
          }}
          aria-invalid={!!errors.name}
        />
      </Field>
      <Field id="address" label="Address" error={errors.address?.message}>
        <Input id="address" {...register('address')} aria-invalid={!!errors.address} />
      </Field>
      <Field id="phone" label="Phone" optional error={errors.phone?.message}>
        <Input id="phone" type="tel" inputMode="tel" {...register('phone')} aria-invalid={!!errors.phone} />
      </Field>
      <Field
        id="receiptPrefix"
        label="Receipt prefix"
        error={errors.receiptPrefix?.message}
        help={
          isEdit
            ? 'Fixed once the branch is created, so receipt numbers stay unique.'
            : '2–5 letters printed before every receipt number, e.g. GUL-000123. Cannot be changed later.'
        }
      >
        <Input
          id="receiptPrefix"
          className="font-mono uppercase tabular-nums"
          maxLength={5}
          readOnly={isEdit}
          disabled={isEdit}
          {...register('receiptPrefix', { onChange: () => setPrefixTouched(true) })}
          aria-invalid={!!errors.receiptPrefix}
        />
      </Field>
      <SheetFooter className="mt-auto px-0">
        <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create branch'}
        </Button>
      </SheetFooter>
    </form>
  );
}

function Field({
  id,
  label,
  optional,
  help,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  help?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label} {optional && <span className="text-ink-faint">(optional)</span>}
      </Label>
      {children}
      {help && !error && <p className="text-xs text-ink-muted">{help}</p>}
      {error && (
        <p role="alert" className="text-xs text-chili">
          {error}
        </p>
      )}
    </div>
  );
}
