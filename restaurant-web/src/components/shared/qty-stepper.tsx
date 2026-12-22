'use client';

import { MinusIcon, PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Touch stepper (48 px targets, design.md §3). Going below 1 is the caller's "remove". */
export function QtyStepper({
  value,
  onChange,
  label,
  max = 999,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  max?: number;
}) {
  return (
    <div className="inline-flex items-center rounded-[10px] border bg-card" role="group" aria-label={`Quantity of ${label}`}>
      <Button variant="ghost" className="size-12 rounded-[10px]" onClick={() => onChange(value - 1)} aria-label={`One less ${label}`}>
        <MinusIcon aria-hidden />
      </Button>
      <span className="w-8 text-center font-mono text-base tabular-nums" aria-live="polite">
        {value}
      </span>
      <Button
        variant="ghost"
        className="size-12 rounded-[10px]"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={`One more ${label}`}
      >
        <PlusIcon aria-hidden />
      </Button>
    </div>
  );
}
