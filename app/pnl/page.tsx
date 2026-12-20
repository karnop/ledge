"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import { formatDate, formatINR, toDateInputValue } from "@/lib/format";
import type { LedgerEntryType } from "@/models/Expense";
import type { PaymentMode } from "@/models/Transaction";

interface LedgerEntryRecord {
  _id: string;
  entryType: LedgerEntryType;
  title: string;
  category: string;
  amount: number;
  date: string;
  paymentMode: PaymentMode;
  note: string;
}

interface PnlData {
  period: string;
  periodLabel: string;
  income: {
    loanInterestEarned: number;
    lateFinesCollected: number;
    loanProcessingFees: number;
    joiningFees: number;
    miscIncome: number;
    totalIncome: number;
  };
  expenses: {
    depositInterestPaid: number;
    operationalExpenses: number;
    expensesByCategory: { category: string; amount: number }[];
    totalExpenses: number;
  };
  netProfitLoss: number;
  entries: LedgerEntryRecord[];
}

const EXPENSE_CATEGORIES = [
  "Rent",
  "Utilities",
  "Stationery & Printing",
  "Bank Charges",
  "Deposit Interest Paid",
  "Salary / Honorarium",
  "Meeting / AGM",
  "Other Expense",
];

const INCOME_CATEGORIES = [
  "Bank Interest Earned",
  "Form / Passbook Fees",
  "Donation / Grant",
  "Other Income",
];

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none";
const LABEL_CLASS = "block text-xs font-medium text-muted";

function currentMonthValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function ProfitLossPage() {
  const [period, setPeriod] = useState<"FY" | "MONTH" | "ALL">("FY");
  const [month, setMonth] = useState(currentMonthValue());
  const [data, setData] = useState<PnlData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [activeTab, setActiveTab] = useState<"statement" | "entries">(
    "statement"
  );
  const [entryFilter, setEntryFilter] = useState<
    "ALL" | "EXPENSE" | "MISC_INCOME"
  >("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntryRecord | null>(
    null
  );

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ period });
    if (period === "MONTH") params.set("month", month);

    fetch(`/api/pnl?${params.toString()}`)
      .then(async (res) => {
        const json = (await res.json()) as PnlData & { error?: string };
        if (!res.ok)
          throw new Error(json.error || "Failed to load Profit & Loss.");
        if (!active) return;
        setData(json);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load Profit & Loss."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period, month, refreshTick]);

  async function handleDelete(entry: LedgerEntryRecord) {
    const ok = window.confirm(
      `Delete "${entry.title}" (${formatINR(entry.amount)})?`
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/expenses/${entry._id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete entry.");
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete entry.");
    }
  }

  const filteredEntries = (data?.entries ?? []).filter((e) => {
    if (entryFilter === "ALL") return true;
    return e.entryType === entryFilter;
  });

  const isProfit = (data?.netProfitLoss ?? 0) >= 0;

  return (
    <div>
      <PageHeader
        title="Profit & Loss"
        description={
          data
            ? `Society income vs expenses · ${data.periodLabel}`
            : "Society-wide income, operational expenses, and net profit or loss."
        }
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Log Expense / Income</span>
          </button>
        }
      />

      {/* Period Filter Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          {(
            [
              { value: "FY", label: "Financial Year" },
              { value: "MONTH", label: "By Month" },
              { value: "ALL", label: "All Time" },
            ] as const
          ).map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setPeriod(p.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                period === p.value
                  ? "bg-sage-soft text-sage"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === "MONTH" && (
          <input
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) setMonth(e.target.value);
            }}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-foreground focus:border-sage focus:outline-none tabular-nums"
          />
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* 3-Card KPI Strip */}
      <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Total Income
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-sage tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(data?.income.totalIncome ?? 0)
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Interest, fines, fees &amp; misc
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Total Expenses
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(data?.expenses.totalExpenses ?? 0)
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Deposit interest &amp; operating costs
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            {isProfit ? "Net Profit" : "Net Loss"}
          </p>
          <div
            className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
              isProfit ? "text-sage" : "text-rose-600"
            }`}
          >
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              `${isProfit ? "+" : "−"}${formatINR(
                Math.abs(data?.netProfitLoss ?? 0)
              )}`
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {data?.periodLabel ?? ""}
          </p>
        </div>
      </section>

      {/* Tabs */}
      <div className="mb-5 flex items-center gap-6 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("statement")}
          className={`relative pb-3 text-sm font-medium transition-colors ${
            activeTab === "statement"
              ? "text-sage"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span>P&amp;L Statement</span>
          {activeTab === "statement" && (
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
          <span>Expenses &amp; Misc Entries</span>
          <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
            {data?.entries.length ?? 0}
          </span>
          {activeTab === "entries" && (
            <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
          )}
        </button>
      </div>

      {/* Tab 1: Clean 2-Column P&L Statement */}
      {activeTab === "statement" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Income Breakdown */}
          <section className="rounded-xl border border-border bg-surface p-6">
            <h2 className="text-sm font-semibold text-foreground">Income</h2>
            <dl className="mt-4 divide-y divide-border text-sm tabular-nums">
              <div className="flex justify-between py-3">
                <dt className="text-muted">Loan Interest Earned</dt>
                <dd className="font-medium text-foreground">
                  {formatINR(data?.income.loanInterestEarned ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-muted">Late Fines Collected</dt>
                <dd className="font-medium text-foreground">
                  {formatINR(data?.income.lateFinesCollected ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-muted">Loan Processing Fees</dt>
                <dd className="font-medium text-foreground">
                  {formatINR(data?.income.loanProcessingFees ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-muted">Membership Joining Fees</dt>
                <dd className="font-medium text-foreground">
                  {formatINR(data?.income.joiningFees ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-muted">Miscellaneous Income</dt>
                <dd className="font-medium text-foreground">
                  {formatINR(data?.income.miscIncome ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between pt-3.5 text-sm font-semibold">
                <dt className="text-foreground">Total Income</dt>
                <dd className="text-sage">
                  {formatINR(data?.income.totalIncome ?? 0)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Expense Breakdown */}
          <section className="rounded-xl border border-border bg-surface p-6">
            <h2 className="text-sm font-semibold text-foreground">Expenses</h2>
            <dl className="mt-4 divide-y divide-border text-sm tabular-nums">
              <div className="flex justify-between py-3">
                <dt className="text-muted">Deposit Interest Paid (RD / FD)</dt>
                <dd className="font-medium text-foreground">
                  {formatINR(data?.expenses.depositInterestPaid ?? 0)}
                </dd>
              </div>
              {(data?.expenses.expensesByCategory ?? []).map((cat) => (
                <div key={cat.category} className="flex justify-between py-3">
                  <dt className="text-muted">{cat.category}</dt>
                  <dd className="font-medium text-foreground">
                    {formatINR(cat.amount)}
                  </dd>
                </div>
              ))}
              {(data?.expenses.expensesByCategory.length ?? 0) === 0 && (
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Operational Expenses</dt>
                  <dd className="font-medium text-foreground">₹0</dd>
                </div>
              )}
              <div className="flex justify-between pt-3.5 text-sm font-semibold">
                <dt className="text-foreground">Total Expenses</dt>
                <dd className="text-foreground">
                  {formatINR(data?.expenses.totalExpenses ?? 0)}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {/* Tab 2: Expenses & Misc Entries */}
      {activeTab === "entries" && (
        <div>
          <div className="mb-4 flex items-center justify-end">
            <div className="inline-flex rounded-lg border border-border bg-surface p-1">
              {(
                [
                  { value: "ALL", label: "All" },
                  { value: "EXPENSE", label: "Expenses" },
                  { value: "MISC_INCOME", label: "Misc Income" },
                ] as const
              ).map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setEntryFilter(f.value)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    entryFilter === f.value
                      ? "bg-sage-soft text-sage"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <section className="overflow-hidden rounded-xl border border-border bg-surface">
            {filteredEntries.length === 0 ? (
              <div className="px-6 py-14 text-center text-xs text-muted">
                No expenses or miscellaneous income entries logged for this
                period.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Title</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3">Mode</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredEntries.map((entry) => (
                      <tr
                        key={entry._id}
                        className="transition-colors hover:bg-surface-subtle/40"
                      >
                        <td className="whitespace-nowrap px-5 py-3 text-xs text-muted tabular-nums">
                          {formatDate(entry.date)}
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-medium text-foreground">
                            {entry.title}
                          </p>
                          {entry.note && (
                            <p className="text-xs text-muted">{entry.note}</p>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <span className="inline-flex rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-foreground">
                            {entry.category}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-xs text-muted">
                          {entry.paymentMode === "BANK_UPI"
                            ? "Bank / UPI"
                            : "Cash"}
                        </td>
                        <td
                          className={`whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums ${
                            entry.entryType === "MISC_INCOME"
                              ? "text-sage"
                              : "text-rose-600"
                          }`}
                        >
                          {entry.entryType === "MISC_INCOME" ? "+" : "−"}
                          {formatINR(entry.amount)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEntry(entry);
                                setModalOpen(true);
                              }}
                              className="rounded-md p-1.5 text-muted hover:bg-surface-subtle hover:text-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(entry)}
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
            )}
          </section>
        </div>
      )}

      {modalOpen && (
        <LedgerEntryModal
          entry={editingEntry}
          onClose={() => {
            setModalOpen(false);
            setEditingEntry(null);
          }}
          onSaved={() => {
            setModalOpen(false);
            setEditingEntry(null);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
}

function LedgerEntryModal({
  entry,
  onClose,
  onSaved,
}: {
  entry: LedgerEntryRecord | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(entry);
  const [entryType, setEntryType] = useState<LedgerEntryType>(
    entry?.entryType ?? "EXPENSE"
  );
  const [title, setTitle] = useState(entry?.title ?? "");
  const [category, setCategory] = useState(
    entry?.category ?? EXPENSE_CATEGORIES[0]
  );
  const [amount, setAmount] = useState(entry?.amount ?? 0);
  const [date, setDate] = useState(
    toDateInputValue(entry?.date) || toDateInputValue(new Date())
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(
    entry?.paymentMode ?? "CASH"
  );
  const [note, setNote] = useState(entry?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const categories =
    entryType === "MISC_INCOME" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const url = isEdit ? `/api/expenses/${entry!._id}` : "/api/expenses";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryType,
          title,
          category,
          amount,
          date,
          paymentMode,
          note,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to save entry.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save entry.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">
            {isEdit ? "Edit Entry" : "Log Expense or Misc Income"}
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
              onClick={() => {
                setEntryType("EXPENSE");
                setCategory(EXPENSE_CATEGORIES[0]);
              }}
              className={`rounded-md py-1.5 text-xs font-medium ${
                entryType === "EXPENSE"
                  ? "bg-rose-50 text-rose-700"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryType("MISC_INCOME");
                setCategory(INCOME_CATEGORIES[0]);
              }}
              className={`rounded-md py-1.5 text-xs font-medium ${
                entryType === "MISC_INCOME"
                  ? "bg-sage-soft text-sage"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Misc Income
            </button>
          </div>

          <div>
            <label htmlFor="ex-title" className={LABEL_CLASS}>
              Title *
            </label>
            <input
              id="ex-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                entryType === "EXPENSE"
                  ? "e.g. Office Rent, Register Books"
                  : "e.g. Savings Bank Interest"
              }
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-cat" className={LABEL_CLASS}>
                Category
              </label>
              <select
                id="ex-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={INPUT_CLASS}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ex-amt" className={LABEL_CLASS}>
                Amount (₹) *
              </label>
              <input
                id="ex-amt"
                type="number"
                min={1}
                step="any"
                required
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-date" className={LABEL_CLASS}>
                Date
              </label>
              <input
                id="ex-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="ex-mode" className={LABEL_CLASS}>
                Mode
              </label>
              <select
                id="ex-mode"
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
            <label htmlFor="ex-note" className={LABEL_CLASS}>
              Note (optional)
            </label>
            <input
              id="ex-note"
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
              {saving ? "Saving…" : isEdit ? "Save Changes" : "Save Entry"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
