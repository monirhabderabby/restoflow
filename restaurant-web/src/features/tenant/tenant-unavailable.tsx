import { StoreIcon } from 'lucide-react';
import { BrandMark } from '@/components/shared/brand-mark';

export function TenantUnavailable() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
      <BrandMark />
      <StoreIcon className="size-10 text-ink-faint" strokeWidth={1.75} aria-hidden />
      <div>
        <h1 className="text-2xl font-bold">This restaurant isn&apos;t available</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">
          We couldn&apos;t load this restaurant. Check the address, or try again in a moment.
        </p>
      </div>
    </main>
  );
}
