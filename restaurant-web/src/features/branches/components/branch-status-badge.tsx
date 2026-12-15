import { ArchiveIcon, CheckCircle2Icon } from 'lucide-react';
import { StatusBadge } from '@/components/shared/status-badge';
import type { BranchStatus } from '../api';

export function BranchStatusBadge({ status }: { status: BranchStatus }) {
  return status === 'ACTIVE' ? (
    <StatusBadge icon={CheckCircle2Icon} label="Active" tone="herb" />
  ) : (
    <StatusBadge icon={ArchiveIcon} label="Archived" tone="warn" />
  );
}
