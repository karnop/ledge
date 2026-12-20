"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Minus, Pencil, Plus, Layers, X } from "lucide-react";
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
  rdBalance?: number;
  activeLoans: number;
  loanOutstanding?: number;
}

interface BorrowedLoanRecord {
  _id: string;
  loanNo: string;
  loanType: string;
  principalAmount: number;
  emiAmount: number;
  outstandingPrincipal: number;
  interestRate: number;
  tenureMonths: number;
  status: string;
  guarantorIds: { _id: string; memberNo: string; name: string }[];
}

interface GuaranteedLoanRecord {
  _id: string;
  loanNo: string;
  memberId: { _id: string; memberNo: string; name: string } | null;
  principalAmount: number;
  outstandingPrincipal: number;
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

const PAGE_SIZE = 25;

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
  const [borrowedLoans, setBorrowedLoans] = useState<BorrowedLoanRecord[]>([]);
  const [guaranteedLoans, setGuaranteedLoans] = useState<
    GuaranteedLoanRecord[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [activeTab, setActiveTab] = useState<"history" | "loans" | "details">(
    "history"
  );
  const [txPage, setTxPage] = useState(1);

  const [editOpen, setEditOpen] = useState(false);
  const [sharesModalOpen, setSharesModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/members/${id}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          member?: MemberRecord;
          defaults?: MemberDefaults;
          holdings?: HoldingsSummary;
          borrowedLoans?: BorrowedLoanRecord[];
          guaranteedLoans?: GuaranteedLoanRecord[];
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
        setBorrowedLoans(data.borrowedLoans ?? []);
        setGuaranteedLoans(data.guaranteedLoans ?? []);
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

  function handleMemberSaved() {
    setEditOpen(false);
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

  const totalTxPages = Math.max(1, Math.ceil(transactions.length / PAGE_SIZE));
  const safeTxPage = Math.min(txPage, totalTxPages);
  const pagedTransactions = transactions.slice(
    (safeTxPage - 1) * PAGE_SIZE,
    safeTxPage * PAGE_SIZE
  );
  const loansBadgeCount = borrowedLoans.length + guaranteedLoans.length;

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

      <div className="mt-3 mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSharesModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
          >
            <Layers className="h-3.5 w-3.5 text-muted" />
            <span>Manage Shares</span>
          </button>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
          >
            <Pencil className="h-3.5 w-3.5 text-muted" />
            <span>Edit Profile</span>
          </button>
        </div>
      </div>

      {/* 360° Holdings Strip */}
      <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
            {holdings.savingsOpeningBalance &&
            holdings.savingsOpeningBalance > 0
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
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            {holdings.rdBalance && holdings.rdBalance > 0
              ? `${formatINR(holdings.rdBalance)} deposited`
              : "Recurring deposits"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Active Loans
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {holdings.activeLoans}
          </p>
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            {holdings.loanOutstanding && holdings.loanOutstanding > 0
              ? `${formatINR(holdings.loanOutstanding)} remaining`
              : "Borrowed by member"}
          </p>
        </div>
      </section>

      {/* Clean Section Tabs */}
      <div className="mb-5 flex items-center gap-6 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "history"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>Transaction History</span>
          <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
            {transactions.length}
          </span>
          {activeTab === "history" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("loans")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "loans"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>Loans &amp; Guarantees</span>
          <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
            {loansBadgeCount}
          </span>
          {activeTab === "loans" && (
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
          <span>Member Details</span>
          {activeTab === "details" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>
      </div>

      {/* Tab 1: Transaction History */}
      {activeTab === "history" && (
        <section className="overflow-hidden rounded-xl border border-border bg-surface">
          {transactions.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-muted">
              No transactions recorded for this member yet.
            </div>
          ) : (
            <>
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
                    {pagedTransactions.map((tx) => (
                      <tr
                        key={tx._id}
                        className="transition-colors hover:bg-surface-subtle/40"
                      >
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-muted tabular-nums">
                          {formatDate(tx.date)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span className="inline-flex rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-foreground">
                            {CATEGORY_LABEL[tx.category] || tx.category}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-muted">
                          <p className="text-foreground">{tx.note || "—"}</p>
                          {tx.fineAmount > 0 && (
                            <p className="text-[11px] text-amber-700 tabular-nums">
                              Includes {formatINR(tx.fineAmount)} late fine
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-muted">
                          {tx.paymentMode === "BANK_UPI"
                            ? "Bank / UPI"
                            : "Cash"}
                        </td>
                        <td
                          className={`whitespace-nowrap px-5 py-3.5 text-right font-medium tabular-nums ${
                            tx.direction === "IN"
                              ? "text-sage"
                              : "text-rose-600"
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

              {totalTxPages > 1 && (
                <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted">
                  <span className="tabular-nums">
                    Page {safeTxPage} of {totalTxPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeTxPage <= 1}
                      onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                      className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:bg-surface-subtle disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safeTxPage >= totalTxPages}
                      onClick={() =>
                        setTxPage((p) => Math.min(totalTxPages, p + 1))
                      }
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
      )}

      {/* Tab 2: Loans & Guarantees */}
      {activeTab === "loans" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-surface p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Loans Taken ({borrowedLoans.length})
              </h2>
              <Link
                href="/loans"
                className="text-xs font-medium text-sage hover:underline"
              >
                Open Loans Desk
              </Link>
            </div>

            {borrowedLoans.length === 0 ? (
              <p className="mt-6 text-xs text-muted">
                This member has not taken any loans.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border text-sm">
                {borrowedLoans.map((bl) => (
                  <li key={bl._id} className="py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/loans/${bl._id}`}
                        className="font-mono text-xs font-medium text-sage hover:underline"
                      >
                        {bl.loanNo}
                      </Link>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatINR(bl.outstandingPrincipal)} left
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted tabular-nums">
                      Principal {formatINR(bl.principalAmount)} · EMI{" "}
                      {formatINR(bl.emiAmount)}/mo · {bl.interestRate}% ·{" "}
                      {bl.status}
                    </p>
                    {bl.guarantorIds && bl.guarantorIds.length > 0 && (
                      <p className="mt-1.5 text-xs text-muted">
                        Guarantor{bl.guarantorIds.length > 1 ? "s" : ""}:{" "}
                        {bl.guarantorIds.map((g, i) => (
                          <span key={g._id}>
                            {i > 0 && ", "}
                            <Link
                              href={`/members/${g._id}`}
                              className="font-medium text-foreground hover:text-sage hover:underline"
                            >
                              {g.name} ({g.memberNo})
                            </Link>
                          </span>
                        ))}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-border bg-surface p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Guarantor For ({guaranteedLoans.length})
              </h2>
              <Link
                href="/loans"
                className="text-xs font-medium text-sage hover:underline"
              >
                Open Loans Desk
              </Link>
            </div>

            {guaranteedLoans.length === 0 ? (
              <p className="mt-6 text-xs text-muted">
                This member is not guaranteeing any active loans.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border text-sm">
                {guaranteedLoans.map((gl) => (
                  <li
                    key={gl._id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div>
                      <Link
                        href={`/loans/${gl._id}`}
                        className="font-mono text-xs font-medium text-sage hover:underline"
                      >
                        {gl.loanNo}
                      </Link>
                      {gl.memberId ? (
                        <p className="mt-0.5 text-sm">
                          <Link
                            href={`/members/${gl.memberId._id}`}
                            className="font-medium text-foreground hover:text-sage hover:underline"
                          >
                            {gl.memberId.name}
                          </Link>{" "}
                          <span className="font-mono text-xs text-muted">
                            ({gl.memberId.memberNo})
                          </span>
                        </p>
                      ) : (
                        <p className="text-xs text-muted">Unknown borrower</p>
                      )}
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold text-foreground">
                        {formatINR(gl.outstandingPrincipal)}
                      </p>
                      <p className="text-xs text-muted">remaining</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Tab 3: Member Details */}
      {activeTab === "details" && (
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-6">
            <h2 className="text-sm font-semibold text-foreground">
              Personal &amp; Membership
            </h2>
            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Father / Spouse</dt>
                <dd className="text-right font-medium text-foreground">
                  {member.fatherOrSpouseName || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Phone</dt>
                <dd className="text-right font-medium text-foreground tabular-nums">
                  {member.phone || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Date of Birth</dt>
                <dd className="text-right font-medium text-foreground tabular-nums">
                  {formatDate(member.dob)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Joining Date</dt>
                <dd className="text-right font-medium text-foreground tabular-nums">
                  {formatDate(member.joiningDate)}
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
            </dl>
          </div>

          <div className="rounded-xl border border-border bg-surface p-6">
            <h2 className="text-sm font-semibold text-foreground">
              Nominee &amp; KYC Reference
            </h2>
            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Nominee Name</dt>
                <dd className="text-right font-medium text-foreground">
                  {member.nominee?.name || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Relation</dt>
                <dd className="text-right font-medium text-foreground">
                  {member.nominee?.relation || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Nominee Phone</dt>
                <dd className="text-right font-medium text-foreground tabular-nums">
                  {member.nominee?.phone || "—"}
                </dd>
              </div>
              <div className="border-t border-border pt-3.5">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Aadhaar</dt>
                  <dd className="text-right font-mono text-xs font-medium text-foreground">
                    {member.kyc?.aadhaarNo || "—"}
                  </dd>
                </div>
                <div className="mt-3 flex justify-between gap-4">
                  <dt className="text-muted">PAN</dt>
                  <dd className="text-right font-mono text-xs font-medium text-foreground">
                    {member.kyc?.panNo || "—"}
                  </dd>
                </div>
              </div>
              {member.notes && (
                <div className="border-t border-border pt-3.5">
                  <dt className="text-muted">Notes</dt>
                  <dd className="mt-1 text-foreground">{member.notes}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>
      )}

      {/* Manage Shares Modal (on-demand) */}
      {sharesModalOpen && (
        <ManageSharesModal
          member={member}
          shareFaceValue={defaults.shareFaceValue}
          onClose={() => setSharesModalOpen(false)}
          onSaved={() => {
            setSharesModalOpen(false);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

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

/* ---------- On-Demand Manage Shares Modal ---------- */

function ManageSharesModal({
  member,
  shareFaceValue,
  onClose,
  onSaved,
}: {
  member: MemberRecord;
  shareFaceValue: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [action, setAction] = useState<"ALLOT" | "SURRENDER">("ALLOT");
  const [qty, setQty] = useState(1);
  const [date, setDate] = useState(toDateInputValue(new Date()));
  const [mode, setMode] = useState<PaymentMode>("CASH");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const txValue = (Number.isFinite(qty) ? qty : 0) * shareFaceValue;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`/api/members/${member._id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          shares: qty,
          date,
          paymentMode: mode,
          note,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update shares.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update shares.");
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Manage Shares · {member.name}
            </h2>
            <p className="mt-0.5 text-xs text-muted tabular-nums">
              Currently holds {member.sharesCount} shares (
              {formatINR(member.sharesCount * shareFaceValue)})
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

          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-background p-1">
            <button
              type="button"
              onClick={() => {
                setAction("ALLOT");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                action === "ALLOT"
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
                setAction("SURRENDER");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                action === "SURRENDER"
                  ? "bg-rose-50 text-rose-700"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Minus className="h-3.5 w-3.5" />
              <span>Surrender</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ms-qty"
                className="block text-xs font-medium text-muted"
              >
                Shares
              </label>
              <input
                id="ms-qty"
                type="number"
                min={1}
                max={
                  action === "SURRENDER"
                    ? Math.max(1, member.sharesCount)
                    : undefined
                }
                step={1}
                required
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <span className="block text-xs font-medium text-muted">
                Amount
              </span>
              <div className="mt-1 flex h-[38px] items-center rounded-lg border border-border bg-surface-subtle px-3 text-sm font-medium text-foreground tabular-nums">
                {formatINR(txValue)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ms-date"
                className="block text-xs font-medium text-muted"
              >
                Date
              </label>
              <input
                id="ms-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="ms-mode"
                className="block text-xs font-medium text-muted"
              >
                Mode
              </label>
              <select
                id="ms-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as PaymentMode)}
                className={INPUT_CLASS}
              >
                <option value="CASH">Cash</option>
                <option value="BANK_UPI">Bank / UPI</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="ms-note"
              className="block text-xs font-medium text-muted"
            >
              Note (optional)
            </label>
            <input
              id="ms-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                action === "ALLOT"
                  ? "Additional share purchase"
                  : "Share refund on request"
              }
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
              disabled={
                submitting ||
                (action === "SURRENDER" && member.sharesCount === 0)
              }
              className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
            >
              {submitting
                ? "Recording…"
                : action === "ALLOT"
                ? `Allot ${qty} Share${qty > 1 ? "s" : ""}`
                : `Surrender ${qty} Share${qty > 1 ? "s" : ""}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
