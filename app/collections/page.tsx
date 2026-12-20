"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import {
  CollectMemberModal,
  type MemberCollectionRow,
} from "@/components/CollectMemberModal";
import { formatDate, formatINR } from "@/lib/format";
import type { LateFeeConfig } from "@/lib/lateFee";

interface CollectionSummary {
  totalMembers: number;
  paidCount: number;
  partialCount: number;
  pendingCount: number;
  lateCount: number;
  totalCollected: number;
  totalFinesCollected: number;
  totalRemaining: number;
}

const PAGE_SIZE = 25;

const STATUS_BADGE: Record<MemberCollectionRow["status"], string> = {
  PAID: "border-sage-border bg-sage-soft text-sage",
  PARTIAL: "border-sky-200 bg-sky-50 text-sky-800",
  PENDING: "border-border bg-surface-subtle text-muted",
  LATE: "border-amber-200 bg-amber-50 text-amber-800",
  NONE: "border-border bg-surface text-muted",
};

function currentMonthValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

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

export default function MonthlyCollectionsPage() {
  const [month, setMonth] = useState(currentMonthValue());
  const [rows, setRows] = useState<MemberCollectionRow[]>([]);
  const [summary, setSummary] = useState<CollectionSummary>({
    totalMembers: 0,
    paidCount: 0,
    partialCount: 0,
    pendingCount: 0,
    lateCount: 0,
    totalCollected: 0,
    totalFinesCollected: 0,
    totalRemaining: 0,
  });
  const [dueDate, setDueDate] = useState("");
  const [cutoffDate, setCutoffDate] = useState("");
  const [beforeStart, setBeforeStart] = useState(false);
  const [lateFeeStartMonth, setLateFeeStartMonth] = useState("");
  const [lateFeeConfig, setLateFeeConfig] = useState<LateFeeConfig>({
    monthlyDueDay: 10,
    graceDays: 5,
    lateFeeType: "FLAT",
    lateFeeAmount: 50,
  });

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"ALL" | "UNPAID" | "LATE" | "PAID">(
    "ALL"
  );
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [collectRow, setCollectRow] = useState<MemberCollectionRow | null>(
    null
  );

  useEffect(() => {
    let active = true;
    fetch(`/api/collections?month=${encodeURIComponent(month)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          rows?: MemberCollectionRow[];
          summary?: CollectionSummary;
          dueDate?: string;
          cutoffDate?: string;
          beforeStart?: boolean;
          lateFeeStartMonth?: string;
          lateFeeConfig?: LateFeeConfig;
          error?: string;
        };
        if (!res.ok)
          throw new Error(data.error || "Failed to load collections.");
        if (!active) return;
        setRows(data.rows ?? []);
        if (data.summary) setSummary(data.summary);
        setDueDate(data.dueDate ?? "");
        setCutoffDate(data.cutoffDate ?? "");
        setBeforeStart(Boolean(data.beforeStart));
        setLateFeeStartMonth(data.lateFeeStartMonth ?? "");
        if (data.lateFeeConfig) setLateFeeConfig(data.lateFeeConfig);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load collections."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month, refreshTick]);

  const activeRows = rows.filter((r) => r.status !== "NONE");
  const filtered = activeRows.filter((r) => {
    if (filter === "PAID" && r.status !== "PAID") return false;
    if (filter === "LATE" && r.status !== "LATE") return false;
    if (
      filter === "UNPAID" &&
      r.status !== "PENDING" &&
      r.status !== "LATE" &&
      r.status !== "PARTIAL"
    ) {
      return false;
    }
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      r.member.name.toLowerCase().includes(q) ||
      r.member.memberNo.toLowerCase().includes(q) ||
      (r.member.phone && r.member.phone.toLowerCase().includes(q))
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const paidPercent =
    summary.totalMembers > 0
      ? Math.round((summary.paidCount / summary.totalMembers) * 100)
      : 0;

  return (
    <div>
      <PageHeader
        title="Monthly Collection"
        description="Unified monthly sheet — collect each member's Savings, RD, and Loan EMI together in one place."
      />

      {/* Month Controls + Progress Card */}
      <section className="mb-6 rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-base font-semibold text-foreground">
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
                setMonth(shiftMonth(month, -1));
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
                  setMonth(e.target.value);
                  setPage(1);
                }
              }}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:border-sage focus:outline-none tabular-nums"
            />
            <button
              type="button"
              onClick={() => {
                setMonth(shiftMonth(month, 1));
                setPage(1);
              }}
              aria-label="Next month"
              className="rounded-lg border border-border bg-background p-2 text-muted hover:bg-surface-subtle hover:text-foreground"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4">
          {loading ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-36" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
                <span>
                  <strong className="font-semibold text-foreground">
                    {summary.paidCount} / {summary.totalMembers}
                  </strong>{" "}
                  fully paid ({paidPercent}%)
                  {summary.partialCount > 0 && (
                    <span className="ml-2 text-sky-700">
                      · {summary.partialCount} partial
                    </span>
                  )}
                  {summary.lateCount > 0 && (
                    <span className="ml-2 text-amber-700">
                      · {summary.lateCount} late
                    </span>
                  )}
                </span>
                <span>
                  Collected:{" "}
                  <strong className="font-semibold text-sage">
                    {formatINR(summary.totalCollected)}
                  </strong>
                  {summary.totalFinesCollected > 0 && (
                    <span className="ml-1.5 text-amber-700">
                      + {formatINR(summary.totalFinesCollected)} fines
                    </span>
                  )}
                  {summary.totalRemaining > 0 && (
                    <span className="ml-2 text-muted">
                      · Remaining {formatINR(summary.totalRemaining)}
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
            </>
          )}
        </div>

        {beforeStart && (
          <div className="mt-4 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted">
            Prior period — late-fee tracking starts from{" "}
            <strong className="font-medium text-foreground">
              {lateFeeStartMonth
                ? formatMonthLabel(lateFeeStartMonth)
                : "this month"}
            </strong>{" "}
            (in{" "}
            <Link href="/settings" className="text-sage underline">
              Settings
            </Link>
            ).
          </div>
        )}
      </section>

      {/* Search & Filter */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
            placeholder="Search member name, ID, or phone…"
            className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          {(
            [
              { value: "ALL", label: `All (${activeRows.length})` },
              {
                value: "UNPAID",
                label: `Unpaid (${
                  summary.pendingCount + summary.lateCount + summary.partialCount
                })`,
              },
              { value: "LATE", label: `Late (${summary.lateCount})` },
              { value: "PAID", label: `Paid (${summary.paidCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => {
                setFilter(f.value);
                setPage(1);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                filter === f.value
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
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Unified Member-per-Row Table */}
      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded-lg bg-surface-subtle"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-xs text-muted">
            No matching members with dues for {formatMonthLabel(month)}.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                    <th className="px-5 py-3">Member</th>
                    <th className="px-5 py-3">Savings</th>
                    <th className="px-5 py-3">RD</th>
                    <th className="px-5 py-3">Loan EMI</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paged.map((row) => (
                    <tr
                      key={row.member._id}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/members/${row.member._id}`}
                          className="font-medium text-foreground hover:text-sage"
                        >
                          {row.member.name}
                        </Link>
                        <p className="font-mono text-[11px] text-muted">
                          {row.member.memberNo}
                        </p>
                      </td>

                      {/* Savings Cell */}
                      <td className="px-5 py-3.5 text-xs tabular-nums">
                        {row.savings ? (
                          row.savings.status === "PAID" ? (
                            <span className="inline-flex items-center gap-1 font-medium text-sage">
                              <Check className="h-3.5 w-3.5" />
                              {formatINR(row.savings.paidAmount)}
                            </span>
                          ) : row.savings.status === "PARTIAL" ? (
                            <span className="font-medium text-sky-700">
                              {formatINR(row.savings.paidAmount)} /{" "}
                              {formatINR(row.savings.dueAmount)}
                            </span>
                          ) : (
                            <span
                              className={
                                row.savings.status === "LATE"
                                  ? "font-medium text-amber-700"
                                  : "text-foreground"
                              }
                            >
                              {formatINR(row.savings.dueAmount)}
                            </span>
                          )
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>

                      {/* RD Cell */}
                      <td className="px-5 py-3.5 text-xs tabular-nums">
                        {row.rds.length > 0 ? (
                          <div className="space-y-0.5">
                            {row.rds.map((rd) => (
                              <p key={rd.accountId}>
                                {rd.status === "PAID" ||
                                rd.status === "PRIOR" ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-sage">
                                    <Check className="h-3 w-3" />
                                    {formatINR(rd.paidAmount)}
                                  </span>
                                ) : rd.status === "PARTIAL" ? (
                                  <span className="font-medium text-sky-700">
                                    {formatINR(rd.paidAmount)} /{" "}
                                    {formatINR(rd.dueAmount)}
                                  </span>
                                ) : (
                                  <span
                                    className={
                                      rd.status === "LATE"
                                        ? "font-medium text-amber-700"
                                        : "text-foreground"
                                    }
                                  >
                                    {formatINR(rd.dueAmount)}
                                  </span>
                                )}
                                <span className="ml-1 font-mono text-[10px] text-muted">
                                  {rd.accountNo}
                                </span>
                              </p>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>

                      {/* Loan EMI Cell */}
                      <td className="px-5 py-3.5 text-xs tabular-nums">
                        {row.loanEmis.length > 0 ? (
                          <div className="space-y-0.5">
                            {row.loanEmis.map((l) => (
                              <p key={l.loanId}>
                                {l.status === "PAID" || l.status === "PRIOR" ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-sage">
                                    <Check className="h-3 w-3" />
                                    {formatINR(l.paidAmount)}
                                  </span>
                                ) : (
                                  <span
                                    className={
                                      l.status === "LATE"
                                        ? "font-medium text-amber-700"
                                        : "text-foreground"
                                    }
                                  >
                                    {formatINR(l.totalDue)}
                                  </span>
                                )}
                                <Link
                                  href={`/loans/${l.loanId}`}
                                  className="ml-1 font-mono text-[10px] text-muted hover:text-sage hover:underline"
                                >
                                  {l.loanNo}
                                </Link>
                              </p>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>

                      {/* Overall Status */}
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            STATUS_BADGE[row.status]
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="px-5 py-3.5 text-right">
                        {row.status !== "PAID" ? (
                          <button
                            type="button"
                            onClick={() => setCollectRow(row)}
                            className="inline-flex items-center gap-1 rounded-md border border-sage-border bg-sage-soft px-2.5 py-1 text-xs font-medium text-sage transition-colors hover:bg-sage hover:text-white"
                          >
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                            <span>Collect</span>
                          </button>
                        ) : (
                          <span className="text-xs text-muted">Settled</span>
                        )}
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

      {collectRow && (
        <CollectMemberModal
          row={collectRow}
          month={month}
          lateFeeConfig={lateFeeConfig}
          onClose={() => setCollectRow(null)}
          onSaved={() => {
            setCollectRow(null);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
}
