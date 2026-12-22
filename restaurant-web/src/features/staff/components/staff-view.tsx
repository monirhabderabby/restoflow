'use client';

import { ArrowRightLeftIcon, BuildingIcon, ChevronLeftIcon, ChevronRightIcon, PencilIcon, PlusIcon, UsersIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { PageHeader } from '@/components/shared/page-header';
import { SegmentedControl } from '@/components/shared/segmented-control';
import { StaffAvatar } from '@/components/shared/staff-avatar';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { Branch } from '@/features/branches/api';
import { useBranches } from '@/features/branches/hooks';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { Staff, StaffStatusFilter, StaffType } from '../api';
import { useSetStaffActive, useStaffList } from '../hooks';
import { ResetPasswordDialog } from './reset-password-dialog';
import { StaffBadges } from './staff-badges';
import { StaffDetailSheet, type StaffAction } from './staff-detail-sheet';
import { StaffFormSheet } from './staff-form-sheet';
import { TransferDialog } from './transfer-dialog';

const PAGE_SIZE = 20;
const ALL = 'ALL';
const TYPE_FILTERS = [
  { value: ALL, label: 'All' },
  { value: 'COUNTER', label: 'Counter' },
  { value: 'GENERAL', label: 'General' },
] as const;
const STATUS_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
] as const satisfies readonly { value: StaffStatusFilter; label: string }[];

export function StaffView({ initialBranchId }: { initialBranchId?: string }) {
  const [branchId, setBranchId] = useState<string>(initialBranchId ?? ALL);
  const [type, setType] = useState<StaffType | typeof ALL>(ALL);
  const [status, setStatus] = useState<StaffStatusFilter>('ALL');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [transferring, setTransferring] = useState<Staff | null>(null);
  const [toggling, setToggling] = useState<Staff | null>(null);
  const [resetting, setResetting] = useState<Staff | null>(null);

  const branches = useBranches('ALL');
  const list = useStaffList({
    branchId: branchId === ALL ? undefined : branchId,
    type: type === ALL ? undefined : type,
    status,
    page,
    pageSize: PAGE_SIZE,
  });

  // Any filter change starts again at page 1.
  const filter =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (s: Staff) => {
    setEditing(s);
    setFormOpen(true);
  };
  const onAction = (action: StaffAction, s: Staff) => {
    if (action === 'edit') openEdit(s);
    if (action === 'transfer') setTransferring(s);
    if (action === 'toggle') setToggling(s);
    if (action === 'password') setResetting(s);
  };

  const branchList = branches.data ?? [];
  const hasActiveBranch = branchList.some((b) => b.status === 'ACTIVE');
  const filtered = branchId !== ALL || type !== ALL || status !== 'ALL';

  return (
    <>
      <PageHeader
        title="Staff"
        description="Counter staff sign in to the POS at one branch. General staff are kept on the roster only."
        actions={
          <Button onClick={openCreate} className="h-9" disabled={!hasActiveBranch}>
            <PlusIcon aria-hidden /> New staff
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <BranchFilter branches={branchList} value={branchId} onChange={filter(setBranchId)} />
        <SegmentedControl label="Filter by type" options={TYPE_FILTERS} value={type} onChange={filter(setType)} />
        <SegmentedControl label="Filter by status" options={STATUS_FILTERS} value={status} onChange={filter(setStatus)} />
      </div>

      {branches.isPending || list.isPending ? (
        <LoadingRows />
      ) : list.isError || branches.isError ? (
        <ErrorCard
          message="Could not load staff."
          onRetry={() => {
            void list.refetch();
            void branches.refetch();
          }}
        />
      ) : !hasActiveBranch && list.data.meta.total === 0 ? (
        <EmptyState
          icon={BuildingIcon}
          title="Add a branch first"
          description="Staff work at a branch, so create an active branch before adding people."
          action={
            <Button render={<Link href="/admin/branches" />} nativeButton={false}>
              Go to branches
            </Button>
          }
        />
      ) : list.data.data.length === 0 ? (
        filtered ? (
          <EmptyState icon={UsersIcon} title="No staff match these filters" description="Try another branch, type or status." />
        ) : (
          <EmptyState
            icon={UsersIcon}
            title="No staff yet"
            description="Add a counter login for your cashier, then your waiters, chefs and cleaners."
            action={
              <Button onClick={openCreate}>
                <PlusIcon aria-hidden /> Add your first staff member
              </Button>
            }
          />
        )
      ) : (
        <>
          <StaffList staff={list.data.data} onView={(s) => setViewingId(s.id)} onEdit={openEdit} onTransfer={setTransferring} />
          <Pagination page={page} total={list.data.meta.total} onPage={setPage} />
        </>
      )}

      <StaffFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        staff={editing}
        branches={branchList}
        defaultBranchId={branchId === ALL ? undefined : branchId}
      />
      <StaffDetailSheet staffId={viewingId} onClose={() => setViewingId(null)} onAction={onAction} />
      <TransferDialog staff={transferring} branches={branchList} onClose={() => setTransferring(null)} />
      <ResetPasswordDialog staff={resetting} onClose={() => setResetting(null)} />
      <ToggleActiveDialog staff={toggling} onClose={() => setToggling(null)} />
    </>
  );
}

function BranchFilter({ branches, value, onChange }: { branches: Branch[]; value: string; onChange: (v: string) => void }) {
  const items = [{ value: ALL, label: 'All branches' }, ...branches.map((b) => ({ value: b.id, label: b.name }))];
  return (
    <Select items={items} value={value} onValueChange={(v) => typeof v === 'string' && onChange(v)}>
      <SelectTrigger className="w-48" aria-label="Filter by branch">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ToggleActiveDialog({ staff, onClose }: { staff: Staff | null; onClose: () => void }) {
  const setActive = useSetStaffActive();
  const deactivating = staff?.isActive ?? false;
  const confirm = async () => {
    if (!staff) return;
    try {
      await setActive.mutateAsync({ id: staff.id, active: !deactivating });
      toast.success(deactivating ? `${staff.name} deactivated` : `${staff.name} is active again`);
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not update the staff member.');
    }
  };
  const counter = staff?.type === 'COUNTER';
  return (
    <ConfirmDialog
      open={staff !== null}
      onOpenChange={(o) => !o && onClose()}
      title={deactivating ? `Deactivate ${staff?.name ?? 'staff member'}?` : `Activate ${staff?.name ?? 'staff member'}?`}
      description={
        deactivating ? (
          <ul className="list-disc space-y-1 pl-4">
            {counter && <li>They are signed out and cannot sign in to the counter.</li>}
            <li>Their profile and past orders are kept.</li>
            <li>You can activate them again at any time.</li>
          </ul>
        ) : (
          <p>{counter ? 'They can sign in to the counter again with their existing password.' : 'They return to the active roster.'}</p>
        )
      }
      confirmLabel={deactivating ? 'Deactivate' : 'Activate'}
      pendingLabel={deactivating ? 'Deactivating…' : 'Activating…'}
      destructive={deactivating}
      pending={setActive.isPending}
      onConfirm={() => void confirm()}
    />
  );
}

function RowActions({ staff, onEdit, onTransfer }: { staff: Staff; onEdit: () => void; onTransfer: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit ${staff.name}`}>
        <PencilIcon aria-hidden /> Edit
      </Button>
      <Button variant="ghost" size="sm" onClick={onTransfer} aria-label={`Transfer ${staff.name}`}>
        <ArrowRightLeftIcon aria-hidden /> Transfer
      </Button>
    </div>
  );
}

function NameCell({ staff, onView }: { staff: Staff; onView: () => void }) {
  return (
    <button type="button" onClick={onView} aria-label={`View ${staff.name}`} className="flex items-center gap-3 text-left hover:underline focus-visible:outline-2 focus-visible:outline-saffron">
      <StaffAvatar name={staff.name} url={staff.avatarUrl} />
      <span>
        <span className="block font-medium">{staff.name}</span>
        {staff.designation && <span className="block text-xs text-ink-muted">{staff.designation}</span>}
      </span>
    </button>
  );
}

function StaffList({
  staff,
  onView,
  onEdit,
  onTransfer,
}: {
  staff: Staff[];
  onView: (s: Staff) => void;
  onEdit: (s: Staff) => void;
  onTransfer: (s: Staff) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-[10px] border bg-card md:block">
        <table className="w-full text-sm">
          <thead className="bg-surface-sunken text-left text-xs font-medium text-ink-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Name</th>
              <th className="px-4 py-2.5 font-medium">Type</th>
              <th className="px-4 py-2.5 font-medium">Branch</th>
              <th className="px-4 py-2.5 font-medium">Phone</th>
              <th className="px-4 py-2.5">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id} className={cn('border-t transition-colors hover:bg-surface-sunken/60', !s.isActive && 'text-ink-muted')}>
                <td className="px-4 py-2.5">
                  <NameCell staff={s} onView={() => onView(s)} />
                </td>
                <td className="px-4 py-2.5">
                  <StaffBadges staff={s} />
                </td>
                <td className="px-4 py-2.5">{s.branch.name}</td>
                <td className="px-4 py-2.5 font-mono tabular-nums">{s.phone ?? '—'}</td>
                <td className="px-2 py-2">
                  <RowActions staff={s} onEdit={() => onEdit(s)} onTransfer={() => onTransfer(s)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Mobile cards */}
      <ul className="flex flex-col gap-3 md:hidden">
        {staff.map((s) => (
          <li key={s.id} className={cn('rounded-[10px] border bg-card p-4', !s.isActive && 'text-ink-muted')}>
            <NameCell staff={s} onView={() => onView(s)} />
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <StaffBadges staff={s} />
              <span className="text-ink-muted">{s.branch.name}</span>
            </div>
            <div className="mt-2 border-t pt-2">
              <RowActions staff={s} onEdit={() => onEdit(s)} onTransfer={() => onTransfer(s)} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Pagination({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages === 1) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  return (
    <nav aria-label="Staff pages" className="mt-4 flex items-center justify-end gap-3 text-sm text-ink-muted">
      <span className="font-mono tabular-nums">
        {from}–{to} of {total}
      </span>
      <Button variant="outline" size="sm" onClick={() => onPage(page - 1)} disabled={page === 1} aria-label="Previous page">
        <ChevronLeftIcon aria-hidden />
      </Button>
      <Button variant="outline" size="sm" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page">
        <ChevronRightIcon aria-hidden />
      </Button>
    </nav>
  );
}

function LoadingRows() {
  return (
    <div className="flex flex-col gap-3 rounded-[10px] border bg-card p-4" aria-busy="true" aria-label="Loading staff">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 flex-1" />
        </div>
      ))}
    </div>
  );
}
