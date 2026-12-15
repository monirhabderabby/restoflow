"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Tenant } from "../api";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "restoflow.app";

export function DeploymentEnvCard({ tenant }: { tenant: Tenant }) {
  const [copied, setCopied] = useState(false);
  const snippet = `NEXT_PUBLIC_TENANT_ID=${tenant.id}\nNEXT_PUBLIC_APP_DOMAIN=${tenant.subdomain}.${ROOT_DOMAIN}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Deployment env</CardTitle>
        <CardDescription>
          Set these in this restaurant&apos;s <code>restaurant-web</code>{" "}
          deployment.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <pre className="tabular overflow-x-auto rounded-lg bg-surface-sunken p-4 text-xs leading-6">
          {snippet}
        </pre>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={async () => {
            await navigator.clipboard.writeText(snippet);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? (
            <Check className="size-3.5" />
          ) : (
            <Copy className="size-3.5" />
          )}{" "}
          {copied ? "Copied" : "Copy"}
        </Button>
      </CardContent>
    </Card>
  );
}
