'use client';

import { ArrowRightLeftIcon, KeyRoundIcon, PencilIcon, PowerIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { ErrorCard } from '@/components/shared/error-card';
import { StaffAvatar } from '@/components/shared/staff-avatar';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import type { Staff } from '../api';
import { useStaffDetail } from '../hooks';
import { StaffBadges } from './staff-badges';

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });

export type StaffAction = 'edit' | 'transfer' | 'toggle' | 'password';

/** Read-only profile with transfer history; actions hand off to the page's sheets/dialogs. */
export function StaffDetailSheet({
  staffId,
  onClose,
  onAction,
}: {
  staffId: string | null;
  onClose: () => void;
  onAction: (action: StaffAction, staff: Staff) => void;
}) {
  const detail = useStaffDetail(staffId);
  const s = detail.data;
  return (
    <Sheet open={staffId !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        {detail.isPending ? (
          <div className="space-y-4 p-4" aria-busy="true" aria-label="Loading staff member">
            <Skeleton className="size-24 rounded-full" />
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : detail.isError || !s ? (
          <div className="p-4">
            <SheetTitle className="sr-only">Staff member</SheetTitle>
            <ErrorCard message="Could not load this staff member." onRetry={() => void detail.refetch()} />
          </div>
        ) : (
          <>
            <SheetHeader className="items-start gap-3">
              <StaffAvatar name={s.name} url={s.avatarUrl} size="lg" />
              <div>
                <SheetTitle className="text-xl">{s.name}</SheetTitle>
                <SheetDescription>{s.designation ?? (s.type === 'COUNTER' ? 'Counter staff' : 'General staff')}</SheetDescription>
              </div>
              <StaffBadges staff={s} />
            </SheetHeader>

            <div className="flex flex-wrap gap-2 px-4">
              <Button variant="outline" size="sm" onClick={() => onAction('edit', s)}>
                <PencilIcon aria-hidden /> Edit
              </Button>
              <Button variant="outline" size="sm" onClick={() => onAction('transfer', s)}>
                <ArrowRightLeftIcon aria-hidden /> Transfer
              </Button>
              {s.type === 'COUNTER' && (
                <Button variant="outline" size="sm" onClick={() => onAction('password', s)}>
                  <KeyRoundIcon aria-hidden /> Reset password
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onAction('toggle', s)}
                className={s.isActive ? 'text-chili hover:text-chili' : undefined}
              >
                <PowerIcon aria-hidden /> {s.isActive ? 'Deactivate' : 'Activate'}
              </Button>
            </div>

            <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 px-4 py-4 text-sm">
              <Row label="Branch">{s.branch.name}{s.branch.status === 'ARCHIVED' && <span className="text-ink-muted"> (archived)</span>}</Row>
              {s.email && <Row label="Login email">{s.email}</Row>}
              <Row label="Phone">{s.phone ?? '—'}</Row>
              <Row label="Home address">{s.homeAddress ?? '—'}</Row>
              <Row label="Notes">{s.notes ? <span className="whitespace-pre-line">{s.notes}</span> : '—'}</Row>
              <Row label="Added">{dateTime.format(new Date(s.createdAt))}</Row>
            </dl>

            <section aria-labelledby="transfer-history" className="border-t px-4 py-4">
              <h3 id="transfer-history" className="mb-2 text-sm font-semibold">
                Transfer history
              </h3>
              {s.transfers.length === 0 ? (
                <p className="text-sm text-ink-muted">Never transferred. Has worked at {s.branch.name} since joining.</p>
              ) : (
                <ol className="space-y-2">
                  {s.transfers.map((t) => (
                    <li key={t.id} className="rounded-md bg-surface-sunken px-3 py-2 text-sm">
                      <span className="font-medium">{t.from.name}</span> → <span className="font-medium">{t.to.name}</span>
                      <div className="text-xs text-ink-muted">{dateTime.format(new Date(t.at))}</div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}
