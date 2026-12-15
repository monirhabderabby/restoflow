"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { ImageUpload } from "@/components/shared/image-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ApiError } from "@/lib/api-client";
import { useCreateTenant } from "../hooks";
import { slugify, tenantFormSchema, type TenantFormValues } from "../schemas";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "restoflow.app";

export function NewTenantSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const create = useCreateTenant();
  const [slugTouched, setSlugTouched] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TenantFormValues>({
    resolver: zodResolver(tenantFormSchema),
    defaultValues: {
      logoUrl: "",
      name: "",
      hqAddress: "",
      subdomain: "",
      slogan: "",
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    try {
      const tenant = await create.mutateAsync({
        ...v,
        slogan: v.slogan || undefined,
      });
      toast.success(`${tenant.name} created`);
      reset();
      setSlugTouched(false);
      onOpenChange(false);
      router.push(`/tenants/${tenant.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409)
        setError("subdomain", { message: "This subdomain is already taken" });
      else if (e instanceof ApiError && e.status === 422 && e.details)
        e.details.forEach((d) =>
          setError(d.path as keyof TenantFormValues, { message: d.message }),
        );
      else toast.error("Could not create the tenant. Please try again.");
    }
  });

  const name = register("name");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl">New tenant</SheetTitle>
          <SheetDescription>
            Create a restaurant. You&apos;ll add its first admin next.
          </SheetDescription>
        </SheetHeader>
        <form
          onSubmit={onSubmit}
          className="flex flex-1 flex-col gap-4 px-4"
          noValidate
        >
          <div className="space-y-1.5">
            <Label>Logo</Label>
            <Controller
              control={control}
              name="logoUrl"
              render={({ field }) => (
                <ImageUpload
                  value={field.value || null}
                  onChange={(u) => field.onChange(u ?? "")}
                  invalid={!!errors.logoUrl}
                />
              )}
            />
            {errors.logoUrl && (
              <p className="text-xs text-chili">{errors.logoUrl.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="name">Restaurant name</Label>
            <Input
              id="name"
              {...name}
              onChange={(e) => {
                void name.onChange(e);
                if (!slugTouched)
                  setValue("subdomain", slugify(e.target.value), {
                    shouldValidate: false,
                  });
              }}
              aria-invalid={!!errors.name}
            />
            {errors.name && (
              <p className="text-xs text-chili">{errors.name.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="subdomain">Subdomain</Label>
            <div className="flex items-center gap-2">
              <Input
                id="subdomain"
                className="tabular"
                {...register("subdomain", {
                  onChange: () => setSlugTouched(true),
                })}
                aria-invalid={!!errors.subdomain}
              />
              <span className="shrink-0 text-sm text-ink-muted">
                .{ROOT_DOMAIN}
              </span>
            </div>
            {errors.subdomain && (
              <p className="text-xs text-chili">{errors.subdomain.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="hqAddress">HQ address</Label>
            <Input
              id="hqAddress"
              {...register("hqAddress")}
              aria-invalid={!!errors.hqAddress}
            />
            {errors.hqAddress && (
              <p className="text-xs text-chili">{errors.hqAddress.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="slogan">
              Slogan <span className="text-ink-faint">(optional)</span>
            </Label>
            <Input id="slogan" {...register("slogan")} />
            {errors.slogan && (
              <p className="text-xs text-chili">{errors.slogan.message}</p>
            )}
          </div>
          <SheetFooter className="mt-auto px-0">
            <Button
              type="submit"
              className="h-10 w-full bg-saffron text-foreground hover:bg-saffron/90"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creating…" : "Create tenant"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
