"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";

interface MonthlyRow {
  accountId: string;
  accountNo: string;
  balance: number;
  member: {
    _id: string;
    memberNo: string;
    name: string;
    phone?: string;
  } | null;
  status: "PAID" | "PENDING" | "LATE";
  paidAmount: number;
  finePaid: number;
  paidDate: string | null;
  daysLate: number;
  suggestedFine: number;
}

interface MonthlySummary {
  totalAccounts: number;
  paidCount: number;
  pendingCount: number;
  lateCount: number;
  totalCollected: number;
  totalFinesCollected: number;
}

interface SavingsMonthlyTrackerProps {
  month: string;
  onMonthChange: (nextMonth: string) => void;
  refreshTick: number;
  onRecordDeposit: (accountId: string, forMonth: string) => void;
}

const PAGE_SIZE = 25;

const STATUS_BADGE: Record<MonthlyRow["status"], string> = {
  PAID: "border-sage-border bg-sage-soft text-sage",
  PENDING: "border-border bg-surface-subtle text-muted",
  LATE: "border-amber-200 bg-amber-50 text-amber-800",
};

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export function SavingsMonthlyTracker({
  month,
  onMonthChange,
  refreshTick,
  onRecordDeposit,
}: SavingsMonthlyTrackerProps) {
  const [rows, setRows] = useState<MonthlyRow[]>([]);
  const [summary, setSummary] = useState<MonthlySummary>({
    totalAccounts: 0,
    paidCount: 0,
    pendingCount: 0,
    lateCount: 0,
    totalCollected: 0,
    totalFinesCollected: 0,
  });
  const [dueDate, setDueDate] = useState("");
  const [cutoffDate, setCutoffDate] = useState("");
  const [beforeStart, setBeforeStart] = useState(false);
  const [lateFeeStartMonth, setLateFeeStartMonth] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PAID" | "PENDING" | "LATE"
  >("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/savings/monthly?month=${encodeURIComponent(month)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          rows?: MonthlyRow[];
          summary?: MonthlySummary;
          dueDate?: string;
          cutoffDate?: string;
          beforeStart?: boolean;
          lateFeeStartMonth?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Failed to load monthly tracker.");
        }
        if (!active) return;
        setRows(data.rows ?? []);
        if (data.summary) setSummary(data.summary);
        setDueDate(data.dueDate ?? "");
        setCutoffDate(data.cutoffDate ?? "");
        setBeforeStart(Boolean(data.beforeStart));
        setLateFeeStartMonth(data.lateFeeStartMonth ?? "");
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load monthly tracker."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month, refreshTick]);

  const filtered = rows.filter((r) => {
    if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      r.accountNo.toLowerCase().includes(q) ||
      r.member?.name?.toLowerCase().includes(q) ||
      r.member?.memberNo?.toLowerCase().includes(q) ||
      r.member?.phone?.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const paidPercent =
    summary.totalAccounts > 0
      ? Math.round((summary.paidCount / summary.totalAccounts) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* Month Controls + Progress Card */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              {formatMonthLabel(month)}
            </p>
            <p className="mt-0.5 text-xs text-muted tabular-nums">
              Due {formatDate(dueDate)}
              {cutoffDate && cutoffDate !== dueDate
                ? ` · Grace until ${formatDate(cutoffDate)}`
                : ""}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onMonthChange(shiftMonth(month, -1));
                setPage(1);
              }}
              aria-label="Previous month"
              className="rounded-lg border border-border bg-background p-2 text-muted hover:bg-surface-subtle hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) {
                  onMonthChange(e.target.value);
                  setPage(1);
                }
              }}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:border-sage focus:outline-none tabular-nums"
            />
            <button
              type="button"
              onClick={() => {
                onMonthChange(shiftMonth(month, 1));
                setPage(1);
              }}
              aria-label="Next month"
              className="rounded-lg border border-border bg-background p-2 text-muted hover:bg-surface-subtle hover:text-foreground"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
            <span>
              <strong className="font-semibold text-foreground">
                {summary.paidCount} / {summary.totalAccounts}
              </strong>{" "}
              paid ({paidPercent}%)
              {summary.lateCount > 0 && (
                <span className="ml-2 text-amber-700">
                  · {summary.lateCount} late
                </span>
              )}
              {summary.pendingCount > 0 && (
                <span className="ml-2">· {summary.pendingCount} pending</span>
              )}
            </span>
            <span>
              Collected:{" "}
              <strong className="font-semibold text-sage">
                {formatINR(summary.totalCollected)}
              </strong>
              {summary.totalFinesCollected > 0 && (
                <span className="ml-2 text-amber-700">
                  + {formatINR(summary.totalFinesCollected)} fines
                </span>
              )}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
            <div
              className="h-full rounded-full bg-sage transition-all"
              style={{ width: `${paidPercent}%` }}
            />
          </div>
        </div>

        {beforeStart && (
          <div className="mt-4 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted">
            Prior period — late-fee tracking starts from{" "}
            <strong className="font-medium text-foreground">
              {lateFeeStartMonth ? formatMonthLabel(lateFeeStartMonth) : "this month"}
            </strong>{" "}
            (configurable in{" "}
            <Link href="/settings" className="text-sage underline">
              Settings
            </Link>
            ). Unpaid entries here will not be marked late or incur fines.
          </div>
        )}
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search member or account…"
            className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          {(
            [
              { value: "ALL", label: `All (${rows.length})` },
              { value: "PAID", label: `Paid (${summary.paidCount})` },
              { value: "PENDING", label: `Pending (${summary.pendingCount})` },
              { value: "LATE", label: `Late (${summary.lateCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => {
                setStatusFilter(f.value);
                setPage(1);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                statusFilter === f.value
                  ? "bg-sage-soft text-sage"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Monthly Table */}
      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded-lg bg-surface-subtle"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-muted">
            No matching savings accounts for this filter.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                    <th className="px-5 py-3">Account</th>
                    <th className="px-5 py-3">Member</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Amount / Fine</th>
                    <th className="px-5 py-3">Paid Date</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paged.map((row) => (
                    <tr
                      key={row.accountId}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="px-5 py-3 font-mono text-xs font-medium text-sage">
                        {row.accountNo}
                      </td>
                      <td className="px-5 py-3">
                        {row.member ? (
                          <Link
                            href={`/members/${row.member._id}`}
                            className="font-medium text-foreground hover:text-sage"
                          >
                            {row.member.name}
                          </Link>
                        ) : (
                          <span className="text-muted">Unknown</span>
                        )}
                        {row.member && (
                          <p className="font-mono text-[11px] text-muted">
                            {row.member.memberNo}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            STATUS_BADGE[row.status]
                          }`}
                        >
                          {row.status === "LATE"
                            ? `LATE (${row.daysLate}d)`
                            : row.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums">
                        {row.status === "PAID" ? (
                          <div>
                            <p className="font-medium text-sage">
                              {formatINR(row.paidAmount)}
                            </p>
                            {row.finePaid > 0 && (
                              <p className="text-[11px] text-amber-700">
                                + {formatINR(row.finePaid)} fine
                              </p>
                            )}
                          </div>
                        ) : row.status === "LATE" && row.suggestedFine > 0 ? (
                          <p className="text-xs text-amber-700">
                            Est. fine {formatINR(row.suggestedFine)}
                          </p>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-muted tabular-nums">
                        {row.paidDate ? formatDate(row.paidDate) : "—"}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onRecordDeposit(row.accountId, month)}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            row.status === "PAID"
                              ? "border border-border bg-surface text-muted hover:bg-surface-subtle hover:text-foreground"
                              : "border border-sage-border bg-sage-soft text-sage hover:bg-sage hover:text-white"
                          }`}
                        >
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                          <span>
                            {row.status === "PAID" ? "Add Extra" : "Collect"}
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted">
                <span className="tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:bg-surface-subtle disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:bg-surface-subtle disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
