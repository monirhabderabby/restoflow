"use client";

import { Building2, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { NewTenantSheet } from "@/features/tenants/components/new-tenant-sheet";
import { TenantLogo } from "@/features/tenants/components/tenant-logo";
import { TenantStatus } from "@/features/tenants/components/tenant-status";
import { useTenants } from "@/features/tenants/hooks";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "restoflow.app";

export default function TenantsPage() {
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError, refetch } = useTenants();
  const newButton = (
    <Button
      className="bg-saffron text-foreground hover:bg-saffron/90"
      onClick={() => setOpen(true)}
    >
      <Plus className="size-4" /> New tenant
    </Button>
  );

  return (
    <div>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Tenants</h1>
          <p className="text-sm text-ink-muted">
            Restaurants provisioned on Restoflow.
          </p>
        </div>
        {newButton}
      </div>

      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      )}
      {isError && (
        <div className="rounded-2xl border bg-card p-6 text-center">
          <p className="mb-3 text-sm text-ink-muted">
            Couldn&apos;t load tenants.
          </p>
          <Button variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}
      {data && data.length === 0 && (
        <EmptyState
          icon={Building2}
          title="No tenants yet"
          description="Create the first restaurant, then give it an admin login."
          action={newButton}
        />
      )}
      {data && data.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((t) => (
            <Link
              key={t.id}
              href={`/tenants/${t.id}`}
              className="group rounded-2xl border bg-card p-5 outline-none transition-colors hover:border-saffron focus-visible:ring-2 focus-visible:ring-saffron"
            >
              <div className="flex items-start gap-3">
                <TenantLogo name={t.name} logoUrl={t.logoUrl} />
                <div className="min-w-0">
                  <h2 className="truncate font-heading text-lg font-semibold">
                    {t.name}
                  </h2>
                  <p className="tabular truncate text-xs text-ink-muted">
                    {t.subdomain}.{ROOT_DOMAIN}
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <TenantStatus tenant={t} />
              </div>
            </Link>
          ))}
        </div>
      )}
      <NewTenantSheet open={open} onOpenChange={setOpen} />
    </div>
  );
}
