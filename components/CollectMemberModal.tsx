"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { formatINR, toDateInputValue } from "@/lib/format";
import {
  calculateLateFee,
  calculateLoanLateFee,
  type LateFeeConfig,
} from "@/lib/lateFee";
import type { PaymentMode } from "@/models/Transaction";

export interface CollectionSavingsItem {
  accountId: string;
  accountNo: string;
  dueAmount: number;
  remainingAmount: number;
  paidAmount: number;
  finePaid: number;
  status: "PAID" | "PARTIAL" | "PENDING" | "LATE";
  suggestedFine: number;
  daysLate: number;
}

export interface CollectionRdItem {
  accountId: string;
  accountNo: string;
  dueAmount: number;
  remainingAmount: number;
  paidAmount: number;
  finePaid: number;
  status: "PAID" | "PARTIAL" | "PRIOR" | "PENDING" | "LATE";
  suggestedFine: number;
  daysLate: number;
}

export interface CollectionLoanItem {
  loanId: string;
  loanNo: string;
  emiNo: number;
  outstandingPrincipal: number;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  paidAmount: number;
  finePaid: number;
  status: "PAID" | "PRIOR" | "PENDING" | "LATE";
  suggestedFine: number;
  daysLate: number;
}

export interface MemberCollectionRow {
  member: {
    _id: string;
    memberNo: string;
    name: string;
    phone?: string;
  };
  savings: CollectionSavingsItem | null;
  rds: CollectionRdItem[];
  loanEmis: CollectionLoanItem[];
  status: "NONE" | "PAID" | "PARTIAL" | "PENDING" | "LATE";
  memberCollected: number;
  memberFines: number;
  memberRemaining: number;
}

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground focus:border-sage focus:outline-none tabular-nums";

export function CollectMemberModal({
  row,
  month,
  lateFeeConfig,
  onClose,
  onSaved,
}: {
  row: MemberCollectionRow;
  month: string;
  lateFeeConfig: LateFeeConfig;
  onClose: () => void;
  onSaved: () => void;
}) {
  const unpaidSavings =
    row.savings &&
    (row.savings.status === "PENDING" ||
      row.savings.status === "LATE" ||
      row.savings.status === "PARTIAL")
      ? row.savings
      : null;
  const unpaidRds = row.rds.filter(
    (r) =>
      r.status === "PENDING" || r.status === "LATE" || r.status === "PARTIAL"
  );
  const unpaidLoans = row.loanEmis.filter(
    (l) => l.status === "PENDING" || l.status === "LATE"
  );

  const [date, setDate] = useState(toDateInputValue(new Date()));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [note, setNote] = useState("");

  // Savings state
  const [sbChecked, setSbChecked] = useState(Boolean(unpaidSavings));
  const [sbAmount, setSbAmount] = useState(
    unpaidSavings ? unpaidSavings.remainingAmount || unpaidSavings.dueAmount : 0
  );
  const [sbFineOverride, setSbFineOverride] = useState<number | null>(null);

  // RDs state keyed by accountId
  const [rdChecked, setRdChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(unpaidRds.map((r) => [r.accountId, true]))
  );
  const [rdAmounts, setRdAmounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      unpaidRds.map((r) => [r.accountId, r.remainingAmount || r.dueAmount])
    )
  );
  const [rdFineOverrides, setRdFineOverrides] = useState<
    Record<string, number | null>
  >({});

  // Loans state keyed by loanId
  const [loanChecked, setLoanChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(unpaidLoans.map((l) => [l.loanId, true]))
  );
  const [loanPrincipals, setLoanPrincipals] = useState<Record<string, number>>(
    () => Object.fromEntries(unpaidLoans.map((l) => [l.loanId, l.principalDue]))
  );
  const [loanInterests, setLoanInterests] = useState<Record<string, number>>(
    () => Object.fromEntries(unpaidLoans.map((l) => [l.loanId, l.interestDue]))
  );
  const [loanFineOverrides, setLoanFineOverrides] = useState<
    Record<string, number | null>
  >({});

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function autoFine(dueAmount: number) {
    return calculateLateFee({
      forMonth: month,
      paymentDate: date || new Date(),
      dueAmount,
      config: lateFeeConfig,
    });
  }

  function autoLoanFine(remainingPrincipal: number) {
    return calculateLoanLateFee({
      forMonth: month,
      paymentDate: date || new Date(),
      remainingPrincipal,
      config: lateFeeConfig,
    });
  }

  const sbFineInfo = unpaidSavings ? autoFine(sbAmount) : null;
  const sbEffectiveFine =
    sbFineOverride !== null ? sbFineOverride : sbFineInfo?.suggestedFine ?? 0;

  let grandPrincipalOrDeposit = 0;
  let grandFines = 0;

  if (unpaidSavings && sbChecked) {
    grandPrincipalOrDeposit += sbAmount;
    grandFines += sbEffectiveFine;
  }
  for (const r of unpaidRds) {
    if (!rdChecked[r.accountId]) continue;
    const amt = rdAmounts[r.accountId] ?? r.dueAmount;
    const fine =
      rdFineOverrides[r.accountId] !== undefined &&
      rdFineOverrides[r.accountId] !== null
        ? (rdFineOverrides[r.accountId] as number)
        : autoFine(amt).suggestedFine;
    grandPrincipalOrDeposit += amt;
    grandFines += fine;
  }
  for (const l of unpaidLoans) {
    if (!loanChecked[l.loanId]) continue;
    const p = loanPrincipals[l.loanId] ?? l.principalDue;
    const i = loanInterests[l.loanId] ?? l.interestDue;
    const fine =
      loanFineOverrides[l.loanId] !== undefined &&
      loanFineOverrides[l.loanId] !== null
        ? (loanFineOverrides[l.loanId] as number)
        : autoLoanFine(l.outstandingPrincipal).suggestedFine;
    grandPrincipalOrDeposit += p + i;
    grandFines += fine;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const payload: Record<string, unknown> = {
      month,
      date,
      paymentMode,
      note,
    };

    if (unpaidSavings && sbChecked) {
      payload.savings = {
        accountId: unpaidSavings.accountId,
        amount: sbAmount,
        fineAmount: Math.max(0, sbEffectiveFine),
      };
    }

    const selectedRds = unpaidRds
      .filter((r) => rdChecked[r.accountId])
      .map((r) => {
        const amt = rdAmounts[r.accountId] ?? r.dueAmount;
        const fine =
          rdFineOverrides[r.accountId] !== undefined &&
          rdFineOverrides[r.accountId] !== null
            ? (rdFineOverrides[r.accountId] as number)
            : autoFine(amt).suggestedFine;
        return {
          accountId: r.accountId,
          amount: amt,
          fineAmount: Math.max(0, fine),
        };
      });
    if (selectedRds.length > 0) payload.rds = selectedRds;

    const selectedLoans = unpaidLoans
      .filter((l) => loanChecked[l.loanId])
      .map((l) => {
        const p = loanPrincipals[l.loanId] ?? l.principalDue;
        const i = loanInterests[l.loanId] ?? l.interestDue;
        const fine =
          loanFineOverrides[l.loanId] !== undefined &&
          loanFineOverrides[l.loanId] !== null
            ? (loanFineOverrides[l.loanId] as number)
            : autoLoanFine(l.outstandingPrincipal).suggestedFine;
        return {
          loanId: l.loanId,
          emiNo: l.emiNo,
          principalPaid: p,
          interestPaid: i,
          fineAmount: Math.max(0, fine),
        };
      });
    if (selectedLoans.length > 0) payload.loans = selectedLoans;

    try {
      const res = await fetch("/api/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to save collection.");
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save collection."
      );
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Collect Payment · {row.member.name}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {row.member.memberNo} · For month{" "}
              <span className="font-mono text-foreground">{month}</span>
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

          {/* Shared Date & Mode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="cm-date"
                className="block text-xs font-medium text-muted"
              >
                Payment Date
              </label>
              <input
                id="cm-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSbFineOverride(null);
                  setRdFineOverrides({});
                  setLoanFineOverrides({});
                }}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="cm-mode"
                className="block text-xs font-medium text-muted"
              >
                Payment Mode
              </label>
              <select
                id="cm-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className={INPUT_CLASS}
              >
                <option value="CASH">Cash</option>
                <option value="BANK_UPI">Bank / UPI</option>
              </select>
            </div>
          </div>

          {/* 1. Savings */}
          {unpaidSavings && (
            <div className="rounded-lg border border-border bg-surface-subtle/50 p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={sbChecked}
                    onChange={(e) => setSbChecked(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-sage"
                  />
                  <span>Savings ({unpaidSavings.accountNo})</span>
                </span>
                {sbFineInfo?.isLate && (
                  <span className="text-[11px] font-medium text-amber-700">
                    Late {sbFineInfo.daysLate}d
                  </span>
                )}
              </label>
              {sbChecked && (
                <div className="mt-2.5 grid grid-cols-2 gap-3">
                  <div>
                    <span className="block text-[11px] text-muted">
                      Deposit (₹)
                    </span>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={sbAmount}
                      onChange={(e) => setSbAmount(Number(e.target.value))}
                      className={`${INPUT_CLASS} bg-surface`}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted">Fine (₹)</span>
                      {sbEffectiveFine > 0 && (
                        <button
                          type="button"
                          onClick={() => setSbFineOverride(0)}
                          className="text-muted underline hover:text-foreground"
                        >
                          Waive
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={sbEffectiveFine}
                      onChange={(e) =>
                        setSbFineOverride(Math.max(0, Number(e.target.value)))
                      }
                      className={`${INPUT_CLASS} bg-surface`}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. RDs */}
          {unpaidRds.map((rd) => {
            const checked = Boolean(rdChecked[rd.accountId]);
            const amt = rdAmounts[rd.accountId] ?? rd.dueAmount;
            const info = autoFine(amt);
            const fine =
              rdFineOverrides[rd.accountId] !== undefined &&
              rdFineOverrides[rd.accountId] !== null
                ? (rdFineOverrides[rd.accountId] as number)
                : info.suggestedFine;

            return (
              <div
                key={rd.accountId}
                className="rounded-lg border border-border bg-surface-subtle/50 p-3.5"
              >
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setRdChecked((prev) => ({
                          ...prev,
                          [rd.accountId]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-border accent-sage"
                    />
                    <span>RD Installment ({rd.accountNo})</span>
                  </span>
                  {info.isLate && (
                    <span className="text-[11px] font-medium text-amber-700">
                      Late {info.daysLate}d
                    </span>
                  )}
                </label>
                {checked && (
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] text-muted">
                        Amount (₹)
                      </span>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={amt}
                        onChange={(e) =>
                          setRdAmounts((prev) => ({
                            ...prev,
                            [rd.accountId]: Number(e.target.value),
                          }))
                        }
                        className={`${INPUT_CLASS} bg-surface`}
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted">Fine (₹)</span>
                        {fine > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRdFineOverrides((prev) => ({
                                ...prev,
                                [rd.accountId]: 0,
                              }))
                            }
                            className="text-muted underline hover:text-foreground"
                          >
                            Waive
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={fine}
                        onChange={(e) =>
                          setRdFineOverrides((prev) => ({
                            ...prev,
                            [rd.accountId]: Math.max(0, Number(e.target.value)),
                          }))
                        }
                        className={`${INPUT_CLASS} bg-surface`}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* 3. Loan EMIs */}
          {unpaidLoans.map((loan) => {
            const checked = Boolean(loanChecked[loan.loanId]);
            const p = loanPrincipals[loan.loanId] ?? loan.principalDue;
            const i = loanInterests[loan.loanId] ?? loan.interestDue;
            const info = autoLoanFine(loan.outstandingPrincipal);
            const fine =
              loanFineOverrides[loan.loanId] !== undefined &&
              loanFineOverrides[loan.loanId] !== null
                ? (loanFineOverrides[loan.loanId] as number)
                : info.suggestedFine;

            return (
              <div
                key={loan.loanId}
                className="rounded-lg border border-border bg-surface-subtle/50 p-3.5"
              >
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setLoanChecked((prev) => ({
                          ...prev,
                          [loan.loanId]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-border accent-sage"
                    />
                    <span>
                      Loan EMI #{loan.emiNo} ({loan.loanNo})
                    </span>
                  </span>
                  {info.isLate && (
                    <span className="text-[11px] font-medium text-amber-700">
                      Late {info.daysLate}d
                    </span>
                  )}
                </label>
                {checked && (
                  <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                    <div>
                      <span className="block text-[11px] text-muted">
                        Principal (₹)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={p}
                        onChange={(e) =>
                          setLoanPrincipals((prev) => ({
                            ...prev,
                            [loan.loanId]: Number(e.target.value),
                          }))
                        }
                        className={`${INPUT_CLASS} bg-surface`}
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted">
                        Interest (₹)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={i}
                        onChange={(e) =>
                          setLoanInterests((prev) => ({
                            ...prev,
                            [loan.loanId]: Number(e.target.value),
                          }))
                        }
                        className={`${INPUT_CLASS} bg-surface`}
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted">Fine (₹)</span>
                        {fine > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLoanFineOverrides((prev) => ({
                                ...prev,
                                [loan.loanId]: 0,
                              }))
                            }
                            className="text-muted underline hover:text-foreground"
                          >
                            Waive
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={fine}
                        onChange={(e) =>
                          setLoanFineOverrides((prev) => ({
                            ...prev,
                            [loan.loanId]: Math.max(0, Number(e.target.value)),
                          }))
                        }
                        className={`${INPUT_CLASS} bg-surface`}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <div>
            <label
              htmlFor="cm-note"
              className="block text-xs font-medium text-muted"
            >
              Note (optional)
            </label>
            <input
              id="cm-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional remark…"
              className={INPUT_CLASS}
            />
          </div>

          {/* Grand Total */}
          <div className="rounded-lg border border-sage-border bg-sage-soft px-4 py-3 text-xs text-sage tabular-nums">
            Total Collecting Now:{" "}
            <strong className="text-sm font-semibold">
              {formatINR(grandPrincipalOrDeposit + grandFines)}
            </strong>
            {grandFines > 0 && (
              <span className="ml-1.5 text-sage/80">
                (includes {formatINR(grandFines)} late fines)
              </span>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || grandPrincipalOrDeposit <= 0}
              className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white hover:bg-sage-hover disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save Collection"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
