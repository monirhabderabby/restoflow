"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminCard } from "@/features/tenants/components/admin-card";
import { DeploymentEnvCard } from "@/features/tenants/components/deployment-env-card";
import { TenantLogo } from "@/features/tenants/components/tenant-logo";
import { TenantStatus } from "@/features/tenants/components/tenant-status";
import { useSetActive, useTenant } from "@/features/tenants/hooks";
import { ApiError } from "@/lib/api-client";

export default function TenantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data: tenant, isLoading, error, refetch } = useTenant(id);
  const setActive = useSetActive(id);

  if (isLoading) return <Skeleton className="h-64 rounded-2xl" />;
  if (error || !tenant) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <div className="rounded-2xl border bg-card p-6 text-center">
        <p className="mb-3 text-sm text-ink-muted">
          {missing ? "Tenant not found." : "Couldn't load this tenant."}
        </p>
        {missing ? (
          <Link href="/tenants" className="text-sm underline">
            Back to tenants
          </Link>
        ) : (
          <Button variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/tenants"
        className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Tenants
      </Link>
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4">
          <TenantLogo
            name={tenant.name}
            logoUrl={tenant.logoUrl}
            className="size-20"
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">{tenant.name}</h1>
            {tenant.slogan && (
              <p className="text-sm italic text-ink-muted">{tenant.slogan}</p>
            )}
            <p className="mt-1 text-sm">{tenant.hqAddress}</p>
            <p className="tabular text-xs text-ink-muted">{tenant.subdomain}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <TenantStatus tenant={tenant} />
            <Button
              variant="outline"
              size="sm"
              disabled={setActive.isPending}
              onClick={() =>
                setActive.mutate(!tenant.isActive, {
                  onSuccess: () =>
                    toast.success(
                      tenant.isActive
                        ? "Tenant suspended"
                        : "Tenant reactivated",
                    ),
                })
              }
            >
              {tenant.isActive ? "Suspend" : "Reactivate"}
            </Button>
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <AdminCard tenant={tenant} />
        <DeploymentEnvCard tenant={tenant} />
      </div>
    </div>
  );
}
