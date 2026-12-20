"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, HandCoins, Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import {
  NewLoanModal,
  type LoanDefaults,
  type LoanMemberOption,
} from "@/components/NewLoanModal";
import { formatINR } from "@/lib/format";
import type { EmiStatus, LoanStatus, LoanType } from "@/models/Loan";
import type { LoanCalculationMethod } from "@/models/Settings";

interface ScheduleRowRecord {
  emiNo: number;
  month: string;
  dueDate: string;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  amountPaid: number;
  finePaid: number;
  paidDate?: string | null;
  status: EmiStatus;
}

interface LoanRecord {
  _id: string;
  loanNo: string;
  memberId: LoanMemberOption | null;
  guarantorIds: LoanMemberOption[];
  loanType: LoanType;
  principalAmount: number;
  interestRate: number;
  tenureMonths: number;
  calculationMethod: LoanCalculationMethod;
  processingFee: number;
  emiAmount: number;
  priorEmisPaid: number;
  outstandingPrincipal: number;
  startDate: string;
  status: LoanStatus;
  computedStatus: LoanStatus;
  paidEmisCount: number;
  overdueCount: number;
  nextDueEmi: {
    emiNo: number;
    month: string;
    dueDate: string;
    totalDue: number;
  } | null;
  schedule: ScheduleRowRecord[];
  notes: string;
}

interface LoansSummary {
  totalLoans: number;
  activeLoans: number;
  overdueLoans: number;
  closedLoans: number;
  totalDisbursed: number;
  totalOutstanding: number;
}

const STATUS_BADGE: Record<LoanStatus, string> = {
  ACTIVE: "border-sage-border bg-sage-soft text-sage",
  OVERDUE: "border-amber-200 bg-amber-50 text-amber-800",
  CLOSED: "border-border bg-surface-subtle text-muted",
};

const TYPE_LABEL: Record<LoanType, string> = {
  PERSONAL: "Personal",
  DEPOSIT_LOAN: "Against Deposit",
  EMERGENCY: "Emergency",
};

const PAGE_SIZE = 25;

export default function LoansPage() {
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [members, setMembers] = useState<LoanMemberOption[]>([]);
  const [summary, setSummary] = useState<LoansSummary>({
    totalLoans: 0,
    activeLoans: 0,
    overdueLoans: 0,
    closedLoans: 0,
    totalDisbursed: 0,
    totalOutstanding: 0,
  });
  const [defaults, setDefaults] = useState<LoanDefaults>({
    defaultLoanRate: 12,
    defaultLoanMethod: "REDUCING",
    defaultLoanProcessingFeeType: "PERCENT",
    defaultLoanProcessingFee: 1,
    monthlyDueDay: 10,
  });

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | LoanStatus>("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [newLoanOpen, setNewLoanOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/loans")
      .then(async (res) => {
        const data = (await res.json()) as {
          loans?: LoanRecord[];
          members?: LoanMemberOption[];
          summary?: LoansSummary;
          defaults?: LoanDefaults;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Failed to load loans.");
        if (!active) return;
        setLoans(data.loans ?? []);
        setMembers(data.members ?? []);
        if (data.summary) setSummary(data.summary);
        if (data.defaults) setDefaults(data.defaults);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load loans.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const filtered = loans.filter((loan) => {
    if (statusFilter !== "ALL" && loan.computedStatus !== statusFilter)
      return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const guarantorMatch = loan.guarantorIds?.some(
      (g) =>
        g.name?.toLowerCase().includes(q) ||
        g.memberNo?.toLowerCase().includes(q)
    );
    return (
      loan.loanNo.toLowerCase().includes(q) ||
      loan.memberId?.name?.toLowerCase().includes(q) ||
      loan.memberId?.memberNo?.toLowerCase().includes(q) ||
      loan.memberId?.phone?.toLowerCase().includes(q) ||
      Boolean(guarantorMatch)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div>
      <PageHeader
        title="Loans"
        description="Bookkeeping for all loans given, borrowers, guarantors, and EMI schedules."
        actions={
          <button
            type="button"
            disabled={members.length === 0}
            onClick={() => setNewLoanOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover disabled:opacity-50"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Record Loan</span>
          </button>
        }
      />

      {/* Summary Strip */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Active Loans
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <>
                {summary.activeLoans}
                <span className="ml-1.5 text-xs font-normal text-muted">
                  / {summary.totalLoans} total
                </span>
              </>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Total Disbursed
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(summary.totalDisbursed)
            )}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Principal Outstanding
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(summary.totalOutstanding)
            )}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Overdue Loans
          </p>
          <div
            className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
              summary.overdueLoans > 0 ? "text-amber-700" : "text-foreground"
            }`}
          >
            {loading ? <Skeleton className="h-8 w-14" /> : summary.overdueLoans}
          </div>
        </div>
      </section>

      {/* Search & Status Filter */}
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
            placeholder="Search loan no, borrower, or guarantor…"
            className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          {(["ALL", "ACTIVE", "OVERDUE", "CLOSED"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatusFilter(s);
                setPage(1);
              }}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                statusFilter === s
                  ? "bg-sage-soft text-sage"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Loans Table */}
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
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sage-soft text-sage">
              <HandCoins className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              {query.trim() || statusFilter !== "ALL"
                ? "No matching loans found"
                : "No loans recorded yet"}
            </p>
            <p className="mt-1 text-xs text-muted">
              Record loans given to members to track guarantors, EMIs, and
              outstanding principal.
            </p>
            {!query.trim() && statusFilter === "ALL" && members.length > 0 && (
              <button
                type="button"
                onClick={() => setNewLoanOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sage px-3.5 py-2 text-xs font-medium text-white hover:bg-sage-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Record First Loan</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                    <th className="px-5 py-3">Loan</th>
                    <th className="px-5 py-3">Borrower</th>
                    <th className="px-5 py-3">Guarantors</th>
                    <th className="px-5 py-3 text-right">Principal / EMI</th>
                    <th className="px-5 py-3 text-right">Remaining</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paged.map((loan) => (
                    <tr
                      key={loan._id}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/loans/${loan._id}`}
                          className="font-mono text-xs font-medium text-sage hover:underline"
                        >
                          {loan.loanNo}
                        </Link>
                        <p className="text-[11px] text-muted tabular-nums">
                          {TYPE_LABEL[loan.loanType]} · {loan.interestRate}% (
                          {loan.calculationMethod === "FLAT"
                            ? "Flat"
                            : "Reducing"}
                          )
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        {loan.memberId ? (
                          <Link
                            href={`/members/${loan.memberId._id}`}
                            className="font-medium text-foreground hover:text-sage"
                          >
                            {loan.memberId.name}
                          </Link>
                        ) : (
                          <span className="text-muted">Unknown</span>
                        )}
                        {loan.memberId && (
                          <p className="font-mono text-[11px] text-muted">
                            {loan.memberId.memberNo}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted">
                        {loan.guarantorIds && loan.guarantorIds.length > 0 ? (
                          <div className="space-y-0.5">
                            {loan.guarantorIds.map((g) => (
                              <p key={g._id}>
                                <Link
                                  href={`/members/${g._id}`}
                                  className="text-foreground hover:text-sage hover:underline"
                                >
                                  {g.name}
                                </Link>{" "}
                                <span className="font-mono text-[10px] text-muted">
                                  ({g.memberNo})
                                </span>
                              </p>
                            ))}
                          </div>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">
                        <p className="font-medium text-foreground">
                          {formatINR(loan.principalAmount)}
                        </p>
                        <p className="text-xs text-muted">
                          EMI {formatINR(loan.emiAmount)}/mo
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">
                        <p className="font-semibold text-foreground">
                          {formatINR(loan.outstandingPrincipal)}
                        </p>
                        <p className="text-[11px] text-muted">
                          {loan.paidEmisCount} / {loan.tenureMonths} EMIs
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            STATUS_BADGE[loan.computedStatus]
                          }`}
                        >
                          {loan.computedStatus === "OVERDUE"
                            ? `OVERDUE (${loan.overdueCount})`
                            : loan.computedStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/loans/${loan._id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-sage-border bg-sage-soft px-2.5 py-1 text-xs font-medium text-sage transition-colors hover:bg-sage hover:text-white"
                        >
                          <span>
                            {loan.computedStatus === "CLOSED"
                              ? "View"
                              : "Manage / EMI"}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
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

      {newLoanOpen && (
        <NewLoanModal
          members={members}
          defaults={defaults}
          onClose={() => setNewLoanOpen(false)}
          onSaved={() => {
            setNewLoanOpen(false);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
}
