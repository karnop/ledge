"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import { SavingsMonthlyTracker } from "@/components/SavingsMonthlyTracker";
import { formatDate, formatINR, toDateInputValue } from "@/lib/format";
import { calculateLateFee, type LateFeeConfig } from "@/lib/lateFee";
import type { DepositAccountStatus } from "@/models/DepositAccount";
import type { PaymentMode, TransactionCategory } from "@/models/Transaction";

interface PopulatedMember {
  _id: string;
  memberNo: string;
  name: string;
  phone?: string;
  status?: string;
}

interface SavingsAccountRecord {
  _id: string;
  accountNo: string;
  memberId: PopulatedMember;
  openingBalance: number;
  openingBalanceDate?: string | null;
  balance: number;
  interestRate: number;
  status: DepositAccountStatus;
  notes: string;
}

interface SavingsTransactionRecord {
  _id: string;
  memberId: PopulatedMember;
  accountId: { _id: string; accountNo: string } | null;
  category: TransactionCategory;
  direction: "IN" | "OUT";
  amount: number;
  fineAmount: number;
  forMonth?: string;
  date: string;
  paymentMode: PaymentMode;
  note: string;
}

interface SavingsSummary {
  totalAccounts: number;
  activeAccounts: number;
  totalOpeningBalance: number;
  totalCurrentBalance: number;
}

interface SavingsDefaults {
  defaultSavingsRate: number;
  defaultMonthlySavings: number;
}

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none";
const LABEL_CLASS = "block text-xs font-medium text-muted";

function currentMonthValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function SavingsPage() {
  const [accounts, setAccounts] = useState<SavingsAccountRecord[]>([]);
  const [membersWithoutAccount, setMembersWithoutAccount] = useState<
    PopulatedMember[]
  >([]);
  const [recentTransactions, setRecentTransactions] = useState<
    SavingsTransactionRecord[]
  >([]);
  const [summary, setSummary] = useState<SavingsSummary>({
    totalAccounts: 0,
    activeAccounts: 0,
    totalOpeningBalance: 0,
    totalCurrentBalance: 0,
  });
  const [defaults, setDefaults] = useState<SavingsDefaults>({
    defaultSavingsRate: 4,
    defaultMonthlySavings: 500,
  });
  const [lateFeeConfig, setLateFeeConfig] = useState<LateFeeConfig>({
    monthlyDueDay: 10,
    graceDays: 5,
    lateFeeType: "FLAT",
    lateFeeAmount: 50,
  });

  const [activeTab, setActiveTab] = useState<
    "accounts" | "monthly" | "entries"
  >("accounts");
  const [selectedMonth, setSelectedMonth] = useState(currentMonthValue());
  const [query, setQuery] = useState("");
  const [accountPage, setAccountPage] = useState(1);
  const [entryQuery, setEntryQuery] = useState("");
  const [entryFilter, setEntryFilter] = useState<
    "ALL" | "DEPOSIT" | "WITHDRAWAL"
  >("ALL");
  const [entryPage, setEntryPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const PAGE_SIZE = 25;

  // Modals
  const [openAccModal, setOpenAccModal] = useState(false);
  const [editAccModal, setEditAccModal] = useState<SavingsAccountRecord | null>(
    null
  );
  const [txModal, setTxModal] = useState<{
    accountId: string;
    type: "DEPOSIT" | "WITHDRAWAL";
    forMonth?: string;
  } | null>(null);
  const [editTxModal, setEditTxModal] =
    useState<SavingsTransactionRecord | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/savings")
      .then(async (res) => {
        const data = (await res.json()) as {
          accounts?: SavingsAccountRecord[];
          membersWithoutAccount?: PopulatedMember[];
          recentTransactions?: SavingsTransactionRecord[];
          summary?: SavingsSummary;
          defaults?: SavingsDefaults;
          lateFeeConfig?: LateFeeConfig;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Failed to load savings accounts.");
        }
        if (!active) return;
        setAccounts(data.accounts ?? []);
        setMembersWithoutAccount(data.membersWithoutAccount ?? []);
        setRecentTransactions(data.recentTransactions ?? []);
        if (data.summary) setSummary(data.summary);
        if (data.defaults) setDefaults(data.defaults);
        if (data.lateFeeConfig) setLateFeeConfig(data.lateFeeConfig);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load savings."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const filteredAccounts = accounts.filter((acc) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      acc.accountNo.toLowerCase().includes(q) ||
      acc.memberId?.name?.toLowerCase().includes(q) ||
      acc.memberId?.memberNo?.toLowerCase().includes(q) ||
      acc.memberId?.phone?.toLowerCase().includes(q)
    );
  });

  const totalAccountPages = Math.max(
    1,
    Math.ceil(filteredAccounts.length / PAGE_SIZE)
  );
  const safeAccountPage = Math.min(accountPage, totalAccountPages);
  const pagedAccounts = filteredAccounts.slice(
    (safeAccountPage - 1) * PAGE_SIZE,
    safeAccountPage * PAGE_SIZE
  );

  const filteredTransactions = recentTransactions.filter((tx) => {
    if (entryFilter === "DEPOSIT" && tx.category !== "SAVINGS_DEPOSIT")
      return false;
    if (entryFilter === "WITHDRAWAL" && tx.category !== "SAVINGS_WITHDRAWAL")
      return false;
    const q = entryQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      tx.memberId?.name?.toLowerCase().includes(q) ||
      tx.memberId?.memberNo?.toLowerCase().includes(q) ||
      tx.accountId?.accountNo?.toLowerCase().includes(q) ||
      tx.note?.toLowerCase().includes(q) ||
      tx.forMonth?.toLowerCase().includes(q)
    );
  });

  const totalEntryPages = Math.max(
    1,
    Math.ceil(filteredTransactions.length / PAGE_SIZE)
  );
  const safeEntryPage = Math.min(entryPage, totalEntryPages);
  const pagedTransactions = filteredTransactions.slice(
    (safeEntryPage - 1) * PAGE_SIZE,
    safeEntryPage * PAGE_SIZE
  );

  async function handleDeleteTx(tx: SavingsTransactionRecord) {
    const ok = window.confirm(
      `Delete ${
        tx.category === "SAVINGS_DEPOSIT" ? "deposit" : "withdrawal"
      } of ${formatINR(tx.amount)} for ${tx.memberId?.name ?? "member"}? The account balance will be recalculated.`
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/transactions/${tx._id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to delete entry.");
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete entry.");
    }
  }

  return (
    <div>
      <PageHeader
        title="Savings"
        description="Manage member savings accounts, prior opening balances, and one-by-one deposits or withdrawals."
        actions={
          <>
            <button
              type="button"
              onClick={() => setOpenAccModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
            >
              <Plus className="h-4 w-4 text-muted" />
              <span>Open Account</span>
            </button>
            <button
              type="button"
              disabled={accounts.length === 0}
              onClick={() =>
                setTxModal({
                  accountId: accounts[0]?._id ?? "",
                  type: "DEPOSIT",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ArrowDownLeft className="h-4 w-4" />
              <span>Record Entry</span>
            </button>
          </>
        }
      />

      {/* Summary Strip */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Total Savings Balance
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(summary.totalCurrentBalance)
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Prior balances + recorded entries
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Already Deposited (Opening)
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(summary.totalOpeningBalance)
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Editable anytime per member
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Savings Accounts
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                {summary.activeAccounts}
                <span className="ml-1.5 text-xs font-normal text-muted">
                  active
                </span>
              </>
            )}
          </div>
          <div className="mt-0.5 text-xs text-muted">
            {loading ? (
              <Skeleton className="h-3.5 w-32" />
            ) : (
              <>
                {membersWithoutAccount.length} member
                {membersWithoutAccount.length === 1 ? "" : "s"} without SB
                account
              </>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Section Tabs */}
      <div className="mb-5 flex items-center gap-6 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("accounts")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "accounts"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>Accounts</span>
          <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
            {accounts.length}
          </span>
          {activeTab === "accounts" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("monthly")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "monthly"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>Monthly Tracker</span>
          {activeTab === "monthly" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("entries")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "entries"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>Recent Entries</span>
          <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
            {recentTransactions.length}
          </span>
          {activeTab === "entries" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>
      </div>

      {activeTab === "accounts" ? (
        <>
          {/* Accounts Search Bar */}
          <div className="mb-4 flex items-center justify-between gap-3">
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
                  setAccountPage(1);
                }}
                placeholder="Search account, member, or phone…"
                className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none"
              />
            </div>
            {filteredAccounts.length > 0 && (
              <span className="hidden text-xs text-muted tabular-nums sm:inline">
                Showing {(safeAccountPage - 1) * PAGE_SIZE + 1}–
                {Math.min(
                  safeAccountPage * PAGE_SIZE,
                  filteredAccounts.length
                )}{" "}
                of {filteredAccounts.length}
              </span>
            )}
          </div>

          {/* Savings Accounts Table */}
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
            ) : filteredAccounts.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sage-soft text-sage">
                  <Wallet className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">
                  {query.trim()
                    ? "No matching savings accounts"
                    : "No savings accounts opened yet"}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {query.trim()
                    ? "Try a different search term."
                    : "Open a savings account for a member and enter their existing balance from the past year."}
                </p>
                {!query.trim() && (
                  <button
                    type="button"
                    onClick={() => setOpenAccModal(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sage px-3.5 py-2 text-xs font-medium text-white hover:bg-sage-hover"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Open First Savings Account</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                        <th className="px-5 py-3">Account</th>
                        <th className="px-5 py-3">Member</th>
                        <th className="px-5 py-3 text-right">
                          Opening (Prior)
                        </th>
                        <th className="px-5 py-3 text-right">
                          Current Balance
                        </th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pagedAccounts.map((acc) => (
                        <tr
                          key={acc._id}
                          className="transition-colors hover:bg-surface-subtle/40"
                        >
                          <td className="px-5 py-3.5">
                            <p className="font-mono text-xs font-medium text-sage">
                              {acc.accountNo}
                            </p>
                            <p className="text-[11px] text-muted tabular-nums">
                              {acc.interestRate}% p.a.
                            </p>
                          </td>
                          <td className="px-5 py-3.5">
                            {acc.memberId ? (
                              <Link
                                href={`/members/${acc.memberId._id}`}
                                className="font-medium text-foreground hover:text-sage"
                              >
                                {acc.memberId.name}
                              </Link>
                            ) : (
                              <span className="text-muted">Unknown</span>
                            )}
                            {acc.memberId && (
                              <p className="font-mono text-[11px] text-muted">
                                {acc.memberId.memberNo}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            <p className="text-sm text-muted">
                              {formatINR(acc.openingBalance)}
                            </p>
                            {acc.openingBalanceDate && (
                              <p className="text-[11px] text-muted/80">
                                as of {formatDate(acc.openingBalanceDate)}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right font-semibold text-foreground tabular-nums">
                            {formatINR(acc.balance)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setTxModal({
                                    accountId: acc._id,
                                    type: "DEPOSIT",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-sage-border bg-sage-soft px-2.5 py-1 text-xs font-medium text-sage transition-colors hover:bg-sage hover:text-white"
                              >
                                <ArrowDownLeft className="h-3.5 w-3.5" />
                                <span>Deposit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setTxModal({
                                    accountId: acc._id,
                                    type: "WITHDRAWAL",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-subtle hover:text-foreground"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                                <span>Withdraw</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditAccModal(acc)}
                                title="Edit opening balance & account settings"
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-subtle hover:text-foreground"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">
                                  Opening
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {totalAccountPages > 1 && (
                  <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted">
                    <span className="tabular-nums">
                      Page {safeAccountPage} of {totalAccountPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeAccountPage <= 1}
                        onClick={() =>
                          setAccountPage((p) => Math.max(1, p - 1))
                        }
                        className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:bg-surface-subtle disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={safeAccountPage >= totalAccountPages}
                        onClick={() =>
                          setAccountPage((p) =>
                            Math.min(totalAccountPages, p + 1)
                          )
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
        </>
      ) : activeTab === "monthly" ? (
        <SavingsMonthlyTracker
          month={selectedMonth}
          onMonthChange={setSelectedMonth}
          refreshTick={refreshTick}
          onRecordDeposit={(accountId, forMonth) =>
            setTxModal({ accountId, type: "DEPOSIT", forMonth })
          }
        />
      ) : (
        <>
          {/* Entries Search & Filter Bar */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={entryQuery}
                onChange={(e) => {
                  setEntryQuery(e.target.value);
                  setEntryPage(1);
                }}
                placeholder="Search member, month, or note…"
                className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-lg border border-border bg-surface p-1">
              {(
                [
                  { value: "ALL", label: "All" },
                  { value: "DEPOSIT", label: "Deposits" },
                  { value: "WITHDRAWAL", label: "Withdrawals" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setEntryFilter(opt.value);
                    setEntryPage(1);
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    entryFilter === opt.value
                      ? "bg-sage-soft text-sage"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Recent Savings Entries Table */}
          <section className="overflow-hidden rounded-xl border border-border bg-surface">
            {filteredTransactions.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-muted">
                No matching savings entries found.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                        <th className="px-5 py-3">Date</th>
                        <th className="px-5 py-3">Member</th>
                        <th className="px-5 py-3">Month / Note</th>
                        <th className="px-5 py-3">Mode</th>
                        <th className="px-5 py-3 text-right">Amount</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pagedTransactions.map((tx) => (
                        <tr
                          key={tx._id}
                          className="transition-colors hover:bg-surface-subtle/40"
                        >
                          <td className="whitespace-nowrap px-5 py-3 text-xs text-muted tabular-nums">
                            {formatDate(tx.date)}
                          </td>
                          <td className="px-5 py-3">
                            <p className="text-sm font-medium text-foreground">
                              {tx.memberId?.name ?? "Unknown"}
                            </p>
                            <p className="font-mono text-[11px] text-muted">
                              {tx.accountId?.accountNo ?? tx.memberId?.memberNo}
                            </p>
                          </td>
                          <td className="px-5 py-3 text-xs text-muted">
                            <p className="text-foreground">{tx.note || "—"}</p>
                            {tx.forMonth && (
                              <p className="font-mono text-[11px] text-muted">
                                For {tx.forMonth}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-xs text-muted">
                            {tx.paymentMode === "BANK_UPI"
                              ? "Bank / UPI"
                              : "Cash"}
                          </td>
                          <td
                            className={`whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums ${
                              tx.direction === "IN"
                                ? "text-sage"
                                : "text-rose-600"
                            }`}
                          >
                            <p>
                              {tx.direction === "IN" ? "+" : "−"}
                              {formatINR(tx.amount)}
                            </p>
                            {tx.fineAmount > 0 && (
                              <p className="text-[11px] font-normal text-amber-700">
                                + {formatINR(tx.fineAmount)} fine
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditTxModal(tx)}
                                title="Edit entry"
                                className="rounded-md p-1.5 text-muted hover:bg-surface-subtle hover:text-foreground"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTx(tx)}
                                title="Delete entry"
                                className="rounded-md p-1.5 text-muted hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {totalEntryPages > 1 && (
                  <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted">
                    <span className="tabular-nums">
                      Page {safeEntryPage} of {totalEntryPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeEntryPage <= 1}
                        onClick={() => setEntryPage((p) => Math.max(1, p - 1))}
                        className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:bg-surface-subtle disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={safeEntryPage >= totalEntryPages}
                        onClick={() =>
                          setEntryPage((p) => Math.min(totalEntryPages, p + 1))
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
        </>
      )}

      {/* Open Savings Account Modal */}
      {openAccModal && (
        <OpenSavingsModal
          members={membersWithoutAccount}
          defaultRate={defaults.defaultSavingsRate}
          onClose={() => setOpenAccModal(false)}
          onSaved={() => {
            setOpenAccModal(false);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {/* Edit Opening Balance Modal */}
      {editAccModal && (
        <EditOpeningModal
          account={editAccModal}
          onClose={() => setEditAccModal(null)}
          onSaved={() => {
            setEditAccModal(null);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {/* Deposit / Withdrawal Modal */}
      {txModal && (
        <SavingsEntryModal
          accounts={accounts}
          initialAccountId={txModal.accountId}
          initialType={txModal.type}
          initialForMonth={txModal.forMonth}
          defaultAmount={defaults.defaultMonthlySavings}
          lateFeeConfig={lateFeeConfig}
          onClose={() => setTxModal(null)}
          onSaved={() => {
            setTxModal(null);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {/* Edit Transaction Modal */}
      {editTxModal && (
        <EditTransactionModal
          tx={editTxModal}
          onClose={() => setEditTxModal(null)}
          onSaved={() => {
            setEditTxModal(null);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
}

/* ---------- Modals ---------- */

function OpenSavingsModal({
  members,
  defaultRate,
  onClose,
  onSaved,
}: {
  members: PopulatedMember[];
  defaultRate: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [memberId, setMemberId] = useState(members[0]?._id ?? "");
  const [openingBalance, setOpeningBalance] = useState(0);
  const [openingBalanceDate, setOpeningBalanceDate] = useState(
    toDateInputValue(new Date())
  );
  const [interestRate, setInterestRate] = useState(defaultRate);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/savings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId,
          openingBalance,
          openingBalanceDate,
          interestRate,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to open account.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open account.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Open Savings Account
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Include money already deposited by this member till now.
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

          {members.length === 0 ? (
            <p className="text-xs text-muted">
              All existing members already have a Savings account. Add a new
              member first in the Members tab.
            </p>
          ) : (
            <>
              <div>
                <label htmlFor="open-mem" className={LABEL_CLASS}>
                  Member *
                </label>
                <select
                  id="open-mem"
                  required
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {members.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.memberNo} — {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="open-bal" className={LABEL_CLASS}>
                  Already Deposited Till Now / Opening Balance (₹)
                </label>
                <input
                  id="open-bal"
                  type="number"
                  min={0}
                  step="any"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(Number(e.target.value))}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
                <p className="mt-1 text-[11px] text-muted">
                  You can edit this amount anytime later if needed.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="open-date" className={LABEL_CLASS}>
                    As-Of Date
                  </label>
                  <input
                    id="open-date"
                    type="date"
                    value={openingBalanceDate}
                    onChange={(e) => setOpeningBalanceDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="open-rate" className={LABEL_CLASS}>
                    Interest Rate (% p.a.)
                  </label>
                  <input
                    id="open-rate"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={interestRate}
                    onChange={(e) => setInterestRate(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="open-notes" className={LABEL_CLASS}>
                  Notes (optional)
                </label>
                <input
                  id="open-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Carried forward from year 1 register"
                  className={INPUT_CLASS}
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-subtle"
            >
              Cancel
            </button>
            {members.length > 0 && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
              >
                {saving ? "Opening…" : "Open Account"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

function EditOpeningModal({
  account,
  onClose,
  onSaved,
}: {
  account: SavingsAccountRecord;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [openingBalance, setOpeningBalance] = useState(account.openingBalance);
  const [openingBalanceDate, setOpeningBalanceDate] = useState(
    toDateInputValue(account.openingBalanceDate) || toDateInputValue(new Date())
  );
  const [interestRate, setInterestRate] = useState(account.interestRate);
  const [notes, setNotes] = useState(account.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const inAppNet = account.balance - account.openingBalance;
  const previewBalance =
    (Number.isFinite(openingBalance) ? openingBalance : 0) + inAppNet;

  async function handleDeleteAccount() {
    const ok = window.confirm(
      `Delete savings account ${account.accountNo} (${account.memberId?.name ?? "member"}) and all its savings transactions? This cannot be undone.`
    );
    if (!ok) return;

    setDeleting(true);
    setError("");
    try {
      const res = await fetch(`/api/savings/${account._id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to delete account.");
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete account."
      );
      setDeleting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/savings/${account._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingBalance,
          openingBalanceDate,
          interestRate,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update account.");
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update account."
      );
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Edit Opening Balance · {account.accountNo}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {account.memberId?.name} ({account.memberId?.memberNo})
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

          <div>
            <label htmlFor="edit-open-bal" className={LABEL_CLASS}>
              Already Deposited Till Now / Opening Balance (₹)
            </label>
            <input
              id="edit-open-bal"
              type="number"
              min={0}
              step="any"
              required
              autoFocus
              value={openingBalance}
              onChange={(e) => setOpeningBalance(Number(e.target.value))}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div className="rounded-lg border border-sage-border bg-sage-soft px-3.5 py-2.5 text-xs text-sage tabular-nums">
            Updated balance:{" "}
            <strong className="font-semibold">
              {formatINR(previewBalance)}
            </strong>{" "}
            <span className="text-sage/80">
              (Opening {formatINR(openingBalance)} + Recorded net{" "}
              {formatINR(inAppNet)})
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-open-date" className={LABEL_CLASS}>
                As-Of Date
              </label>
              <input
                id="edit-open-date"
                type="date"
                value={openingBalanceDate}
                onChange={(e) => setOpeningBalanceDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="edit-open-rate" className={LABEL_CLASS}>
                Interest Rate (% p.a.)
              </label>
              <input
                id="edit-open-rate"
                type="number"
                min={0}
                max={100}
                step="any"
                value={interestRate}
                onChange={(e) => setInterestRate(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-open-notes" className={LABEL_CLASS}>
              Notes
            </label>
            <input
              id="edit-open-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3">
            <button
              type="button"
              onClick={handleDeleteAccount}
              disabled={deleting || saving}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{deleting ? "Deleting…" : "Delete Account"}</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || deleting}
                className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Opening Balance"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function SavingsEntryModal({
  accounts,
  initialAccountId,
  initialType,
  initialForMonth,
  defaultAmount,
  lateFeeConfig,
  onClose,
  onSaved,
}: {
  accounts: SavingsAccountRecord[];
  initialAccountId: string;
  initialType: "DEPOSIT" | "WITHDRAWAL";
  initialForMonth?: string;
  defaultAmount: number;
  lateFeeConfig: LateFeeConfig;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [accountId, setAccountId] = useState(
    initialAccountId || accounts[0]?._id || ""
  );
  const [type, setType] = useState<"DEPOSIT" | "WITHDRAWAL">(initialType);
  const [amount, setAmount] = useState(
    initialType === "DEPOSIT" ? defaultAmount : 0
  );
  const [forMonth, setForMonth] = useState(
    initialForMonth || currentMonthValue()
  );
  const [date, setDate] = useState(toDateInputValue(new Date()));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [fineOverride, setFineOverride] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedAccount = accounts.find((a) => a._id === accountId);
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  const lateInfo =
    type === "DEPOSIT" && forMonth
      ? calculateLateFee({
          forMonth,
          paymentDate: date || new Date(),
          dueAmount: safeAmount,
          config: lateFeeConfig,
        })
      : {
          isLate: false,
          beforeStart: false,
          daysLate: 0,
          suggestedFine: 0,
          dueDate: "",
          cutoffDate: "",
        };

  const effectiveFine =
    type === "DEPOSIT"
      ? fineOverride !== null
        ? fineOverride
        : lateInfo.suggestedFine
      : 0;

  const projectedBalance = selectedAccount
    ? type === "DEPOSIT"
      ? selectedAccount.balance + safeAmount
      : selectedAccount.balance - safeAmount
    : 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/savings/${accountId}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          amount: safeAmount,
          fineAmount: Math.max(0, effectiveFine),
          forMonth: type === "DEPOSIT" ? forMonth : undefined,
          date,
          paymentMode,
          note,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to record entry.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record entry.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">
            Record Savings Entry
          </h2>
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
              onClick={() => setType("DEPOSIT")}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                type === "DEPOSIT"
                  ? "bg-sage-soft text-sage"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Deposit
            </button>
            <button
              type="button"
              onClick={() => setType("WITHDRAWAL")}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                type === "WITHDRAWAL"
                  ? "bg-rose-50 text-rose-700"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Withdrawal
            </button>
          </div>

          <div>
            <label htmlFor="tx-acc" className={LABEL_CLASS}>
              Savings Account *
            </label>
            <select
              id="tx-acc"
              required
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className={INPUT_CLASS}
            >
              {accounts.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.accountNo} — {a.memberId?.name} ({formatINR(a.balance)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-amt" className={LABEL_CLASS}>
                Amount (₹) *
              </label>
              <input
                id="tx-amt"
                type="number"
                min={1}
                step="any"
                required
                autoFocus
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="tx-mode" className={LABEL_CLASS}>
                Payment Mode
              </label>
              <select
                id="tx-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className={INPUT_CLASS}
              >
                <option value="CASH">Cash</option>
                <option value="BANK_UPI">Bank / UPI</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-date" className={LABEL_CLASS}>
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setFineOverride(null);
                }}
                className={INPUT_CLASS}
              />
            </div>
            {type === "DEPOSIT" && (
              <div>
                <label htmlFor="tx-month" className={LABEL_CLASS}>
                  For Month
                </label>
                <input
                  id="tx-month"
                  type="month"
                  value={forMonth}
                  onChange={(e) => {
                    setForMonth(e.target.value);
                    setFineOverride(null);
                  }}
                  className={INPUT_CLASS}
                />
              </div>
            )}
          </div>

          {type === "DEPOSIT" && (
            <div className="rounded-lg border border-border bg-surface-subtle/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="tx-fine" className={LABEL_CLASS}>
                  Late Fine (₹)
                </label>
                <div className="flex items-center gap-2 text-[11px]">
                  {lateInfo.beforeStart ? (
                    <span className="text-muted">Prior period (₹0 fine)</span>
                  ) : lateInfo.isLate ? (
                    <span className="font-medium text-amber-700">
                      Late by {lateInfo.daysLate}d (after{" "}
                      {formatDate(lateInfo.cutoffDate)})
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
                id="tx-fine"
                type="number"
                min={0}
                step="any"
                value={effectiveFine}
                onChange={(e) => setFineOverride(Math.max(0, Number(e.target.value)))}
                className={`${INPUT_CLASS} bg-surface tabular-nums`}
              />
            </div>
          )}

          <div>
            <label htmlFor="tx-note" className={LABEL_CLASS}>
              Note (optional)
            </label>
            <input
              id="tx-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                type === "DEPOSIT" ? "Monthly thrift deposit" : "Cash withdrawal"
              }
              className={INPUT_CLASS}
            />
          </div>

          {selectedAccount && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-xs tabular-nums ${
                projectedBalance < 0
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-sage-border bg-sage-soft text-sage"
              }`}
            >
              Balance after entry:{" "}
              <strong className="font-semibold">
                {formatINR(projectedBalance)}
              </strong>
            </div>
          )}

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
              disabled={saving || safeAmount <= 0 || projectedBalance < 0}
              className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
            >
              {saving
                ? "Saving…"
                : type === "DEPOSIT"
                ? "Save Deposit"
                : "Save Withdrawal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditTransactionModal({
  tx,
  onClose,
  onSaved,
}: {
  tx: SavingsTransactionRecord;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(tx.amount);
  const [fineAmount, setFineAmount] = useState(tx.fineAmount || 0);
  const [date, setDate] = useState(toDateInputValue(tx.date));
  const [forMonth, setForMonth] = useState(tx.forMonth ?? "");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(tx.paymentMode);
  const [note, setNote] = useState(tx.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/transactions/${tx._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          fineAmount,
          date,
          forMonth,
          paymentMode,
          note,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update entry.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update entry.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Edit Savings Entry
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {tx.memberId?.name} · Account balance recalculates automatically.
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
              <label htmlFor="etx-amt" className={LABEL_CLASS}>
                Amount (₹) *
              </label>
              <input
                id="etx-amt"
                type="number"
                min={1}
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="etx-fine" className={LABEL_CLASS}>
                Late Fine (₹)
              </label>
              <input
                id="etx-fine"
                type="number"
                min={0}
                step="any"
                value={fineAmount}
                onChange={(e) => setFineAmount(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="etx-mode" className={LABEL_CLASS}>
                Mode
              </label>
              <select
                id="etx-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className={INPUT_CLASS}
              >
                <option value="CASH">Cash</option>
                <option value="BANK_UPI">Bank / UPI</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="etx-date" className={LABEL_CLASS}>
                Date
              </label>
              <input
                id="etx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="etx-month" className={LABEL_CLASS}>
                For Month
              </label>
              <input
                id="etx-month"
                type="month"
                value={forMonth}
                onChange={(e) => setForMonth(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="etx-note" className={LABEL_CLASS}>
              Note
            </label>
            <input
              id="etx-note"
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
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
