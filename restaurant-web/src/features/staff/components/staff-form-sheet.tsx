'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRoundIcon } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/shared/form-field';
import { ImageUpload } from '@/components/shared/image-upload';
import { SegmentedControl } from '@/components/shared/segmented-control';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import type { Branch } from '@/features/branches/api';
import { ApiError } from '@/lib/api-client';
import type { Staff, StaffType } from '../api';
import { useCreateStaff, useUpdateStaff } from '../hooks';
import { emptyStaffForm, staffFormSchema, staffToForm, toCreateBody, toUpdateBody, type StaffFormValues } from '../schemas';

const TYPES = [
  { value: 'COUNTER', label: 'Counter' },
  { value: 'GENERAL', label: 'General' },
] as const satisfies readonly { value: StaffType; label: string }[];

const FIELDS = ['branchId', 'name', 'designation', 'phone', 'homeAddress', 'notes', 'avatarUrl', 'email', 'password'] as const;
type FieldName = (typeof FIELDS)[number];
/** API paths -> form fields (credentials are nested in the request body). */
function toField(path: string): FieldName | null {
  if (path === 'credentials' || path === 'credentials.email') return 'email';
  if (path === 'credentials.password') return 'password';
  return (FIELDS as readonly string[]).includes(path) ? (path as FieldName) : null;
}

/** Create (staff = null) or edit a profile. Type is fixed after creation; branch changes go through Transfer. */
export function StaffFormSheet({
  open,
  onOpenChange,
  staff,
  branches,
  defaultBranchId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: Staff | null;
  branches: Branch[];
  defaultBranchId?: string;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl">{staff ? 'Edit staff profile' : 'New staff member'}</SheetTitle>
          <SheetDescription>
            {staff
              ? 'Update profile details. Use Transfer to move them to another branch.'
              : 'Counter staff sign in to run the POS. General staff are kept on the roster only.'}
          </SheetDescription>
        </SheetHeader>
        {/* Keyed so each open starts from that person's values (no reset effect). */}
        <StaffForm
          key={staff?.id ?? 'new'}
          staff={staff}
          branches={branches}
          defaultBranchId={defaultBranchId}
          onDone={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

function StaffForm({
  staff,
  branches,
  defaultBranchId,
  onDone,
}: {
  staff: Staff | null;
  branches: Branch[];
  defaultBranchId?: string;
  onDone: () => void;
}) {
  const create = useCreateStaff();
  const update = useUpdateStaff();
  // New staff can only join an active branch (archived branches take no new activity).
  const activeBranches = branches.filter((b) => b.status === 'ACTIVE');
  const initialBranch = activeBranches.find((b) => b.id === defaultBranchId)?.id ?? activeBranches[0]?.id ?? '';
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<StaffFormValues>({
    resolver: zodResolver(staffFormSchema),
    defaultValues: staff ? staffToForm(staff) : emptyStaffForm('COUNTER', initialBranch),
  });
  const type = useWatch({ control, name: 'type' });
  const name = useWatch({ control, name: 'name' });

  const onSubmit = handleSubmit(async (v) => {
    try {
      if (staff) {
        await update.mutateAsync({ id: staff.id, body: toUpdateBody(v) });
        toast.success(`${v.name} updated`);
      } else {
        await create.mutateAsync(toCreateBody(v));
        toast.success(v.type === 'COUNTER' ? `${v.name} can now sign in at the counter` : `${v.name} added to the roster`);
      }
      onDone();
    } catch (e) {
      const details = e instanceof ApiError && (e.status === 409 || e.status === 422) ? (e.details ?? []) : [];
      let mapped = 0;
      for (const d of details) {
        const field = toField(d.path);
        if (field) {
          setError(field, { message: d.message });
          mapped += 1;
        }
      }
      if (mapped === 0) toast.error(e instanceof ApiError ? e.message : 'Could not save the staff member.');
    }
  });

  const branchItems = (staff ? branches : activeBranches).map((b) => ({ value: b.id, label: b.name }));

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4 px-4" noValidate>
      {!staff && (
        <div className="space-y-1.5">
          <span className="text-sm font-medium">
            Staff type
          </span>
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <SegmentedControl label="Staff type" options={TYPES} value={field.value} onChange={field.onChange} className="flex w-full [&>button]:flex-1" />
            )}
          />
          <p className="text-xs text-ink-muted">
            {type === 'COUNTER' ? 'Gets a login for the POS at one branch.' : 'Waiter, chef, cleaner… listed on the roster, never signs in.'}
          </p>
        </div>
      )}

      <Controller
        control={control}
        name="avatarUrl"
        render={({ field }) => <ImageUpload name={name} value={field.value} onChange={field.onChange} />}
      />

      <FormField id="name" label="Full name" error={errors.name?.message}>
        <Input id="name" {...register('name')} aria-invalid={!!errors.name} />
      </FormField>

      <FormField
        id="branchId"
        label="Branch"
        error={errors.branchId?.message}
        help={staff ? 'Use Transfer to move them to another branch.' : undefined}
      >
        <Controller
          control={control}
          name="branchId"
          render={({ field }) => (
            <Select items={branchItems} value={field.value} onValueChange={(v) => typeof v === 'string' && field.onChange(v)} disabled={!!staff}>
              <SelectTrigger id="branchId" className="w-full" aria-invalid={!!errors.branchId}>
                <SelectValue placeholder="Choose a branch" />
              </SelectTrigger>
              <SelectContent>
                {branchItems.map((b) => (
                  <SelectItem key={b.value} value={b.value}>
                    {b.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>

      <FormField id="designation" label="Designation" optional error={errors.designation?.message}>
        <Input id="designation" placeholder={type === 'COUNTER' ? 'Cashier' : 'Waiter, chef, cleaner…'} {...register('designation')} />
      </FormField>
      <FormField id="phone" label="Phone" optional error={errors.phone?.message}>
        <Input id="phone" type="tel" inputMode="tel" {...register('phone')} aria-invalid={!!errors.phone} />
      </FormField>
      <FormField id="homeAddress" label="Home address" optional error={errors.homeAddress?.message}>
        <Input id="homeAddress" {...register('homeAddress')} aria-invalid={!!errors.homeAddress} />
      </FormField>
      <FormField id="notes" label="Notes" optional error={errors.notes?.message}>
        <Textarea id="notes" rows={3} {...register('notes')} />
      </FormField>

      {type === 'COUNTER' &&
        (staff ? (
          <p className="flex items-center gap-2 rounded-md bg-surface-sunken px-3 py-2 text-sm text-ink-muted">
            <KeyRoundIcon className="size-4" aria-hidden /> Signs in as <span className="font-medium text-foreground">{staff.email}</span>
          </p>
        ) : (
          <fieldset className="space-y-4 rounded-[10px] border p-4">
            <legend className="px-1 text-sm font-medium">Counter login</legend>
            <FormField id="email" label="Email" error={errors.email?.message}>
              <Input id="email" type="email" autoComplete="off" {...register('email')} aria-invalid={!!errors.email} />
            </FormField>
            <FormField id="password" label="Password" error={errors.password?.message} help="At least 10 characters. Share it with them in person.">
              <Input id="password" type="password" autoComplete="new-password" {...register('password')} aria-invalid={!!errors.password} />
            </FormField>
          </fieldset>
        ))}

      <SheetFooter className="mt-auto px-0">
        <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : staff ? 'Save changes' : 'Add staff member'}
        </Button>
      </SheetFooter>
    </form>
  );
}
