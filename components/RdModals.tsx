"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Trash2, X } from "lucide-react";
import { calculateFdMaturity, calculateRdMaturity } from "@/lib/depositMath";
import { formatDate, formatINR, toDateInputValue } from "@/lib/format";
import { calculateLateFee, type LateFeeConfig } from "@/lib/lateFee";
import type { DepositAccountStatus } from "@/models/DepositAccount";
import type { IRdScheme, RdInterestMethod } from "@/models/Settings";
import type { PaymentMode } from "@/models/Transaction";

export interface RdMemberOption {
  _id: string;
  memberNo: string;
  name: string;
  phone?: string;
}

export interface RdAccountRecord {
  _id: string;
  accountNo: string;
  memberId: RdMemberOption | null;
  type: "RD" | "FD";
  openingBalance: number;
  balance: number;
  interestRate: number;
  installmentAmount: number;
  tenureMonths: number;
  priorInstallmentsPaid: number;
  startDate: string;
  maturityDate?: string | null;
  status: DepositAccountStatus;
  notes: string;
  recordedInstallments?: number;
  totalInstallmentsPaid?: number;
  totalFinesPaid?: number;
  projectedMaturity?: number;
  projectedInterest?: number;
}

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none";
const LABEL_CLASS = "block text-xs font-medium text-muted";

function currentMonthValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/* ---------- 1. New RD Modal ---------- */

export function NewRdModal({
  members,
  schemes,
  rdInterestMethod,
  defaultRate,
  defaultTenure,
  onClose,
  onSaved,
}: {
  members: RdMemberOption[];
  schemes: IRdScheme[];
  rdInterestMethod: RdInterestMethod;
  defaultRate: number;
  defaultTenure: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [memberId, setMemberId] = useState(members[0]?._id ?? "");
  const [installmentAmount, setInstallmentAmount] = useState(1000);
  const [tenureMonths, setTenureMonths] = useState(
    schemes[0]?.tenureMonths ?? defaultTenure
  );
  const [interestRate, setInterestRate] = useState(
    schemes[0]?.interestRate ?? defaultRate
  );
  const [startDate, setStartDate] = useState(toDateInputValue(new Date()));
  const [startDateManual, setStartDateManual] = useState(false);
  const [priorInstallmentsPaid, setPriorInstallmentsPaid] = useState(0);
  const [openingBalanceOverride, setOpeningBalanceOverride] = useState<
    number | null
  >(null);

  function shiftDateBackMonths(monthsBack: number): string {
    const now = new Date();
    const d = new Date(
      Date.UTC(now.getFullYear(), now.getMonth() - monthsBack, now.getDate())
    );
    return d.toISOString().slice(0, 10);
  }
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const effectiveOpening =
    openingBalanceOverride !== null
      ? openingBalanceOverride
      : priorInstallmentsPaid * installmentAmount;

  const maturity = calculateRdMaturity(
    installmentAmount,
    interestRate,
    tenureMonths,
    rdInterestMethod
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/rd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "RD",
          memberId,
          installmentAmount,
          tenureMonths,
          interestRate,
          startDate,
          priorInstallmentsPaid,
          openingBalance: effectiveOpening,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to create RD.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create RD.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              New Recurring Deposit (RD)
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Supports ongoing RDs with prior installments already paid.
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

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-5"
        >
          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          <div>
            <label htmlFor="rd-mem" className={LABEL_CLASS}>
              Member *
            </label>
            <select
              id="rd-mem"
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

          {schemes.length > 0 && (
            <div>
              <span className={LABEL_CLASS}>RD Scheme Preset</span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {schemes.map((s, idx) => {
                  const selected =
                    tenureMonths === s.tenureMonths &&
                    interestRate === s.interestRate;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setTenureMonths(s.tenureMonths);
                        setInterestRate(s.interestRate);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
                        selected
                          ? "border-sage-border bg-sage-soft text-sage"
                          : "border-border bg-surface text-muted hover:bg-surface-subtle hover:text-foreground"
                      }`}
                    >
                      {s.tenureMonths} Months @ {s.interestRate}%
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="rd-inst" className={LABEL_CLASS}>
                Monthly (₹) *
              </label>
              <input
                id="rd-inst"
                type="number"
                min={1}
                step="any"
                required
                value={installmentAmount}
                onChange={(e) => setInstallmentAmount(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="rd-tenure" className={LABEL_CLASS}>
                Tenure (Mo) *
              </label>
              <input
                id="rd-tenure"
                type="number"
                min={1}
                max={240}
                step={1}
                required
                value={tenureMonths}
                onChange={(e) => setTenureMonths(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="rd-rate" className={LABEL_CLASS}>
                Rate (% p.a.)
              </label>
              <input
                id="rd-rate"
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
            <label htmlFor="rd-start" className={LABEL_CLASS}>
              RD Start Date
            </label>
            <input
              id="rd-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setStartDateManual(true);
              }}
              className={INPUT_CLASS}
            />
            {priorInstallmentsPaid > 0 && !startDateManual && (
              <p className="mt-1 text-[11px] text-muted">
                Auto-shifted back {priorInstallmentsPaid} month
                {priorInstallmentsPaid > 1 ? "s" : ""} so upcoming months start
                from this month.
              </p>
            )}
          </div>

          <div className="rounded-lg border border-border bg-surface-subtle/60 p-3.5">
            <p className="text-xs font-medium text-foreground">
              Already Deposited Till Now (Optional — Ongoing RD)
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rd-prior-mo" className={LABEL_CLASS}>
                  Prior Months Paid
                </label>
                <input
                  id="rd-prior-mo"
                  type="number"
                  min={0}
                  max={tenureMonths}
                  step={1}
                  value={priorInstallmentsPaid}
                  onChange={(e) => {
                    const count = Math.max(0, Number(e.target.value));
                    setPriorInstallmentsPaid(count);
                    setOpeningBalanceOverride(null);
                    if (!startDateManual) {
                      setStartDate(shiftDateBackMonths(count));
                    }
                  }}
                  className={`${INPUT_CLASS} bg-surface tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="rd-prior-amt" className={LABEL_CLASS}>
                  Prior Amount Deposited (₹)
                </label>
                <input
                  id="rd-prior-amt"
                  type="number"
                  min={0}
                  step="any"
                  value={effectiveOpening}
                  onChange={(e) =>
                    setOpeningBalanceOverride(Math.max(0, Number(e.target.value)))
                  }
                  className={`${INPUT_CLASS} bg-surface tabular-nums`}
                />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-sage-border bg-sage-soft px-3.5 py-2.5 text-xs text-sage tabular-nums">
            Projected Maturity:{" "}
            <strong className="font-semibold">
              {formatINR(maturity.maturityAmount)}
            </strong>{" "}
            <span className="text-sage/80">
              (Deposits {formatINR(maturity.totalDeposited)} + Interest{" "}
              {formatINR(maturity.interestEarned)})
            </span>
          </div>

          <div>
            <label htmlFor="rd-notes" className={LABEL_CLASS}>
              Notes (optional)
            </label>
            <input
              id="rd-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
              disabled={saving || !memberId}
              className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
            >
              {saving ? "Creating…" : "Create RD"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------- 2. Collect RD Installment Modal ---------- */

export function CollectRdInstallmentModal({
  account,
  initialMonth,
  lateFeeConfig,
  onClose,
  onSaved,
}: {
  account: RdAccountRecord;
  initialMonth?: string;
  lateFeeConfig: LateFeeConfig;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(account.installmentAmount);
  const [forMonth, setForMonth] = useState(initialMonth || currentMonthValue());
  const [date, setDate] = useState(toDateInputValue(new Date()));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [fineOverride, setFineOverride] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const lateInfo = calculateLateFee({
    forMonth,
    paymentDate: date || new Date(),
    dueAmount: amount,
    config: lateFeeConfig,
  });

  const effectiveFine =
    fineOverride !== null ? fineOverride : lateInfo.suggestedFine;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/rd/${account._id}/installments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          fineAmount: Math.max(0, effectiveFine),
          forMonth,
          date,
          paymentMode,
          note,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok)
        throw new Error(data.error || "Failed to record installment.");
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to record installment."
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
              Collect RD Installment · {account.accountNo}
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rdi-amt" className={LABEL_CLASS}>
                Installment (₹) *
              </label>
              <input
                id="rdi-amt"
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
              <label htmlFor="rdi-mode" className={LABEL_CLASS}>
                Mode
              </label>
              <select
                id="rdi-mode"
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
              <label htmlFor="rdi-month" className={LABEL_CLASS}>
                For Month
              </label>
              <input
                id="rdi-month"
                type="month"
                value={forMonth}
                onChange={(e) => {
                  setForMonth(e.target.value);
                  setFineOverride(null);
                }}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="rdi-date" className={LABEL_CLASS}>
                Payment Date
              </label>
              <input
                id="rdi-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setFineOverride(null);
                }}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-subtle/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="rdi-fine" className={LABEL_CLASS}>
                Late Fine (₹)
              </label>
              <div className="flex items-center gap-2 text-[11px]">
                {lateInfo.beforeStart ? (
                  <span className="text-muted">Prior period (₹0 fine)</span>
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
              id="rdi-fine"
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

          <div>
            <label htmlFor="rdi-note" className={LABEL_CLASS}>
              Note (optional)
            </label>
            <input
              id="rdi-note"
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
              {saving ? "Saving…" : "Save Installment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------- 3. RD Schedule, Edit Prior & Maturity Modal ---------- */

interface ScheduleItem {
  installmentNo: number;
  month: string;
  status: "PRIOR" | "PAID" | "PENDING" | "LATE";
  amountPaid: number;
  finePaid: number;
  paidDate: string | null;
  daysLate: number;
  suggestedFine: number;
}

const SCHEDULE_BADGE: Record<ScheduleItem["status"], string> = {
  PRIOR: "border-border bg-surface-subtle text-muted",
  PAID: "border-sage-border bg-sage-soft text-sage",
  PENDING: "border-border bg-surface text-muted",
  LATE: "border-amber-200 bg-amber-50 text-amber-800",
};

export function RdScheduleModal({
  account,
  onClose,
  onCollectMonth,
  onUpdated,
}: {
  account: RdAccountRecord;
  onClose: () => void;
  onCollectMonth: (month: string) => void;
  onUpdated: () => void;
}) {
  const [tab, setTab] = useState<"schedule" | "edit" | "close">("schedule");
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit state
  const [priorInstallmentsPaid, setPriorInstallmentsPaid] = useState(
    account.priorInstallmentsPaid || 0
  );
  const [openingBalance, setOpeningBalance] = useState(
    account.openingBalance || 0
  );
  const [editStartDate, setEditStartDate] = useState(
    toDateInputValue(account.startDate)
  );
  const [interestRate, setInterestRate] = useState(account.interestRate);
  const [notes, setNotes] = useState(account.notes ?? "");

  // Close/Mature state
  const [closeAction, setCloseAction] = useState<"MATURE" | "CLOSE">("CLOSE");
  const [prematureInfo, setPrematureInfo] = useState<{
    payoutAmount: number;
    interestAwarded: number;
    ruleLabel: string;
  } | null>(null);
  const [payoutAmount, setPayoutAmount] = useState(account.balance);
  const [closeDate, setCloseDate] = useState(toDateInputValue(new Date()));
  const [closeMode, setCloseMode] = useState<PaymentMode>("CASH");
  const [closeNote, setCloseNote] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/rd/${account._id}`)
      .then((r) => r.json())
      .then(
        (data: {
          schedule?: ScheduleItem[];
          prematurePayout?: {
            payoutAmount: number;
            interestAwarded: number;
            ruleLabel: string;
          };
          monthsPaid?: number;
        }) => {
          if (!active) return;
          setSchedule(data.schedule ?? []);
          if (data.prematurePayout) {
            setPrematureInfo(data.prematurePayout);
            setPayoutAmount(data.prematurePayout.payoutAmount);
            if ((data.monthsPaid ?? 0) >= account.tenureMonths) {
              setCloseAction("MATURE");
            }
          }
        }
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [account._id, account.tenureMonths]);

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/rd/${account._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          priorInstallmentsPaid,
          openingBalance,
          startDate: editStartDate,
          interestRate,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update RD.");
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update RD.");
      setSaving(false);
    }
  }

  async function handleCloseRd(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/rd/${account._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: closeAction,
          payoutAmount,
          date: closeDate,
          paymentMode: closeMode,
          note: closeNote,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to close RD.");
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to close RD.");
      setSaving(false);
    }
  }

  async function handleDeleteRd() {
    const ok = window.confirm(
      `Delete ${account.accountNo} (${account.memberId?.name}) and all its installments?`
    );
    if (!ok) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/rd/${account._id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete RD.");
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete RD.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {account.accountNo} · {account.memberId?.name}
            </h2>
            <p className="mt-0.5 text-xs text-muted tabular-nums">
              {formatINR(account.installmentAmount)}/mo · {account.tenureMonths}{" "}
              months · {account.interestRate}% p.a. · Deposited{" "}
              {formatINR(account.balance)}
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

        <div className="flex items-center gap-5 border-b border-border px-5">
          {(
            [
              { id: "schedule", label: "Installment Grid" },
              { id: "edit", label: "Edit Opening / Terms" },
              ...(account.status === "ACTIVE"
                ? [{ id: "close" as const, label: "Mature / Close" }]
                : []),
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setError("");
              }}
              className={`relative py-2.5 text-xs font-medium transition-colors ${
                tab === t.id
                  ? "text-sage"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {t.label}
              {tab === t.id && (
                <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
              )}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          {tab === "schedule" &&
            (loading ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="h-16 animate-pulse rounded-lg bg-surface-subtle"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {schedule.map((item) => (
                  <div
                    key={item.month}
                    className="flex flex-col justify-between rounded-lg border border-border bg-background p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-foreground">
                        #{item.installmentNo} · {item.month}
                      </span>
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                          SCHEDULE_BADGE[item.status]
                        }`}
                      >
                        {item.status === "LATE"
                          ? `LATE ${item.daysLate}d`
                          : item.status}
                      </span>
                    </div>

                    <div className="mt-2 flex items-end justify-between">
                      {item.status === "PAID" ? (
                        <div className="text-[11px] text-muted tabular-nums">
                          <p className="font-medium text-sage">
                            {formatINR(item.amountPaid)}
                          </p>
                          <p>{formatDate(item.paidDate)}</p>
                        </div>
                      ) : item.status === "PRIOR" ? (
                        <p className="text-[11px] text-muted">
                          Covered in opening
                        </p>
                      ) : (
                        <div className="text-[11px] text-muted tabular-nums">
                          {item.suggestedFine > 0
                            ? `Est. fine ${formatINR(item.suggestedFine)}`
                            : formatINR(account.installmentAmount)}
                        </div>
                      )}

                      {account.status === "ACTIVE" &&
                        (item.status === "PENDING" ||
                          item.status === "LATE") && (
                          <button
                            type="button"
                            onClick={() => onCollectMonth(item.month)}
                            className="rounded border border-sage-border bg-sage-soft px-2 py-0.5 text-[11px] font-medium text-sage hover:bg-sage hover:text-white"
                          >
                            Collect
                          </button>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === "edit" && (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="erd-prior-mo" className={LABEL_CLASS}>
                    Prior Months Paid
                  </label>
                  <input
                    id="erd-prior-mo"
                    type="number"
                    min={0}
                    max={account.tenureMonths}
                    step={1}
                    value={priorInstallmentsPaid}
                    onChange={(e) =>
                      setPriorInstallmentsPaid(Number(e.target.value))
                    }
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="erd-open" className={LABEL_CLASS}>
                    Already Deposited / Opening (₹)
                  </label>
                  <input
                    id="erd-open"
                    type="number"
                    min={0}
                    step="any"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="erd-start" className={LABEL_CLASS}>
                    RD Start Date
                  </label>
                  <input
                    id="erd-start"
                    type="date"
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="erd-rate" className={LABEL_CLASS}>
                    Interest Rate (% p.a.)
                  </label>
                  <input
                    id="erd-rate"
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
                <label htmlFor="erd-notes" className={LABEL_CLASS}>
                  Notes
                </label>
                <input
                  id="erd-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex items-center justify-between border-t border-border pt-4">
                <button
                  type="button"
                  onClick={handleDeleteRd}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete RD</span>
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
          )}

          {tab === "close" && (
            <form onSubmit={handleCloseRd} className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-background p-1">
                <button
                  type="button"
                  onClick={() => {
                    setCloseAction("MATURE");
                    setPayoutAmount(
                      account.projectedMaturity ?? account.balance
                    );
                  }}
                  className={`rounded-md py-1.5 text-xs font-medium ${
                    closeAction === "MATURE"
                      ? "bg-sage-soft text-sage"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  Full Maturity Payout
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCloseAction("CLOSE");
                    setPayoutAmount(
                      prematureInfo?.payoutAmount ?? account.balance
                    );
                  }}
                  className={`rounded-md py-1.5 text-xs font-medium ${
                    closeAction === "CLOSE"
                      ? "bg-sage-soft text-sage"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  Premature Closure
                </button>
              </div>

              {prematureInfo && closeAction === "CLOSE" && (
                <div className="rounded-lg border border-sage-border bg-sage-soft px-3.5 py-2.5 text-xs text-sage tabular-nums">
                  <p className="font-medium">{prematureInfo.ruleLabel}</p>
                  <p className="mt-0.5 text-sage/85">
                    Deposited {formatINR(account.balance)} + Interest{" "}
                    {formatINR(prematureInfo.interestAwarded)} ={" "}
                    <strong className="font-semibold">
                      {formatINR(prematureInfo.payoutAmount)}
                    </strong>
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="crd-pay" className={LABEL_CLASS}>
                    Payout Amount (₹)
                  </label>
                  <input
                    id="crd-pay"
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="crd-mode" className={LABEL_CLASS}>
                    Payment Mode
                  </label>
                  <select
                    id="crd-mode"
                    value={closeMode}
                    onChange={(e) =>
                      setCloseMode(e.target.value as PaymentMode)
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK_UPI">Bank / UPI</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="crd-date" className={LABEL_CLASS}>
                    Payout Date
                  </label>
                  <input
                    id="crd-date"
                    type="date"
                    value={closeDate}
                    onChange={(e) => setCloseDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="crd-note" className={LABEL_CLASS}>
                    Note
                  </label>
                  <input
                    id="crd-note"
                    type="text"
                    value={closeNote}
                    onChange={(e) => setCloseNote(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {saving
                      ? "Processing…"
                      : closeAction === "MATURE"
                      ? "Mark Matured & Record Payout"
                      : "Close RD & Record Payout"}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- 4. Optional Low-Key New FD Modal ---------- */

export function NewFdModal({
  members,
  defaultRate,
  onClose,
  onSaved,
}: {
  members: RdMemberOption[];
  defaultRate: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [memberId, setMemberId] = useState(members[0]?._id ?? "");
  const [principal, setPrincipal] = useState(10000);
  const [tenureMonths, setTenureMonths] = useState(12);
  const [interestRate, setInterestRate] = useState(defaultRate);
  const [startDate, setStartDate] = useState(toDateInputValue(new Date()));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const maturity = calculateFdMaturity(principal, interestRate, tenureMonths);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/rd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "FD",
          memberId,
          principal,
          tenureMonths,
          interestRate,
          startDate,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to create FD.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create FD.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">
            New Fixed Deposit (FD)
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

          <div>
            <label htmlFor="fd-mem" className={LABEL_CLASS}>
              Member *
            </label>
            <select
              id="fd-mem"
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

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="fd-prin" className={LABEL_CLASS}>
                Principal (₹) *
              </label>
              <input
                id="fd-prin"
                type="number"
                min={1}
                step="any"
                required
                value={principal}
                onChange={(e) => setPrincipal(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="fd-ten" className={LABEL_CLASS}>
                Tenure (Mo) *
              </label>
              <input
                id="fd-ten"
                type="number"
                min={1}
                max={240}
                step={1}
                required
                value={tenureMonths}
                onChange={(e) => setTenureMonths(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="fd-rate" className={LABEL_CLASS}>
                Rate (% p.a.)
              </label>
              <input
                id="fd-rate"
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
            <label htmlFor="fd-start" className={LABEL_CLASS}>
              Start Date
            </label>
            <input
              id="fd-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="rounded-lg border border-sage-border bg-sage-soft px-3.5 py-2.5 text-xs text-sage tabular-nums">
            Maturity Value:{" "}
            <strong className="font-semibold">
              {formatINR(maturity.maturityAmount)}
            </strong>{" "}
            (Interest {formatINR(maturity.interestEarned)})
          </div>

          <div>
            <label htmlFor="fd-notes" className={LABEL_CLASS}>
              Notes (optional)
            </label>
            <input
              id="fd-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
              disabled={saving || !memberId}
              className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
            >
              {saving ? "Creating…" : "Create FD"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
