'use client';

import { ClockIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorCard } from '@/components/shared/error-card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { CUTOFF_HOURS, describeCutoff, hourLabel } from '../cutoff';
import { useTenantSettings, useUpdateSettings } from '../hooks';

const ITEMS = CUTOFF_HOURS.map((h) => ({ value: h, label: hourLabel(h) }));

export function CutoffForm() {
  const settings = useTenantSettings();

  if (settings.isPending) return <Skeleton className="h-56 max-w-xl rounded-[10px]" aria-label="Loading settings" />;
  if (settings.isError) return <ErrorCard message="Could not load settings." onRetry={() => void settings.refetch()} />;
  // Keyed so the local draft resets whenever the saved value changes.
  return <CutoffCard key={settings.data.cutoffHour} saved={settings.data.cutoffHour} />;
}

function CutoffCard({ saved }: { saved: number }) {
  const update = useUpdateSettings();
  const [hour, setHour] = useState(saved);

  const save = async () => {
    try {
      await update.mutateAsync({ cutoffHour: hour });
      toast.success(`Business day now starts at ${hourLabel(hour)}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not save settings.');
    }
  };

  return (
    <section aria-labelledby="cutoff-title" className="max-w-xl rounded-[10px] border bg-card p-5">
      <div className="flex items-center gap-2">
        <ClockIcon className="size-5 text-saffron-deep" strokeWidth={1.75} aria-hidden />
        <h2 id="cutoff-title" className="text-lg font-semibold">
          Business day cutoff
        </h2>
      </div>
      <p className="mt-1 text-sm text-ink-muted">
        Late-night sales count towards the day they started, so daily reports match how your restaurant works. Times are Bangladesh time.
      </p>
      <div className="mt-5 space-y-1.5">
        <Label htmlFor="cutoff-hour">Cutoff hour</Label>
        <Select items={ITEMS} value={hour} onValueChange={(v) => typeof v === 'number' && setHour(v)}>
          <SelectTrigger id="cutoff-hour" className="w-40 font-mono tabular-nums">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ITEMS.map((i) => (
              <SelectItem key={i.value} value={i.value} className="font-mono tabular-nums">
                {i.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-ink-muted" aria-live="polite">
          {describeCutoff(hour)}
        </p>
      </div>
      <div className="mt-5 flex justify-end">
        <Button onClick={() => void save()} disabled={hour === saved || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </section>
  );
}
