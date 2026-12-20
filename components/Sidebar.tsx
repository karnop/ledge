"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  ClipboardCheck,
  Users,
  Wallet,
  CalendarClock,
  HandCoins,
  TrendingUp,
  Calculator,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";

const navItems = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/collections", label: "Monthly Collection", icon: ClipboardCheck },
  { href: "/members", label: "Members", icon: Users },
  { href: "/savings", label: "Savings", icon: Wallet },
  { href: "/rd", label: "Recurring Deposits", icon: CalendarClock },
  { href: "/loans", label: "Loans", icon: HandCoins },
  { href: "/pnl", label: "Profit & Loss", icon: TrendingUp },
  { href: "/calculator", label: "Calculator", icon: Calculator },
  { href: "/settings", label: "Settings", icon: Settings },
];

type DbStatus = "checking" | "connected" | "not_configured" | "error";

const statusMeta: Record<DbStatus, { dot: string; label: string }> = {
  checking: { dot: "bg-border-strong", label: "Checking database…" },
  connected: { dot: "bg-sage", label: "MongoDB connected" },
  not_configured: { dot: "bg-amber-500", label: "DB not configured" },
  error: { dot: "bg-rose-500", label: "DB connection error" },
};

function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(the|of|and|&)$/i.test(w));
  if (words.length === 0) return "DS";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function SidebarContent({
  pathname,
  societyName,
  dbStatus,
  dbMessage,
  signingOut,
  onSignOut,
  onNavigate,
}: {
  pathname: string;
  societyName: string;
  dbStatus: DbStatus;
  dbMessage: string;
  signingOut: boolean;
  onSignOut: () => void;
  onNavigate?: () => void;
}) {
  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const initials = getInitials(societyName);

  return (
    <div className="flex h-full flex-col justify-between bg-surface">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className="flex items-start gap-2.5 border-b border-border px-4 py-4"
          title={societyName}
        >
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sage text-xs font-semibold tracking-tight text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-3 text-[13px] font-semibold leading-snug tracking-tight text-foreground break-words">
              {societyName}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">Society Ledger</p>
          </div>
        </div>

        <nav className="space-y-0.5 px-3 py-4" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-sage-soft font-medium text-sage"
                    : "text-muted hover:bg-surface-subtle hover:text-foreground"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-sage" : "text-muted"
                  }`}
                  strokeWidth={1.75}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div
        className="space-y-3 border-t border-border px-5 py-4"
        title={dbMessage}
      >
        <div className="flex items-center gap-2 text-xs text-muted">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${statusMeta[dbStatus].dot}`}
          />
          <span className="truncate">{statusMeta[dbStatus].label}</span>
        </div>
        {dbStatus !== "checking" && dbStatus !== "connected" && dbMessage && (
          <p className="line-clamp-2 text-[11px] leading-snug text-muted/80">
            {dbMessage}
          </p>
        )}
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted transition-colors hover:bg-surface-subtle hover:text-foreground disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{signingOut ? "Signing out…" : "Sign out"}</span>
        </button>
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [societyName, setSocietyName] = useState("Dhan Sanchay TCCS");
  const [dbStatus, setDbStatus] = useState<DbStatus>("checking");
  const [dbMessage, setDbMessage] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setDbMessage(typeof data.message === "string" ? data.message : "");
        if (typeof data.societyName === "string" && data.societyName.trim()) {
          setSocietyName(data.societyName.trim());
          document.title = data.societyName.trim();
        }
        if (data.status === "connected") setDbStatus("connected");
        else if (data.status === "not_configured") setDbStatus("not_configured");
        else setDbStatus("error");
      })
      .catch(() => {
        if (active) {
          setDbStatus("error");
          setDbMessage("Failed to reach /api/health");
        }
      });

    function onSettingsUpdated(e: Event) {
      const custom = e as CustomEvent<{ societyName?: string }>;
      const next = custom.detail?.societyName?.trim();
      if (next) {
        setSocietyName(next);
        document.title = next;
      }
    }

    window.addEventListener("society-settings-updated", onSettingsUpdated);
    return () => {
      active = false;
      window.removeEventListener("society-settings-updated", onSettingsUpdated);
    };
  }, []);

  const initials = getInitials(societyName);

  return (
    <>
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 lg:hidden print:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sage text-xs font-semibold text-white">
            {initials}
          </div>
          <span className="line-clamp-2 text-xs font-semibold leading-tight tracking-tight text-foreground break-words">
            {societyName}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle navigation"
          className="shrink-0 rounded-md p-1.5 text-muted hover:bg-surface-subtle hover:text-foreground"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-foreground/20 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 border-r border-border bg-surface">
            <SidebarContent
              pathname={pathname}
              societyName={societyName}
              dbStatus={dbStatus}
              dbMessage={dbMessage}
              signingOut={signingOut}
              onSignOut={handleSignOut}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:block lg:w-60 lg:border-r lg:border-border print:hidden">
        <SidebarContent
          pathname={pathname}
          societyName={societyName}
          dbStatus={dbStatus}
          dbMessage={dbMessage}
          signingOut={signingOut}
          onSignOut={handleSignOut}
        />
      </aside>
    </>
  );
}
