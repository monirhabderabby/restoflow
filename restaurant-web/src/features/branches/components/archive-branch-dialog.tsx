'use client';

import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { ApiError } from '@/lib/api-client';
import type { Branch } from '../api';
import { useSetArchived } from '../hooks';

export function ArchiveBranchDialog({ branch, onClose }: { branch: Branch | null; onClose: () => void }) {
  const setArchived = useSetArchived();
  const archiving = branch?.status === 'ACTIVE';

  const confirm = async () => {
    if (!branch) return;
    try {
      await setArchived.mutateAsync({ id: branch.id, archived: archiving });
      toast.success(archiving ? `${branch.name} archived` : `${branch.name} is active again`);
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not update the branch.');
    }
  };

  return (
    <ConfirmDialog
      open={branch !== null}
      onOpenChange={(o) => !o && onClose()}
      title={archiving ? `Archive ${branch?.name ?? 'branch'}?` : `Unarchive ${branch?.name ?? 'branch'}?`}
      description={
        archiving ? (
          <ul className="list-disc space-y-1 pl-4">
            <li>No new orders or bookings can be made at this branch.</li>
            <li>Its sales history stays in finance reports.</li>
            <li>You can unarchive it at any time.</li>
          </ul>
        ) : (
          <p>The branch can take orders and bookings again.</p>
        )
      }
      confirmLabel={archiving ? 'Archive branch' : 'Unarchive branch'}
      pendingLabel={archiving ? 'Archiving…' : 'Unarchiving…'}
      destructive={archiving}
      pending={setArchived.isPending}
      onConfirm={() => void confirm()}
    />
  );
}
