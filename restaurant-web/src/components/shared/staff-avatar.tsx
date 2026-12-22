import { cn } from '@/lib/utils';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((p) => p?.[0] ?? '').join('').toUpperCase() || '?';
}

const SIZES = { sm: 'size-10 text-sm', lg: 'size-24 text-2xl' } as const;

/** 40 / 96 px circle; initials when there is no photo (design.md). */
export function StaffAvatar({
  name,
  url,
  size = 'sm',
  className,
}: {
  name: string;
  url: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-saffron/15 font-heading font-bold text-saffron-deep',
        SIZES[size],
        className,
      )}
      aria-hidden
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
