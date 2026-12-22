import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';

/** Label + control + help or error text (errors announced via role=alert). */
export function FormField({
  id,
  label,
  optional,
  help,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  help?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label} {optional && <span className="text-ink-faint">(optional)</span>}
      </Label>
      {children}
      {help && !error && <p className="text-xs text-ink-muted">{help}</p>}
      {error && (
        <p role="alert" className="text-xs text-chili">
          {error}
        </p>
      )}
    </div>
  );
}
