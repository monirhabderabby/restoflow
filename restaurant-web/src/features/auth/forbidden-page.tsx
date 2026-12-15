import { ShieldAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

export function ForbiddenPage({ home }: { home: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <ShieldAlertIcon className="size-10 text-chili" strokeWidth={1.75} aria-hidden />
      <h1 className="text-2xl font-bold">403 — Not allowed</h1>
      <p className="max-w-sm text-sm text-ink-muted">Your role can&apos;t open this page. Taking you back to your workspace…</p>
      <Link href={home} className={buttonVariants()}>
        Go now
      </Link>
    </main>
  );
}
