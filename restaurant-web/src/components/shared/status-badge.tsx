import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const tones = {
  herb: 'border-herb/40 bg-herb/12 text-herb',
  warn: 'border-warn/40 bg-warn/12 text-warn',
  chili: 'border-chili/40 bg-chili/12 text-chili',
  tamarind: 'border-tamarind/40 bg-tamarind/12 text-tamarind',
  muted: 'text-ink-muted',
} as const;

/** Status is never colour-only: icon + label, tinted at 12 % (design.md §3). */
export function StatusBadge({
  icon: Icon,
  label,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  tone: keyof typeof tones;
}) {
  return (
    <Badge variant="outline" className={cn('gap-1', tones[tone])}>
      <Icon className="size-3" strokeWidth={1.75} aria-hidden />
      {label}
    </Badge>
  );
}
