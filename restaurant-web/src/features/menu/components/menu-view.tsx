'use client';

import { EyeOffIcon, PencilIcon, PlusIcon, SearchIcon, SoupIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { MoneyText } from '@/components/shared/money-text';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { MenuItem } from '../api';
import { useMenuItems, useSetMenuItemActive } from '../hooks';
import { groupMenu } from '../schemas';
import { MenuItemSheet } from './menu-item-sheet';

export function MenuView() {
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const query = useMenuItems();

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (m: MenuItem) => {
    setEditing(m);
    setFormOpen(true);
  };

  const groups = query.data ? groupMenu(query.data, search) : [];

  return (
    <>
      <PageHeader
        title="Menu"
        description="One menu for every branch. Switch an item off to hide it from the POS; past receipts keep their prices."
        actions={
          <Button onClick={openCreate} className="h-9">
            <PlusIcon aria-hidden /> New item
          </Button>
        }
      />

      {query.isPending ? (
        <LoadingRows />
      ) : query.isError ? (
        <ErrorCard message="Could not load the menu." onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          icon={SoupIcon}
          title="No menu items yet"
          description="Add the dishes and drinks your counters sell, grouped by category."
          action={
            <Button onClick={openCreate}>
              <PlusIcon aria-hidden /> Add your first dish
            </Button>
          }
        />
      ) : (
        <>
          <div className="relative mb-4 max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items or categories"
              aria-label="Search menu"
              className="pl-9"
            />
          </div>
          {groups.length === 0 ? (
            <EmptyState icon={SearchIcon} title="No items match your search" description="Try another name or category." />
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map((g) => (
                <section key={g.category} aria-labelledby={`cat-${g.category}`}>
                  <h2 id={`cat-${g.category}`} className="mb-2 flex items-baseline gap-2 text-base font-semibold">
                    {g.category}
                    <span className="font-mono text-xs font-normal tabular-nums text-ink-muted">{g.items.length}</span>
                  </h2>
                  <ul className="divide-y overflow-hidden rounded-[10px] border bg-card">
                    {g.items.map((m) => (
                      <MenuRow key={m.id} item={m} onEdit={() => openEdit(m)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      <MenuItemSheet open={formOpen} onOpenChange={setFormOpen} item={editing} />
    </>
  );
}

function MenuRow({ item, onEdit }: { item: MenuItem; onEdit: () => void }) {
  const setActive = useSetMenuItemActive();

  const toggle = (isActive: boolean, withUndo = true) => {
    setActive.mutate(
      { id: item.id, isActive },
      {
        onSuccess: () => {
          if (!withUndo) return;
          toast(isActive ? `${item.name} is back on the POS` : `${item.name} hidden from the POS`, {
            action: { label: 'Undo', onClick: () => toggle(!isActive, false) },
          });
        },
        onError: (e) => toast.error(e instanceof ApiError ? e.message : `Could not update ${item.name}.`),
      },
    );
  };

  return (
    <li className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3', !item.isActive && 'text-ink-muted')}>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{item.name}</p>
      </div>
      {!item.isActive && <StatusBadge icon={EyeOffIcon} label="Hidden from POS" tone="muted" />}
      <MoneyText minor={item.basePrice} className="w-28 text-right text-sm" />
      <Switch
        checked={item.isActive}
        onCheckedChange={(checked) => toggle(checked)}
        aria-label={`Sell ${item.name} on the POS`}
      />
      <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit ${item.name}`}>
        <PencilIcon aria-hidden /> Edit
      </Button>
    </li>
  );
}

function LoadingRows() {
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border bg-card p-4" aria-busy="true" aria-label="Loading menu">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-5 flex-1" />
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-11" />
        </div>
      ))}
    </div>
  );
}
