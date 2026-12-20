"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import { formatDate, formatINR } from "@/lib/format";
import type { TransactionCategory } from "@/models/Transaction";

interface DashboardData {
  societyName: string;
  enableFdModule: boolean;
  members: {
    active: number;
    total: number;
    totalShares: number;
    totalShareCapital: number;
  };
  deposits: {
    totalDeposits: number;
    savingsTotal: number;
    activeSavingsCount: number;
    rdTotal: number;
    activeRdCount: number;
    fdTotal: number;
    activeFdCount: number;
  };
  loans: {
    activeLoansCount: number;
    totalOutstanding: number;
    overdueCount: number;
    overdueLoans: {
      _id: string;
      loanNo: string;
      borrowerName: string;
      borrowerNo: string;
      overdueEmis: number;
      outstandingPrincipal: number;
    }[];
  };
  thisMonth: {
    month: string;
    label: string;
    savings: number;
    rd: number;
    emi: number;
    fines: number;
    total: number;
  };
  pnl: {
    fyLabel: string;
    income: number;
    expenses: number;
    netProfitLoss: number;
  };
  recentActivity: {
    _id: string;
    memberId: { _id: string; memberNo: string; name: string } | null;
    category: TransactionCategory;
    direction: "IN" | "OUT";
    amount: number;
    fineAmount: number;
    date: string;
    note: string;
  }[];
}

const CATEGORY_LABEL: Record<TransactionCategory, string> = {
  SHARE_ALLOTMENT: "Shares",
  SHARE_SURRENDER: "Share Surrender",
  JOINING_FEE: "Joining Fee",
  SAVINGS_DEPOSIT: "Savings",
  SAVINGS_WITHDRAWAL: "Withdrawal",
  RD_INSTALLMENT: "RD",
  RD_MATURITY: "RD Payout",
  FD_DEPOSIT: "FD",
  FD_MATURITY: "FD Payout",
  LOAN_DISBURSEMENT: "Loan Disbursed",
  LOAN_EMI: "Loan EMI",
  LATE_FEE: "Late Fee",
  INTEREST: "Interest",
};

export default function OverviewPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard")
      .then(async (res) => {
        const json = (await res.json()) as DashboardData & { error?: string };
        if (!res.ok)
          throw new Error(json.error || "Failed to load dashboard.");
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load dashboard."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const isProfit = (data?.pnl.netProfitLoss ?? 0) >= 0;

  return (
    <div>
      <PageHeader
        title={data?.societyName || "Overview"}
        description="Live bookkeeping summary across members, deposits, loans, and society P&L."
        actions={
          <Link
            href="/collections"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover"
          >
            <span>Monthly Collection</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Primary 4-Card KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/members"
          className="rounded-xl border border-border bg-surface p-5 transition-colors hover:border-sage-border"
        >
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Active Members
          </p>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <>
                {data?.members.active ?? 0}
                <span className="ml-1.5 text-xs font-normal text-muted">
                  / 500
                </span>
              </>
            )}
          </div>
          <div className="mt-1 text-xs text-muted tabular-nums">
            {loading ? (
              <Skeleton className="h-3.5 w-32" />
            ) : (
              <>Share Capital: {formatINR(data?.members.totalShareCapital ?? 0)}</>
            )}
          </div>
        </Link>

        <Link
          href="/savings"
          className="rounded-xl border border-border bg-surface p-5 transition-colors hover:border-sage-border"
        >
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Total Deposits
          </p>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(data?.deposits.totalDeposits ?? 0)
            )}
          </div>
          <div className="mt-1 text-xs text-muted tabular-nums">
            {loading ? (
              <Skeleton className="h-3.5 w-36" />
            ) : (
              <>
                SB {formatINR(data?.deposits.savingsTotal ?? 0)} · RD{" "}
                {formatINR(data?.deposits.rdTotal ?? 0)}
              </>
            )}
          </div>
        </Link>

        <Link
          href="/loans"
          className="rounded-xl border border-border bg-surface p-5 transition-colors hover:border-sage-border"
        >
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Loans Outstanding
          </p>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(data?.loans.totalOutstanding ?? 0)
            )}
          </div>
          <div className="mt-1 text-xs text-muted tabular-nums">
            {loading ? (
              <Skeleton className="h-3.5 w-28" />
            ) : (
              <>
                {data?.loans.activeLoansCount ?? 0} active
                {data && data.loans.overdueCount > 0 && (
                  <span className="ml-1.5 font-medium text-amber-700">
                    · {data.loans.overdueCount} overdue
                  </span>
                )}
              </>
            )}
          </div>
        </Link>

        <Link
          href="/pnl"
          className="rounded-xl border border-border bg-surface p-5 transition-colors hover:border-sage-border"
        >
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            {isProfit ? "Net Profit" : "Net Loss"} ({data?.pnl.fyLabel || "FY"})
          </p>
          <div
            className={`mt-2.5 text-2xl font-semibold tracking-tight tabular-nums ${
              isProfit ? "text-sage" : "text-rose-600"
            }`}
          >
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              `${isProfit ? "+" : "−"}${formatINR(
                Math.abs(data?.pnl.netProfitLoss ?? 0)
              )}`
            )}
          </div>
          <div className="mt-1 text-xs text-muted tabular-nums">
            {loading ? (
              <Skeleton className="h-3.5 w-28" />
            ) : (
              <>Income {formatINR(data?.pnl.income ?? 0)}</>
            )}
          </div>
        </Link>
      </section>

      {/* Middle 2-Column Section: This Month + Overdue Loans */}
      <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* This Month's Collections */}
        <div className="rounded-xl border border-border bg-surface p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {data?.thisMonth.label || "This Month"} Collections
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Recorded inflows this calendar month.
              </p>
            </div>
            <Link
              href="/collections"
              className="text-xs font-medium text-sage hover:underline"
            >
              Open Sheet
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-[11px] text-muted">Savings</p>
              <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                {formatINR(data?.thisMonth.savings ?? 0)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-[11px] text-muted">RD</p>
              <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                {formatINR(data?.thisMonth.rd ?? 0)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-[11px] text-muted">Loan EMIs</p>
              <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                {formatINR(data?.thisMonth.emi ?? 0)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-[11px] text-muted">Late Fines</p>
              <p className="mt-1 text-sm font-semibold text-amber-700 tabular-nums">
                {formatINR(data?.thisMonth.fines ?? 0)}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border pt-3.5 text-sm">
            <span className="text-muted">Total Collected This Month</span>
            <span className="font-semibold text-sage tabular-nums">
              {formatINR(data?.thisMonth.total ?? 0)}
            </span>
          </div>
        </div>

        {/* Overdue Loans Alert */}
        <div className="rounded-xl border border-border bg-surface p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Overdue Loans
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Active loans with unpaid EMIs past grace period.
              </p>
            </div>
            <Link
              href="/loans"
              className="text-xs font-medium text-sage hover:underline"
            >
              View All
            </Link>
          </div>

          {!data || data.loans.overdueLoans.length === 0 ? (
            <div className="mt-6 flex items-center gap-2.5 rounded-lg border border-sage-border bg-sage-soft px-4 py-3 text-xs text-sage">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>All active loans are up to date.</span>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-border text-sm">
              {data.loans.overdueLoans.map((l) => (
                <li
                  key={l._id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <Link
                        href={`/loans/${l._id}`}
                        className="font-medium text-foreground hover:text-sage hover:underline"
                      >
                        {l.borrowerName}
                      </Link>
                      <p className="font-mono text-[11px] text-muted">
                        {l.loanNo} · {l.overdueEmis} overdue EMI
                        {l.overdueEmis > 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-foreground tabular-nums">
                    {formatINR(l.outstandingPrincipal)} left
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Recent Society Activity */}
      <section className="mt-6 overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold text-foreground">
            Recent Society Activity
          </h2>
          <span className="text-xs text-muted">Latest 8 entries</span>
        </div>

        {!data || data.recentActivity.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-muted">
            No transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Member</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Note</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.recentActivity.map((tx) => (
                  <tr
                    key={tx._id}
                    className="transition-colors hover:bg-surface-subtle/40"
                  >
                    <td className="whitespace-nowrap px-6 py-3 text-xs text-muted tabular-nums">
                      {formatDate(tx.date)}
                    </td>
                    <td className="px-6 py-3">
                      {tx.memberId ? (
                        <Link
                          href={`/members/${tx.memberId._id}`}
                          className="font-medium text-foreground hover:text-sage"
                        >
                          {tx.memberId.name}
                        </Link>
                      ) : (
                        <span className="text-muted">Society</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3">
                      <span className="inline-flex rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {CATEGORY_LABEL[tx.category] || tx.category}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-xs text-muted">
                      {tx.note || "—"}
                    </td>
                    <td
                      className={`whitespace-nowrap px-6 py-3 text-right font-medium tabular-nums ${
                        tx.direction === "IN" ? "text-sage" : "text-rose-600"
                      }`}
                    >
                      {tx.direction === "IN" ? "+" : "−"}
                      {formatINR(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
