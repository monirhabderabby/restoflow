'use client';

import { ArrowRightIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Branch } from '@/features/branches/api';
import { ApiError } from '@/lib/api-client';
import type { Staff } from '../api';
import { useTransferStaff } from '../hooks';

export function TransferDialog({ staff, branches, onClose }: { staff: Staff | null; branches: Branch[]; onClose: () => void }) {
  return (
    <Dialog open={staff !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        {/* Keyed so the chosen branch resets for each person. */}
        {staff && <TransferForm key={staff.id} staff={staff} branches={branches} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function TransferForm({ staff, branches, onClose }: { staff: Staff; branches: Branch[]; onClose: () => void }) {
  const transfer = useTransferStaff();
  const targets = branches.filter((b) => b.status === 'ACTIVE' && b.id !== staff.branch.id);
  const items = targets.map((b) => ({ value: b.id, label: b.name }));
  const [to, setTo] = useState<string | null>(null);

  const confirm = async () => {
    if (!to) return;
    try {
      const res = await transfer.mutateAsync({ id: staff.id, toBranchId: to });
      toast.success(`${staff.name} moved to ${res.branch.name}`);
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not transfer the staff member.');
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg">Transfer {staff.name}</DialogTitle>
        <DialogDescription render={<div />}>
          <ul className="list-disc space-y-1 pl-4">
            <li>They work at the new branch from now on{staff.type === 'COUNTER' ? ', starting with their next action at the counter' : ''}.</li>
            <li>Past orders stay with the branch and staff member that made them.</li>
            <li>The move is kept in their transfer history.</li>
          </ul>
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <p className="flex items-center gap-2 text-sm text-ink-muted">
          {staff.branch.name} <ArrowRightIcon className="size-4" aria-hidden /> {items.find((i) => i.value === to)?.label ?? '…'}
        </p>
        <Label htmlFor="transfer-to">New branch</Label>
        {items.length === 0 ? (
          <p className="text-sm text-ink-muted">There is no other active branch to move them to.</p>
        ) : (
          <Select items={items} value={to} onValueChange={(v) => typeof v === 'string' && setTo(v)}>
            <SelectTrigger id="transfer-to" className="w-full">
              <SelectValue placeholder="Choose a branch" />
            </SelectTrigger>
            <SelectContent>
              {items.map((b) => (
                <SelectItem key={b.value} value={b.value}>
                  {b.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={transfer.isPending}>
          Cancel
        </Button>
        <Button onClick={() => void confirm()} disabled={!to || transfer.isPending}>
          {transfer.isPending ? 'Transferring…' : 'Transfer'}
        </Button>
      </DialogFooter>
    </>
  );
}
