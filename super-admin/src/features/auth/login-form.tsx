"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api-client";
import { login } from "./api";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const { user } = await login(values.email, values.password);
      if (user.role !== "SUPER_ADMIN") {
        setError("This account is not a platform administrator.");
        return;
      }
      router.replace("/tenants");
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 429
          ? "Too many attempts. Try again later."
          : e instanceof ApiError && e.status === 401
            ? "Invalid email or password."
            : "Something went wrong. Please try again.",
      );
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="username"
          aria-invalid={!!formState.errors.email}
          {...register("email")}
        />
        {formState.errors.email && (
          <p className="text-xs text-chili">{formState.errors.email.message}</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={!!formState.errors.password}
          {...register("password")}
        />
        {formState.errors.password && (
          <p className="text-xs text-chili">
            {formState.errors.password.message}
          </p>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-md bg-chili/10 px-3 py-2 text-sm text-chili"
        >
          {error}
        </p>
      )}
      <Button
        type="submit"
        className="h-10 w-full"
        disabled={formState.isSubmitting}
      >
        {formState.isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
