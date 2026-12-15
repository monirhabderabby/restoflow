import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 font-heading text-xl font-bold tracking-tight",
        className,
      )}
    >
      <span>Restoflow</span>
      <span aria-hidden className="size-2 rounded-full bg-saffron" />
    </div>
  );
}
