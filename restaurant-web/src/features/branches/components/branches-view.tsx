'use client';

import { ArchiveIcon, ArchiveRestoreIcon, BuildingIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { Branch, BranchStatusFilter } from '../api';
import { useBranches } from '../hooks';
import { ArchiveBranchDialog } from './archive-branch-dialog';
import { BranchFormSheet } from './branch-form-sheet';
import { BranchStatusBadge } from './branch-status-badge';

const FILTERS: { value: BranchStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'ARCHIVED', label: 'Archived' },
];

export function BranchesView() {
  const [status, setStatus] = useState<BranchStatusFilter>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [toggling, setToggling] = useState<Branch | null>(null);
  const query = useBranches(status);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (b: Branch) => {
    setEditing(b);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Branches"
        description="Locations your counters sell from. Archive a branch instead of deleting it."
        actions={
          <Button onClick={openCreate} className="h-9">
            <PlusIcon aria-hidden /> New branch
          </Button>
        }
      />

      <div role="radiogroup" aria-label="Filter by status" className="mb-4 inline-flex rounded-[10px] border bg-surface-sunken p-1">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="radio"
            aria-checked={status === f.value}
            onClick={() => setStatus(f.value)}
            className={cn(
              'rounded-md px-3 py-1 text-sm font-medium text-ink-muted transition-colors focus-visible:outline-2 focus-visible:outline-saffron',
              status === f.value && 'bg-card text-foreground shadow-xs',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {query.isPending ? (
        <LoadingRows />
      ) : query.isError ? (
        <ErrorCard message="Could not load branches." onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        status === 'ALL' ? (
          <EmptyState
            icon={BuildingIcon}
            title="No branches yet"
            description="Add your first branch so you can set up staff, menu and counters."
            action={
              <Button onClick={openCreate}>
                <PlusIcon aria-hidden /> Add your first branch
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={status === 'ARCHIVED' ? ArchiveIcon : BuildingIcon}
            title={status === 'ARCHIVED' ? 'No archived branches' : 'No active branches'}
            description="Try another filter."
          />
        )
      ) : (
        <BranchList branches={query.data} onEdit={openEdit} onToggle={setToggling} />
      )}

      <BranchFormSheet open={formOpen} onOpenChange={setFormOpen} branch={editing} />
      <ArchiveBranchDialog branch={toggling} onClose={() => setToggling(null)} />
    </>
  );
}

function RowActions({ branch, onEdit, onToggle }: { branch: Branch; onEdit: () => void; onToggle: () => void }) {
  const archived = branch.status === 'ARCHIVED';
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit ${branch.name}`}>
        <PencilIcon aria-hidden /> Edit
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={onToggle}
        className={archived ? undefined : 'text-chili hover:text-chili'}
        aria-label={`${archived ? 'Unarchive' : 'Archive'} ${branch.name}`}
      >
        {archived ? <ArchiveRestoreIcon aria-hidden /> : <ArchiveIcon aria-hidden />}
        {archived ? 'Unarchive' : 'Archive'}
      </Button>
    </div>
  );
}

function BranchList({
  branches,
  onEdit,
  onToggle,
}: {
  branches: Branch[];
  onEdit: (b: Branch) => void;
  onToggle: (b: Branch) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-[10px] border bg-card md:block">
        <table className="w-full text-sm">
          <thead className="bg-surface-sunken text-left text-xs font-medium text-ink-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Name</th>
              <th className="px-4 py-2.5 font-medium">Address</th>
              <th className="px-4 py-2.5 font-medium">Prefix</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 text-right font-medium">Staff</th>
              <th className="px-4 py-2.5">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {branches.map((b) => (
              <tr key={b.id} className={cn('border-t transition-colors hover:bg-surface-sunken/60', b.status === 'ARCHIVED' && 'text-ink-muted')}>
                <td className="px-4 py-3 font-medium">
                  {b.name}
                  {b.phone && <div className="text-xs font-normal text-ink-muted">{b.phone}</div>}
                </td>
                <td className="max-w-xs truncate px-4 py-3" title={b.address}>
                  {b.address}
                </td>
                <td className="px-4 py-3 font-mono tabular-nums">{b.receiptPrefix}</td>
                <td className="px-4 py-3">
                  <BranchStatusBadge status={b.status} />
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-faint" title="Staff are managed on the Staff page">
                  —
                </td>
                <td className="px-2 py-2">
                  <RowActions branch={b} onEdit={() => onEdit(b)} onToggle={() => onToggle(b)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Mobile cards */}
      <ul className="flex flex-col gap-3 md:hidden">
        {branches.map((b) => (
          <li key={b.id} className="rounded-[10px] border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium">{b.name}</p>
                <p className="text-sm text-ink-muted">{b.address}</p>
                <p className="mt-1 font-mono text-xs tabular-nums text-ink-muted">Prefix {b.receiptPrefix}</p>
              </div>
              <BranchStatusBadge status={b.status} />
            </div>
            <div className="mt-2 border-t pt-2">
              <RowActions branch={b} onEdit={() => onEdit(b)} onToggle={() => onToggle(b)} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function LoadingRows() {
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border bg-card p-4" aria-busy="true" aria-label="Loading branches">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-5 flex-1" />
          <Skeleton className="h-5 w-12" />
          <Skeleton className="h-5 w-20" />
        </div>
      ))}
    </div>
  );
}
