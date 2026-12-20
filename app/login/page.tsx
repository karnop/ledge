"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock } from "lucide-react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [societyName, setSocietyName] = useState("Dhan Sanchay TCCS");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((r) => r.json())
      .then((data: { societyName?: string }) => {
        if (active && data.societyName?.trim()) {
          setSocietyName(data.societyName.trim());
          document.title = data.societyName.trim();
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const initials = (() => {
    const words = societyName
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0 && !/^(the|of|and|&)$/i.test(w));
    if (words.length === 0) return "DS";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  })();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        setLoading(false);
        return;
      }

      const nextPath = searchParams.get("next");
      const safeTarget =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/";

      router.replace(safeTarget);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sage text-base font-semibold tracking-tight text-white">
            {initials}
          </div>
          <h1 className="mt-4 text-lg font-semibold leading-snug tracking-tight text-foreground break-words">
            {societyName}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Sign in to access society bookkeeping
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-border bg-surface p-6"
        >
          <label
            htmlFor="password"
            className="block text-xs font-medium uppercase tracking-wider text-muted"
          >
            Admin Password
          </label>
          <div className="relative mt-2">
            <Lock
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
              strokeWidth={1.75}
            />
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-lg border border-border bg-background py-2.5 pr-10 pl-9 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Eye className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
          </div>

          {error && (
            <p className="mt-3 text-xs font-medium text-rose-600">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading || !password}
            className="mt-5 w-full rounded-lg bg-sage px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sage-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-muted">
          Single-admin access · Set{" "}
          <code className="font-mono text-foreground">ADMIN_PASSWORD</code> in{" "}
          <code className="font-mono text-foreground">.env</code>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted">
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
