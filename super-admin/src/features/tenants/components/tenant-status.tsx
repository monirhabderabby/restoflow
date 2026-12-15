import { CheckCircle2, CircleAlert, PauseCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Tenant } from "../api";

export function TenantStatus({ tenant }: { tenant: Tenant }) {
  if (!tenant.isActive)
    return (
      <Badge variant="outline" className="gap-1 text-ink-muted">
        <PauseCircle className="size-3" /> Suspended
      </Badge>
    );
  if (tenant.adminCount === 0)
    return (
      <Badge
        variant="outline"
        className="gap-1 border-warn/40 bg-warn/10 text-warn"
      >
        <CircleAlert className="size-3" /> Needs admin
      </Badge>
    );
  return (
    <Badge
      variant="outline"
      className="gap-1 border-herb/40 bg-herb/10 text-herb"
    >
      <CheckCircle2 className="size-3" /> Admin created
    </Badge>
  );
}
