"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { formatDate, formatINR, toDateInputValue } from "@/lib/format";
import { calculateLoanLateFee, type LateFeeConfig } from "@/lib/lateFee";
import type { EmiStatus, LoanStatus, LoanType } from "@/models/Loan";
import type { LoanCalculationMethod } from "@/models/Settings";
import type { PaymentMode } from "@/models/Transaction";

interface MemberMini {
  _id: string;
  memberNo: string;
  name: string;
  phone?: string;
}

interface EmiRow {
  emiNo: number;
  month: string;
  dueDate: string;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  principalPaid: number;
  interestPaid: number;
  finePaid: number;
  amountPaid: number;
  paidDate?: string | null;
  paymentMode?: PaymentMode;
  status: EmiStatus;
}

interface LoanDetail {
  _id: string;
  loanNo: string;
  memberId: MemberMini | null;
  guarantorIds: MemberMini[];
  loanType: LoanType;
  principalAmount: number;
  interestRate: number;
  tenureMonths: number;
  calculationMethod: LoanCalculationMethod;
  processingFee: number;
  emiAmount: number;
  priorEmisPaid: number;
  outstandingPrincipal: number;
  totalInterestPaid: number;
  totalFinesPaid: number;
  startDate: string;
  status: LoanStatus;
  notes: string;
  schedule: EmiRow[];
}

interface LoanTx {
  _id: string;
  category: string;
  direction: "IN" | "OUT";
  amount: number;
  fineAmount: number;
  forMonth?: string;
  date: string;
  paymentMode: PaymentMode;
  note: string;
}

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none";
const LABEL_CLASS = "block text-xs font-medium text-muted";

export default function LoanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [loan, setLoan] = useState<LoanDetail | null>(null);
  const [transactions, setTransactions] = useState<LoanTx[]>([]);
  const [lateFeeConfig, setLateFeeConfig] = useState<LateFeeConfig>({
    monthlyDueDay: 10,
    graceDays: 5,
    lateFeeType: "FLAT",
    lateFeeAmount: 50,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [activeTab, setActiveTab] = useState<"schedule" | "history" | "details">(
    "schedule"
  );
  const [collectEmi, setCollectEmi] = useState<EmiRow | null>(null);
  const [forecloseOpen, setForecloseOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/loans/${id}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          loan?: LoanDetail;
          transactions?: LoanTx[];
          lateFeeConfig?: LateFeeConfig;
          error?: string;
        };
        if (!res.ok || !data.loan) {
          throw new Error(data.error || "Loan not found.");
        }
        if (!active) return;
        setLoan(data.loan);
        setTransactions(data.transactions ?? []);
        if (data.lateFeeConfig) setLateFeeConfig(data.lateFeeConfig);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load loan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, refreshTick]);

  async function handleUndoEmi(row: EmiRow) {
    if (!loan) return;
    const ok = window.confirm(
      `Undo EMI #${row.emiNo} (${formatINR(row.amountPaid || row.totalDue)})? Principal remaining will be restored and the transaction will be removed.`
    );
    if (!ok) return;

    try {
      const res = await fetch(
        `/api/loans/${loan._id}/payments?emiNo=${row.emiNo}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to undo EMI.");
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to undo EMI.");
    }
  }

  async function handleUndoTx(tx: LoanTx) {
    if (!loan) return;
    const ok = window.confirm(
      `Undo payment of ${formatINR(tx.amount)} (${tx.note || tx.category})? Principal remaining will be restored.`
    );
    if (!ok) return;

    try {
      const res = await fetch(
        `/api/loans/${loan._id}/payments?txId=${tx._id}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to undo payment.");
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to undo payment.");
    }
  }

  async function handleDelete() {
    if (!loan) return;
    const ok = window.confirm(
      `Delete loan ${loan.loanNo} (${loan.memberId?.name}) and all linked transactions?`
    );
    if (!ok) return;
    const res = await fetch(`/api/loans/${loan._id}`, { method: "DELETE" });
    if (res.ok) {
      router.replace("/loans");
    } else {
      setError("Failed to delete loan.");
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-surface-subtle" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border border-border bg-surface"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !loan) {
    return (
      <div>
        <Link
          href="/loans"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Loans</span>
        </Link>
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
          {error || "Loan not found."}
        </div>
      </div>
    );
  }

  const paidCount = loan.schedule.filter(
    (s) => s.status === "PAID" || s.status === "PRIOR"
  ).length;
  const nextPending = loan.schedule.find((s) => s.status === "PENDING") ?? null;
  const today = new Date();

  const overdueEmis =
    loan.status === "CLOSED"
      ? 0
      : loan.schedule.filter((s) => {
          if (s.status !== "PENDING") return false;
          return calculateLoanLateFee({
            forMonth: s.month,
            paymentDate: today,
            remainingPrincipal: loan.outstandingPrincipal,
            config: lateFeeConfig,
          }).isLate;
        }).length;

  const displayStatus: LoanStatus =
    loan.status === "CLOSED"
      ? "CLOSED"
      : overdueEmis > 0
      ? "OVERDUE"
      : "ACTIVE";

  return (
    <div>
      <Link
        href="/loans"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Loans</span>
      </Link>

      {/* Header */}
      <div className="mt-3 mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {loan.loanNo}
            </h1>
            <span
              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                displayStatus === "CLOSED"
                  ? "border-border bg-surface-subtle text-muted"
                  : displayStatus === "OVERDUE"
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-sage-border bg-sage-soft text-sage"
              }`}
            >
              {displayStatus === "OVERDUE"
                ? `OVERDUE (${overdueEmis})`
                : displayStatus}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Borrower:{" "}
            {loan.memberId ? (
              <Link
                href={`/members/${loan.memberId._id}`}
                className="font-medium text-foreground hover:text-sage hover:underline"
              >
                {loan.memberId.name} ({loan.memberId.memberNo})
              </Link>
            ) : (
              "Unknown"
            )}{" "}
            · Started {formatDate(loan.startDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {loan.status !== "CLOSED" && (
            <>
              <button
                type="button"
                onClick={() => setForecloseOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-subtle"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-muted" />
                <span>Close Loan</span>
              </button>
              {nextPending && (
                <button
                  type="button"
                  onClick={() => setCollectEmi(nextPending)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover"
                >
                  <ArrowDownLeft className="h-4 w-4" />
                  <span>Collect EMI #{nextPending.emiNo}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* 4-Card KPI Strip */}
      <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Principal Amount
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {formatINR(loan.principalAmount)}
          </p>
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            {loan.interestRate}% p.a. ({loan.calculationMethod})
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Principal Remaining
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {formatINR(loan.outstandingPrincipal)}
          </p>
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            {paidCount} / {loan.tenureMonths} EMIs completed
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Monthly EMI
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {formatINR(loan.emiAmount)}
          </p>
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            {nextPending
              ? `Next due ${formatDate(nextPending.dueDate)}`
              : "All EMIs settled"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Interest &amp; Fines Collected
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-sage tabular-nums">
            {formatINR(loan.totalInterestPaid || 0)}
          </p>
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            + {formatINR(loan.totalFinesPaid || 0)} late fines
          </p>
        </div>
      </section>

      {/* Section Tabs */}
      <div className="mb-5 flex items-center gap-6 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("schedule")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "schedule"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>EMI Schedule</span>
          <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
            {loan.schedule.length}
          </span>
          {activeTab === "schedule" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "history"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>Payment History</span>
          <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
            {transactions.length}
          </span>
          {activeTab === "history" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("details")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "details"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>Details &amp; Guarantors</span>
          {activeTab === "details" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>
      </div>

      {/* Tab 1: EMI Schedule */}
      {activeTab === "schedule" && (
        <section className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                  <th className="px-5 py-3">EMI</th>
                  <th className="px-5 py-3">Due Date</th>
                  <th className="px-5 py-3 text-right">Principal</th>
                  <th className="px-5 py-3 text-right">Interest</th>
                  <th className="px-5 py-3 text-right">Total EMI</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loan.schedule.map((row) => {
                  const lateCheck =
                    row.status === "PENDING"
                      ? calculateLoanLateFee({
                          forMonth: row.month,
                          paymentDate: today,
                          remainingPrincipal: loan.outstandingPrincipal,
                          config: lateFeeConfig,
                        })
                      : null;

                  return (
                    <tr
                      key={row.emiNo}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="px-5 py-3 font-mono text-xs font-medium text-muted">
                        #{row.emiNo}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-foreground">
                        {formatDate(row.dueDate)}
                      </td>
                      <td className="px-5 py-3 text-right text-foreground">
                        {formatINR(
                          row.status === "PAID"
                            ? row.principalPaid
                            : row.principalDue
                        )}
                      </td>
                      <td className="px-5 py-3 text-right text-muted">
                        {formatINR(
                          row.status === "PAID"
                            ? row.interestPaid
                            : row.interestDue
                        )}
                      </td>
                      <td className="px-5 py-3 text-right font-medium text-foreground">
                        <p>
                          {formatINR(
                            row.status === "PAID"
                              ? row.principalPaid + row.interestPaid
                              : row.totalDue
                          )}
                        </p>
                        {row.finePaid > 0 && (
                          <p className="text-[11px] font-normal text-amber-700">
                            + {formatINR(row.finePaid)} fine
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {row.status === "PAID" ? (
                          <div>
                            <span className="inline-flex rounded-full border border-sage-border bg-sage-soft px-2 py-0.5 text-[11px] font-medium text-sage">
                              PAID
                            </span>
                            {row.paidDate && (
                              <p className="mt-0.5 text-[11px] text-muted">
                                {formatDate(row.paidDate)}
                              </p>
                            )}
                          </div>
                        ) : row.status === "PRIOR" ? (
                          <span className="inline-flex rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-muted">
                            PRIOR
                          </span>
                        ) : lateCheck?.isLate ? (
                          <div>
                            <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              LATE ({lateCheck.daysLate}d)
                            </span>
                            {lateCheck.suggestedFine > 0 && (
                              <p className="mt-0.5 text-[11px] text-amber-700">
                                Est. fine {formatINR(lateCheck.suggestedFine)}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
                            PENDING
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {row.status === "PENDING" && loan.status !== "CLOSED" ? (
                          <button
                            type="button"
                            onClick={() => setCollectEmi(row)}
                            className="inline-flex items-center gap-1 rounded-md border border-sage-border bg-sage-soft px-2.5 py-1 text-xs font-medium text-sage transition-colors hover:bg-sage hover:text-white"
                          >
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                            <span>Collect</span>
                          </button>
                        ) : row.status === "PAID" ? (
                          <button
                            type="button"
                            onClick={() => handleUndoEmi(row)}
                            title="Undo recorded EMI payment"
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-rose-50 hover:text-rose-600"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Undo</span>
                          </button>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 2: Payment History */}
      {activeTab === "history" && (
        <section className="overflow-hidden rounded-xl border border-border bg-surface">
          {transactions.length === 0 ? (
            <div className="px-6 py-14 text-center text-xs text-muted">
              No payment transactions recorded for this loan yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Details</th>
                    <th className="px-5 py-3">Mode</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {transactions.map((tx) => (
                    <tr key={tx._id}>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-muted tabular-nums">
                        {formatDate(tx.date)}
                      </td>
                      <td className="px-5 py-3 text-xs text-foreground">
                        <p>{tx.note || tx.category}</p>
                        {tx.fineAmount > 0 && (
                          <p className="text-[11px] text-amber-700 tabular-nums">
                            + {formatINR(tx.fineAmount)} late fine
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-muted">
                        {tx.paymentMode === "BANK_UPI" ? "Bank / UPI" : "Cash"}
                      </td>
                      <td
                        className={`whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums ${
                          tx.direction === "IN" ? "text-sage" : "text-rose-600"
                        }`}
                      >
                        {tx.direction === "IN" ? "+" : "−"}
                        {formatINR(tx.amount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        {tx.category === "LOAN_EMI" ? (
                          <button
                            type="button"
                            onClick={() => handleUndoTx(tx)}
                            title="Undo this payment"
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-rose-50 hover:text-rose-600"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Undo</span>
                          </button>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Details & Guarantors */}
      {activeTab === "details" && (
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-6">
            <h2 className="text-sm font-semibold text-foreground">
              Loan Terms
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Loan Type</dt>
                <dd className="font-medium text-foreground">{loan.loanType}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Processing Fee</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {formatINR(loan.processingFee)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Prior EMIs Paid</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {loan.priorEmisPaid}
                </dd>
              </div>
              {loan.notes && (
                <div className="border-t border-border pt-3">
                  <dt className="text-muted">Notes</dt>
                  <dd className="mt-1 text-foreground">{loan.notes}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 border-t border-border pt-4">
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Loan</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-6">
            <h2 className="text-sm font-semibold text-foreground">
              Guarantors ({loan.guarantorIds.length})
            </h2>
            {loan.guarantorIds.length === 0 ? (
              <p className="mt-4 text-xs text-muted">
                No guarantors linked to this loan.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border text-sm">
                {loan.guarantorIds.map((g) => (
                  <li
                    key={g._id}
                    className="flex items-center justify-between py-3"
                  >
                    <div>
                      <Link
                        href={`/members/${g._id}`}
                        className="font-medium text-foreground hover:text-sage hover:underline"
                      >
                        {g.name}
                      </Link>
                      <p className="font-mono text-xs text-muted">
                        {g.memberNo}
                      </p>
                    </div>
                    <span className="text-xs text-muted tabular-nums">
                      {g.phone || "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Collect EMI Modal */}
      {collectEmi && (
        <CollectEmiModal
          loanId={loan._id}
          loanNo={loan.loanNo}
          remainingPrincipal={loan.outstandingPrincipal}
          emi={collectEmi}
          lateFeeConfig={lateFeeConfig}
          onClose={() => setCollectEmi(null)}
          onSaved={() => {
            setCollectEmi(null);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {/* Early Closure Modal */}
      {forecloseOpen && (
        <EarlyClosureModal
          loanId={loan._id}
          loanNo={loan.loanNo}
          outstanding={loan.outstandingPrincipal}
          onClose={() => setForecloseOpen(false)}
          onSaved={() => {
            setForecloseOpen(false);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
}

/* ---------- Modals ---------- */

function CollectEmiModal({
  loanId,
  loanNo,
  remainingPrincipal,
  emi,
  lateFeeConfig,
  onClose,
  onSaved,
}: {
  loanId: string;
  loanNo: string;
  remainingPrincipal: number;
  emi: EmiRow;
  lateFeeConfig: LateFeeConfig;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [principalPaid, setPrincipalPaid] = useState(emi.principalDue);
  const [interestPaid, setInterestPaid] = useState(emi.interestDue);
  const [date, setDate] = useState(toDateInputValue(new Date()));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [fineOverride, setFineOverride] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const lateInfo = calculateLoanLateFee({
    forMonth: emi.month,
    paymentDate: date || new Date(),
    remainingPrincipal,
    config: lateFeeConfig,
  });

  const effectiveFine =
    fineOverride !== null ? fineOverride : lateInfo.suggestedFine;
  const totalReceiving =
    (Number.isFinite(principalPaid) ? principalPaid : 0) +
    (Number.isFinite(interestPaid) ? interestPaid : 0) +
    (Number.isFinite(effectiveFine) ? effectiveFine : 0);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/loans/${loanId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "EMI",
          emiNo: emi.emiNo,
          principalPaid,
          interestPaid,
          fineAmount: Math.max(0, effectiveFine),
          date,
          paymentMode,
          note,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to record EMI.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record EMI.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Collect EMI #{emi.emiNo} · {loanNo}
            </h2>
            <p className="mt-0.5 text-xs text-muted tabular-nums">
              Due {formatDate(emi.dueDate)} ({emi.month})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-surface-subtle"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="emi-p" className={LABEL_CLASS}>
                Principal (₹)
              </label>
              <input
                id="emi-p"
                type="number"
                min={0}
                step="any"
                required
                value={principalPaid}
                onChange={(e) => setPrincipalPaid(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="emi-i" className={LABEL_CLASS}>
                Interest (₹)
              </label>
              <input
                id="emi-i"
                type="number"
                min={0}
                step="any"
                required
                value={interestPaid}
                onChange={(e) => setInterestPaid(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="emi-date" className={LABEL_CLASS}>
                Payment Date
              </label>
              <input
                id="emi-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setFineOverride(null);
                }}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="emi-mode" className={LABEL_CLASS}>
                Mode
              </label>
              <select
                id="emi-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className={INPUT_CLASS}
              >
                <option value="CASH">Cash</option>
                <option value="BANK_UPI">Bank / UPI</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-subtle/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="emi-fine" className={LABEL_CLASS}>
                Late Fine (₹)
              </label>
              <div className="flex items-center gap-2 text-[11px]">
                {lateInfo.beforeStart ? (
                  <span className="text-muted">Prior period (₹0)</span>
                ) : lateInfo.isLate ? (
                  <span className="font-medium text-amber-700">
                    Late by {lateInfo.daysLate}d
                  </span>
                ) : (
                  <span className="text-sage">On time</span>
                )}
                {effectiveFine > 0 && (
                  <button
                    type="button"
                    onClick={() => setFineOverride(0)}
                    className="text-muted underline hover:text-foreground"
                  >
                    Waive
                  </button>
                )}
                {fineOverride !== null && (
                  <button
                    type="button"
                    onClick={() => setFineOverride(null)}
                    className="text-sage underline hover:text-sage-hover"
                  >
                    Auto
                  </button>
                )}
              </div>
            </div>
            <input
              id="emi-fine"
              type="number"
              min={0}
              step="any"
              value={effectiveFine}
              onChange={(e) =>
                setFineOverride(Math.max(0, Number(e.target.value)))
              }
              className={`${INPUT_CLASS} bg-surface tabular-nums`}
            />
          </div>

          <div className="rounded-lg border border-sage-border bg-sage-soft px-3.5 py-2.5 text-xs text-sage tabular-nums">
            Total Collecting:{" "}
            <strong className="font-semibold">
              {formatINR(totalReceiving)}
            </strong>{" "}
            <span className="text-sage/80">
              (P: {formatINR(principalPaid)} + I: {formatINR(interestPaid)} +
              Fine: {formatINR(effectiveFine)})
            </span>
          </div>

          <div>
            <label htmlFor="emi-note" className={LABEL_CLASS}>
              Note (optional)
            </label>
            <input
              id="emi-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
            >
              {saving ? "Saving…" : "Record EMI"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EarlyClosureModal({
  loanId,
  loanNo,
  outstanding,
  onClose,
  onSaved,
}: {
  loanId: string;
  loanNo: string;
  outstanding: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [principalPaid, setPrincipalPaid] = useState(outstanding);
  const [interestPaid, setInterestPaid] = useState(0);
  const [fineAmount, setFineAmount] = useState(0);
  const [date, setDate] = useState(toDateInputValue(new Date()));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/loans/${loanId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "FORECLOSE",
          principalPaid,
          interestPaid,
          fineAmount,
          date,
          paymentMode,
          note,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to close loan.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to close loan.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Early Loan Closure · {loanNo}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Settles remaining principal and marks this loan Closed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-surface-subtle"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="fc-p" className={LABEL_CLASS}>
                Principal (₹)
              </label>
              <input
                id="fc-p"
                type="number"
                min={0}
                step="any"
                required
                value={principalPaid}
                onChange={(e) => setPrincipalPaid(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="fc-i" className={LABEL_CLASS}>
                Interest (₹)
              </label>
              <input
                id="fc-i"
                type="number"
                min={0}
                step="any"
                value={interestPaid}
                onChange={(e) => setInterestPaid(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="fc-f" className={LABEL_CLASS}>
                Fine (₹)
              </label>
              <input
                id="fc-f"
                type="number"
                min={0}
                step="any"
                value={fineAmount}
                onChange={(e) => setFineAmount(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fc-date" className={LABEL_CLASS}>
                Closure Date
              </label>
              <input
                id="fc-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="fc-mode" className={LABEL_CLASS}>
                Mode
              </label>
              <select
                id="fc-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className={INPUT_CLASS}
              >
                <option value="CASH">Cash</option>
                <option value="BANK_UPI">Bank / UPI</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fc-note" className={LABEL_CLASS}>
              Note (optional)
            </label>
            <input
              id="fc-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="rounded-lg border border-sage-border bg-sage-soft px-3.5 py-2.5 text-xs text-sage tabular-nums">
            Total Settlement:{" "}
            <strong className="font-semibold">
              {formatINR(principalPaid + interestPaid + fineAmount)}
            </strong>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
            >
              {saving ? "Closing…" : "Close Loan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
