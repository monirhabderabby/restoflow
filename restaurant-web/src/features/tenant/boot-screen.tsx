import { BrandMark } from '@/components/shared/brand-mark';

export function BootScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <BrandMark className="animate-pulse" />
    </div>
  );
}
