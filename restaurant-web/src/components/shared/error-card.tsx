import { AlertTriangleIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ErrorCard({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex max-w-sm flex-col items-center rounded-2xl border bg-card px-6 py-10 text-center">
      <AlertTriangleIcon className="mb-3 size-8 text-chili" strokeWidth={1.75} aria-hidden />
      <p className="text-sm">{message}</p>
      {onRetry && (
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
