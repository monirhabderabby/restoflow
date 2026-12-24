import type { ReactNode } from 'react';

/** One headline figure: label, 28 px mono value, optional short note (design.md §3). */
export function StatCard({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="rounded-[10px] border bg-card p-5">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="mt-1 font-mono text-[28px] leading-[34px] font-semibold break-words tabular-nums">{value}</dd>
      {note && <dd className="mt-1 text-xs text-ink-muted">{note}</dd>}
    </div>
  );
}
