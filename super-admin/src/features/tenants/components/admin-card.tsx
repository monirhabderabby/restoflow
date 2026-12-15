"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api-client";
import type { Tenant } from "../api";
import { useCreateAdmin } from "../hooks";
import { adminFormSchema, type AdminFormValues } from "../schemas";

export function AdminCard({ tenant }: { tenant: Tenant }) {
  const create = useCreateAdmin(tenant.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AdminFormValues>({ resolver: zodResolver(adminFormSchema) });

  const onSubmit = handleSubmit(async (v) => {
    try {
      await create.mutateAsync(v);
      toast.success("Initial admin created");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409)
        setError("email", { message: e.message });
      else toast.error("Could not create the admin. Please try again.");
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Initial admin</CardTitle>
        <CardDescription>
          The restaurant owner&apos;s login for this tenant.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {tenant.admin ? (
          <div className="flex items-center gap-3">
            <UserCheck className="size-5 text-herb" />
            <div>
              <p className="font-medium">{tenant.admin.email}</p>
              <p className="text-xs text-ink-muted">
                Password is stored hashed and cannot be viewed.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="admin-email">Email</Label>
              <Input
                id="admin-email"
                type="email"
                autoComplete="off"
                {...register("email")}
                aria-invalid={!!errors.email}
              />
              {errors.email && (
                <p className="text-xs text-chili">{errors.email.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-password">Password</Label>
              <Input
                id="admin-password"
                type="password"
                autoComplete="new-password"
                {...register("password")}
                aria-invalid={!!errors.password}
              />
              {errors.password ? (
                <p className="text-xs text-chili">{errors.password.message}</p>
              ) : (
                <p className="text-xs text-ink-muted">
                  At least 10 characters. Share it with the owner securely.
                </p>
              )}
            </div>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating…" : "Create admin"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
