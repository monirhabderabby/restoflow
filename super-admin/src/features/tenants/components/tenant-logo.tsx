import { cn } from "@/lib/utils";

export function TenantLogo({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border bg-white",
        className,
      )}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={`${name} logo`}
          className="size-full object-contain p-1"
        />
      ) : (
        <span className="font-heading font-bold">
          {name.slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  );
}
