'use client';

import { ArchiveIcon, BuildingIcon, CircleSlashIcon, PencilIcon, PlusIcon, TableIcon, UsersIcon } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/features/auth/hooks';
import type { Branch } from '@/features/branches/api';
import { useBranches } from '@/features/branches/hooks';
import { cn } from '@/lib/utils';
import type { DiningTable } from '../api';
import { useTables } from '../hooks';
import { TableFormSheet } from './table-form-sheet';

const DESCRIPTION = 'Dining tables guests can be seated at or booked onto. Switch a table off instead of deleting it.';

/** Admin: any branch of the tenant, chosen in the page header (`?branchId=` preselects). */
export function AdminTablesView({ initialBranchId }: { initialBranchId?: string }) {
  const branches = useBranches('ALL');
  const [picked, setPicked] = useState<string | undefined>(initialBranchId);
  const list = branches.data ?? [];
  const branch =
    list.find((b) => b.id === picked) ?? list.find((b) => b.status === 'ACTIVE') ?? list[0] ?? null;

  if (branches.isPending) return <Frame><LoadingRows /></Frame>;
  if (branches.isError) {
    return (
      <Frame>
        <ErrorCard message="Could not load branches." onRetry={() => void branches.refetch()} />
      </Frame>
    );
  }
  if (!branch) {
    return (
      <Frame>
        <EmptyState
          icon={BuildingIcon}
          title="Add a branch first"
          description="Tables belong to a branch, so create a branch before adding tables."
          action={
            <Button render={<Link href="/admin/branches" />} nativeButton={false}>
              Go to branches
            </Button>
          }
        />
      </Frame>
    );
  }
  return (
    <TablesPanel
      branchId={branch.id}
      archived={branch.status === 'ARCHIVED'}
      selector={<BranchSelect branches={list} value={branch.id} onChange={setPicked} />}
    />
  );
}

/** Counter: only the signed-in counter's own branch (the server enforces this too). */
export function CounterTablesView() {
  const me = useMe();
  const branchId = me.data?.user.branchId ?? null;
  if (me.isPending) return <Frame><LoadingRows /></Frame>;
  if (!branchId) {
    return (
      <Frame>
        <ErrorCard message="Could not find your branch. Sign in again." onRetry={() => void me.refetch()} />
      </Frame>
    );
  }
  return <TablesPanel branchId={branchId} archived={false} />;
}

function Frame({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <PageHeader title="Tables" description={DESCRIPTION} actions={actions} />
      {children}
    </>
  );
}

function TablesPanel({ branchId, archived, selector }: { branchId: string; archived: boolean; selector?: ReactNode }) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DiningTable | null>(null);
  const query = useTables(branchId);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (t: DiningTable) => {
    setEditing(t);
    setFormOpen(true);
  };

  return (
    <Frame
      actions={
        <>
          {selector}
          <Button onClick={openCreate} className="h-9" disabled={archived}>
            <PlusIcon aria-hidden /> New table
          </Button>
        </>
      }
    >
      {archived && (
        <p role="note" className="mb-4 flex items-center gap-2 rounded-[10px] border bg-surface-sunken px-4 py-3 text-sm text-ink-muted">
          <ArchiveIcon className="size-4" strokeWidth={1.75} aria-hidden />
          This branch is archived: its tables are kept for reports, but no new tables can be added.
        </p>
      )}
      {query.isPending ? (
        <LoadingRows />
      ) : query.isError ? (
        <ErrorCard message="Could not load tables." onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          icon={TableIcon}
          title="No tables yet"
          description={archived ? 'This archived branch never had tables.' : 'Add the tables guests sit at, like T1 for 4 people.'}
          action={
            archived ? undefined : (
              <Button onClick={openCreate}>
                <PlusIcon aria-hidden /> Add your first table
              </Button>
            )
          }
        />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
          {query.data.map((t) => (
            <li
              key={t.id}
              className={cn('flex flex-col gap-2 rounded-[10px] border bg-card p-4', !t.isActive && 'opacity-60')}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-mono text-xl font-semibold tabular-nums">{t.code}</p>
                {!t.isActive && <StatusBadge icon={CircleSlashIcon} label="Inactive" tone="muted" />}
              </div>
              <p className="flex items-center gap-1.5 text-sm text-ink-muted">
                <UsersIcon className="size-4" strokeWidth={1.75} aria-hidden />
                <span className="font-mono tabular-nums">{t.capacity}</span> {t.capacity === 1 ? 'seat' : 'seats'}
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="mt-auto min-h-11 self-start"
                onClick={() => openEdit(t)}
                aria-label={`Edit table ${t.code}`}
              >
                <PencilIcon aria-hidden /> Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
      <TableFormSheet open={formOpen} onOpenChange={setFormOpen} branchId={branchId} table={editing} />
    </Frame>
  );
}

function BranchSelect({ branches, value, onChange }: { branches: Branch[]; value: string; onChange: (v: string) => void }) {
  const items = branches.map((b) => ({ value: b.id, label: b.status === 'ARCHIVED' ? `${b.name} (archived)` : b.name }));
  return (
    <Select items={items} value={value} onValueChange={(v) => typeof v === 'string' && onChange(v)}>
      <SelectTrigger className="w-52" aria-label="Branch">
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

function LoadingRows() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3" aria-busy="true" aria-label="Loading tables">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-28 rounded-[10px]" />
      ))}
    </div>
  );
}
