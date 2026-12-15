import { BrandMark } from "@/components/shared/brand-mark";
import { LoginForm } from "@/features/auth/login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-sidebar p-6">
      <div className="w-full max-w-sm">
        <BrandMark className="mb-8 text-sidebar-foreground" />
        <div className="rounded-2xl bg-card p-8 shadow-[0_8px_24px_-8px_rgba(27,23,20,.18)]">
          <h1 className="text-2xl font-bold">Control room</h1>
          <p className="mb-6 mt-1 text-sm text-ink-muted">
            Sign in to manage restaurants on Restoflow.
          </p>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
