'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/shared/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api-client';
import type { Staff } from '../api';
import { useResetStaffPassword } from '../hooks';
import { resetPasswordSchema } from '../schemas';

export function ResetPasswordDialog({ staff, onClose }: { staff: Staff | null; onClose: () => void }) {
  return (
    <Dialog open={staff !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        {staff && <ResetForm key={staff.id} staff={staff} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ResetForm({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const reset = useResetStaffPassword();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ password: string }>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '' } });

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      await reset.mutateAsync({ id: staff.id, password });
      toast.success(`New password set for ${staff.name}`);
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not reset the password.');
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg">Reset password</DialogTitle>
        <DialogDescription>
          Set a new password for {staff.email}. The old password stops working for new sign-ins.
        </DialogDescription>
      </DialogHeader>
      <FormField id="new-password" label="New password" error={errors.password?.message} help="At least 10 characters.">
        <Input id="new-password" type="password" autoComplete="new-password" {...register('password')} aria-invalid={!!errors.password} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : 'Set password'}
        </Button>
      </DialogFooter>
    </form>
  );
}
