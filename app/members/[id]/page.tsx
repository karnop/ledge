"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, Minus } from "lucide-react";
import {
  MemberFormModal,
  type MemberDefaults,
  type MemberRecord,
} from "@/components/MemberFormModal";
import { formatDate, formatINR, toDateInputValue } from "@/lib/format";
import type { MemberStatus } from "@/models/Member";
import type {
  PaymentMode,
  TransactionCategory,
  TransactionDirection,
} from "@/models/Transaction";

interface TransactionRecord {
  _id: string;
  category: TransactionCategory;
  direction: TransactionDirection;
  amount: number;
  fineAmount: number;
  sharesDelta?: number;
  balanceAfter?: number;
  forMonth?: string;
  date: string;
  paymentMode: PaymentMode;
  note: string;
}

interface HoldingsSummary {
  sharesCount: number;
  shareCapital: number;
  savingsBalance: number;
  savingsOpeningBalance?: number;
  activeRds: number;
  activeLoans: number;
}

const STATUS_BADGE: Record<MemberStatus, string> = {
  ACTIVE: "border-sage-border bg-sage-soft text-sage",
  INACTIVE: "border-border bg-surface-subtle text-muted",
  RESIGNED: "border-rose-200 bg-rose-50 text-rose-700",
};

const CATEGORY_LABEL: Record<TransactionCategory, string> = {
  SHARE_ALLOTMENT: "Share Allotment",
  SHARE_SURRENDER: "Share Surrender",
  JOINING_FEE: "Joining Fee",
  SAVINGS_DEPOSIT: "Savings Deposit",
  SAVINGS_WITHDRAWAL: "Savings Withdrawal",
  RD_INSTALLMENT: "RD Installment",
  RD_MATURITY: "RD Maturity",
  FD_DEPOSIT: "FD Deposit",
  FD_MATURITY: "FD Maturity",
  LOAN_DISBURSEMENT: "Loan Disbursed",
  LOAN_EMI: "Loan EMI",
  LATE_FEE: "Late Fee",
  INTEREST: "Interest",
};

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none";

export default function MemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [member, setMember] = useState<MemberRecord | null>(null);
  const [defaults, setDefaults] = useState<MemberDefaults>({
    shareFaceValue: 100,
    minShares: 5,
    joiningFee: 100,
  });
  const [holdings, setHoldings] = useState<HoldingsSummary>({
    sharesCount: 0,
    shareCapital: 0,
    savingsBalance: 0,
    activeRds: 0,
    activeLoans: 0,
  });
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [editOpen, setEditOpen] = useState(false);

  // Share adjustment form
  const [shareAction, setShareAction] = useState<"ALLOT" | "SURRENDER">("ALLOT");
  const [shareQty, setShareQty] = useState(1);
  const [shareDate, setShareDate] = useState(toDateInputValue(new Date()));
  const [shareMode, setShareMode] = useState<PaymentMode>("CASH");
  const [shareNote, setShareNote] = useState("");
  const [submittingShare, setSubmittingShare] = useState(false);
  const [shareError, setShareError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/members/${id}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          member?: MemberRecord;
          defaults?: MemberDefaults;
          holdings?: HoldingsSummary;
          transactions?: TransactionRecord[];
          error?: string;
        };
        if (!res.ok || !data.member) {
          throw new Error(data.error || "Member not found.");
        }
        if (!active) return;
        setMember(data.member);
        if (data.defaults) setDefaults(data.defaults);
        if (data.holdings) setHoldings(data.holdings);
        setTransactions(data.transactions ?? []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load member.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, refreshTick]);

  async function handleShareSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmittingShare(true);
    setShareError("");

    try {
      const res = await fetch(`/api/members/${id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: shareAction,
          shares: shareQty,
          date: shareDate,
          paymentMode: shareMode,
          note: shareNote,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to update shares.");
      }
      setShareQty(1);
      setShareNote("");
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Failed to update shares."
      );
    } finally {
      setSubmittingShare(false);
    }
  }

  function handleMemberSaved() {
    setEditOpen(false);
    // Check if member still exists (might have been deleted from modal)
    fetch(`/api/members/${id}`)
      .then((res) => {
        if (res.status === 404) {
          router.replace("/members");
        } else {
          setRefreshTick((t) => t + 1);
        }
      })
      .catch(() => setRefreshTick((t) => t + 1));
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

  if (error || !member) {
    return (
      <div>
        <Link
          href="/members"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Members</span>
        </Link>
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
          {error || "Member not found."}
        </div>
      </div>
    );
  }

  const shareTxValue =
    (Number.isFinite(shareQty) ? shareQty : 0) * defaults.shareFaceValue;

  return (
    <div>
      {/* Top Breadcrumb & Header */}
      <Link
        href="/members"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Members</span>
      </Link>

      <div className="mt-3 mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {member.name}
            </h1>
            <span className="rounded-md bg-sage-soft px-2 py-0.5 font-mono text-xs font-medium text-sage">
              {member.memberNo}
            </span>
            <span
              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                STATUS_BADGE[member.status]
              }`}
            >
              {member.status}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Joined {formatDate(member.joiningDate)}
            {member.phone ? ` · ${member.phone}` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEditOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
        >
          <Pencil className="h-3.5 w-3.5 text-muted" />
          <span>Edit Profile</span>
        </button>
      </div>

      {/* 360° Holdings Strip */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Share Capital
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {formatINR(holdings.shareCapital)}
          </p>
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            {holdings.sharesCount} shares @ {formatINR(defaults.shareFaceValue)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Savings Balance
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {formatINR(holdings.savingsBalance)}
          </p>
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            {holdings.savingsOpeningBalance && holdings.savingsOpeningBalance > 0
              ? `Includes ${formatINR(holdings.savingsOpeningBalance)} prior`
              : "SB account"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Active RDs
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {holdings.activeRds}
          </p>
          <p className="mt-0.5 text-xs text-muted">Recurring deposits</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Active Loans
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {holdings.activeLoans}
          </p>
          <p className="mt-0.5 text-xs text-muted">Borrowed by member</p>
        </div>
      </section>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Profile Details + Share Adjustment */}
        <div className="space-y-6">
          {/* Quick Share Action */}
          <section className="rounded-xl border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Manage Shares
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Allot additional shares or record a share surrender.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-background p-1">
              <button
                type="button"
                onClick={() => {
                  setShareAction("ALLOT");
                  setShareError("");
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  shareAction === "ALLOT"
                    ? "bg-sage-soft text-sage"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Allot</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShareAction("SURRENDER");
                  setShareError("");
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  shareAction === "SURRENDER"
                    ? "bg-rose-50 text-rose-700"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <Minus className="h-3.5 w-3.5" />
                <span>Surrender</span>
              </button>
            </div>

            <form onSubmit={handleShareSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="s-qty"
                    className="block text-xs font-medium text-muted"
                  >
                    Shares
                  </label>
                  <input
                    id="s-qty"
                    type="number"
                    min={1}
                    max={
                      shareAction === "SURRENDER"
                        ? Math.max(1, member.sharesCount)
                        : undefined
                    }
                    step={1}
                    required
                    value={shareQty}
                    onChange={(e) => setShareQty(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-muted">
                    Amount
                  </span>
                  <div className="mt-1 flex h-[38px] items-center rounded-lg border border-border bg-surface-subtle px-3 text-sm font-medium text-foreground tabular-nums">
                    {formatINR(shareTxValue)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="s-date"
                    className="block text-xs font-medium text-muted"
                  >
                    Date
                  </label>
                  <input
                    id="s-date"
                    type="date"
                    value={shareDate}
                    onChange={(e) => setShareDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="s-mode"
                    className="block text-xs font-medium text-muted"
                  >
                    Mode
                  </label>
                  <select
                    id="s-mode"
                    value={shareMode}
                    onChange={(e) =>
                      setShareMode(e.target.value as PaymentMode)
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK_UPI">Bank / UPI</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="s-note"
                  className="block text-xs font-medium text-muted"
                >
                  Note (optional)
                </label>
                <input
                  id="s-note"
                  type="text"
                  value={shareNote}
                  onChange={(e) => setShareNote(e.target.value)}
                  placeholder={
                    shareAction === "ALLOT"
                      ? "Additional share purchase"
                      : "Share refund on request"
                  }
                  className={INPUT_CLASS}
                />
              </div>

              {shareError && (
                <p className="text-xs font-medium text-rose-600">{shareError}</p>
              )}

              <button
                type="submit"
                disabled={
                  submittingShare ||
                  (shareAction === "SURRENDER" && member.sharesCount === 0)
                }
                className="w-full rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover disabled:opacity-50"
              >
                {submittingShare
                  ? "Recording…"
                  : shareAction === "ALLOT"
                  ? `Allot ${shareQty} Share${shareQty > 1 ? "s" : ""}`
                  : `Surrender ${shareQty} Share${shareQty > 1 ? "s" : ""}`}
              </button>
            </form>
          </section>

          {/* Member Details Card */}
          <section className="rounded-xl border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Member Details
            </h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Father / Spouse</dt>
                <dd className="text-right font-medium text-foreground">
                  {member.fatherOrSpouseName || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Date of Birth</dt>
                <dd className="text-right font-medium text-foreground tabular-nums">
                  {formatDate(member.dob)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Joining Fee Paid</dt>
                <dd className="text-right font-medium text-foreground tabular-nums">
                  {formatINR(member.joiningFeePaid)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Address</dt>
                <dd className="max-w-[60%] text-right font-medium text-foreground">
                  {member.address || "—"}
                </dd>
              </div>
              <div className="border-t border-border pt-3">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Nominee</dt>
                  <dd className="text-right font-medium text-foreground">
                    {member.nominee?.name
                      ? `${member.nominee.name}${
                          member.nominee.relation
                            ? ` (${member.nominee.relation})`
                            : ""
                        }`
                      : "—"}
                  </dd>
                </div>
                {member.nominee?.phone && (
                  <div className="mt-1.5 flex justify-between gap-4">
                    <dt className="text-muted">Nominee Phone</dt>
                    <dd className="text-right font-medium text-foreground tabular-nums">
                      {member.nominee.phone}
                    </dd>
                  </div>
                )}
              </div>
              <div className="border-t border-border pt-3">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Aadhaar</dt>
                  <dd className="text-right font-mono font-medium text-foreground">
                    {member.kyc?.aadhaarNo || "—"}
                  </dd>
                </div>
                <div className="mt-1.5 flex justify-between gap-4">
                  <dt className="text-muted">PAN</dt>
                  <dd className="text-right font-mono font-medium text-foreground">
                    {member.kyc?.panNo || "—"}
                  </dd>
                </div>
              </div>
              {member.notes && (
                <div className="border-t border-border pt-3">
                  <dt className="text-muted">Notes</dt>
                  <dd className="mt-1 text-foreground">{member.notes}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>

        {/* Right Column: Unified Transaction History */}
        <section className="overflow-hidden rounded-xl border border-border bg-surface lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Transaction History
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Chronological ledger of shares, fees, deposits, RDs, and loans.
              </p>
            </div>
            <span className="text-xs text-muted tabular-nums">
              {transactions.length} entr{transactions.length === 1 ? "y" : "ies"}
            </span>
          </div>

          {transactions.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-muted">
              No transactions recorded for this member yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Type</th>
                    <th className="px-5 py-3">Details</th>
                    <th className="px-5 py-3">Mode</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {transactions.map((tx) => (
                    <tr
                      key={tx._id}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-muted tabular-nums">
                        {formatDate(tx.date)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span className="inline-flex rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-foreground">
                          {CATEGORY_LABEL[tx.category] || tx.category}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs text-muted">
                        <p className="text-foreground">{tx.note || "—"}</p>
                        {tx.fineAmount > 0 && (
                          <p className="text-[11px] text-amber-700 tabular-nums">
                            Includes {formatINR(tx.fineAmount)} late fine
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {editOpen && (
        <MemberFormModal
          member={member}
          defaults={defaults}
          onClose={() => setEditOpen(false)}
          onSaved={handleMemberSaved}
        />
      )}
    </div>
  );
}
