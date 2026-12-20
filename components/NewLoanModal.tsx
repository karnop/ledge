"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { formatDate, formatINR, toDateInputValue } from "@/lib/format";
import { generateLoanSchedule } from "@/lib/loanMath";
import type { LoanType } from "@/models/Loan";
import type { FeeType, LoanCalculationMethod } from "@/models/Settings";
import type { PaymentMode } from "@/models/Transaction";

export interface LoanMemberOption {
  _id: string;
  memberNo: string;
  name: string;
  phone?: string;
}

export interface LoanDefaults {
  defaultLoanRate: number;
  defaultLoanMethod: LoanCalculationMethod;
  defaultLoanProcessingFeeType: FeeType;
  defaultLoanProcessingFee: number;
  monthlyDueDay: number;
}

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none";
const LABEL_CLASS = "block text-xs font-medium text-muted";

function shiftDateBackMonths(monthsBack: number): string {
  const now = new Date();
  const d = new Date(
    Date.UTC(now.getFullYear(), now.getMonth() - monthsBack, now.getDate())
  );
  return d.toISOString().slice(0, 10);
}

export function NewLoanModal({
  members,
  defaults,
  onClose,
  onSaved,
}: {
  members: LoanMemberOption[];
  defaults: LoanDefaults;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [memberId, setMemberId] = useState(members[0]?._id ?? "");
  const [guarantor1, setGuarantor1] = useState("");
  const [guarantor2, setGuarantor2] = useState("");
  const [loanType, setLoanType] = useState<LoanType>("PERSONAL");
  const [principalAmount, setPrincipalAmount] = useState(25000);
  const [interestRate, setInterestRate] = useState(defaults.defaultLoanRate);
  const [tenureMonths, setTenureMonths] = useState(12);
  const [calculationMethod, setCalculationMethod] =
    useState<LoanCalculationMethod>(defaults.defaultLoanMethod);
  const [processingFeeOverride, setProcessingFeeOverride] = useState<
    number | null
  >(null);
  const [startDate, setStartDate] = useState(toDateInputValue(new Date()));
  const [startDateManual, setStartDateManual] = useState(false);
  const [priorEmisPaid, setPriorEmisPaid] = useState(0);
  const [recordDisbursement, setRecordDisbursement] = useState(true);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [notes, setNotes] = useState("");
  const [showSchedule, setShowSchedule] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const computedFee =
    defaults.defaultLoanProcessingFeeType === "PERCENT"
      ? Math.round(
          ((Math.max(0, principalAmount) * defaults.defaultLoanProcessingFee) /
            100) *
            100
        ) / 100
      : defaults.defaultLoanProcessingFee;

  const effectiveFee =
    processingFeeOverride !== null ? processingFeeOverride : computedFee;

  const preview = useMemo(
    () =>
      generateLoanSchedule({
        principal: principalAmount,
        annualRate: interestRate,
        tenureMonths,
        method: calculationMethod,
        startDate,
        dueDay: defaults.monthlyDueDay,
        priorEmisPaid,
      }),
    [
      principalAmount,
      interestRate,
      tenureMonths,
      calculationMethod,
      startDate,
      defaults.monthlyDueDay,
      priorEmisPaid,
    ]
  );

  const guarantorOptions = members.filter((m) => m._id !== memberId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const guarantorIds = [guarantor1, guarantor2].filter(
      (id) => id && id !== memberId
    );

    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId,
          guarantorIds,
          loanType,
          principalAmount,
          interestRate,
          tenureMonths,
          calculationMethod,
          processingFee: Math.max(0, effectiveFee),
          startDate,
          priorEmisPaid,
          recordDisbursement,
          paymentMode,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to record loan.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record loan.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Record New Loan
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Generates monthly EMI schedule automatically. Supports ongoing
              loans from Year 1.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-subtle"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </p>
          )}

          {/* Borrower & Type */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="ln-mem" className={LABEL_CLASS}>
                Borrower (Member) *
              </label>
              <select
                id="ln-mem"
                required
                value={memberId}
                onChange={(e) => {
                  const next = e.target.value;
                  setMemberId(next);
                  if (guarantor1 === next) setGuarantor1("");
                  if (guarantor2 === next) setGuarantor2("");
                }}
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
              <label htmlFor="ln-type" className={LABEL_CLASS}>
                Loan Type
              </label>
              <select
                id="ln-type"
                value={loanType}
                onChange={(e) => setLoanType(e.target.value as LoanType)}
                className={INPUT_CLASS}
              >
                <option value="PERSONAL">Personal / Surety Loan</option>
                <option value="DEPOSIT_LOAN">Loan Against Deposit</option>
                <option value="EMERGENCY">Emergency / Festival Loan</option>
              </select>
            </div>
          </div>

          {/* Guarantors */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="ln-g1" className={LABEL_CLASS}>
                Guarantor 1 (optional)
              </label>
              <select
                id="ln-g1"
                value={guarantor1}
                onChange={(e) => setGuarantor1(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">None</option>
                {guarantorOptions
                  .filter((m) => m._id !== guarantor2)
                  .map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.memberNo} — {m.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="ln-g2" className={LABEL_CLASS}>
                Guarantor 2 (optional)
              </label>
              <select
                id="ln-g2"
                value={guarantor2}
                onChange={(e) => setGuarantor2(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">None</option>
                {guarantorOptions
                  .filter((m) => m._id !== guarantor1)
                  .map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.memberNo} — {m.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Terms */}
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            <div>
              <label htmlFor="ln-prin" className={LABEL_CLASS}>
                Principal (₹) *
              </label>
              <input
                id="ln-prin"
                type="number"
                min={1}
                step="any"
                required
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="ln-rate" className={LABEL_CLASS}>
                Rate (% p.a.)
              </label>
              <input
                id="ln-rate"
                type="number"
                min={0}
                max={100}
                step="any"
                value={interestRate}
                onChange={(e) => setInterestRate(Number(e.target.value))}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="ln-ten" className={LABEL_CLASS}>
                Tenure (Mo) *
              </label>
              <input
                id="ln-ten"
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
              <label htmlFor="ln-method" className={LABEL_CLASS}>
                Method
              </label>
              <select
                id="ln-method"
                value={calculationMethod}
                onChange={(e) =>
                  setCalculationMethod(e.target.value as LoanCalculationMethod)
                }
                className={INPUT_CLASS}
              >
                <option value="REDUCING">Reducing</option>
                <option value="FLAT">Flat</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label htmlFor="ln-start" className={LABEL_CLASS}>
                Loan Start Date
              </label>
              <input
                id="ln-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setStartDateManual(true);
                }}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="ln-fee" className={LABEL_CLASS}>
                Processing Fee (₹)
              </label>
              <input
                id="ln-fee"
                type="number"
                min={0}
                step="any"
                value={effectiveFee}
                onChange={(e) =>
                  setProcessingFeeOverride(Math.max(0, Number(e.target.value)))
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="ln-mode" className={LABEL_CLASS}>
                Disbursement Mode
              </label>
              <select
                id="ln-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className={INPUT_CLASS}
              >
                <option value="CASH">Cash</option>
                <option value="BANK_UPI">Bank / UPI</option>
              </select>
            </div>
          </div>

          {/* Ongoing Loan (Prior EMIs) */}
          <div className="rounded-lg border border-border bg-surface-subtle/60 p-3.5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-xs flex-1">
                <label htmlFor="ln-prior" className={LABEL_CLASS}>
                  Prior EMIs Already Paid (Ongoing Loan)
                </label>
                <input
                  id="ln-prior"
                  type="number"
                  min={0}
                  max={tenureMonths}
                  step={1}
                  value={priorEmisPaid}
                  onChange={(e) => {
                    const count = Math.min(
                      tenureMonths,
                      Math.max(0, Number(e.target.value))
                    );
                    setPriorEmisPaid(count);
                    if (count > 0) setRecordDisbursement(false);
                    else setRecordDisbursement(true);
                    if (!startDateManual) {
                      setStartDate(shiftDateBackMonths(count));
                    }
                  }}
                  className={`${INPUT_CLASS} bg-surface tabular-nums`}
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground sm:pt-4">
                <input
                  type="checkbox"
                  checked={recordDisbursement}
                  onChange={(e) => setRecordDisbursement(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-sage"
                />
                <span>Log disbursement in history</span>
              </label>
            </div>
          </div>

          {/* Live EMI Summary + Schedule Preview */}
          <div className="rounded-xl border border-sage-border bg-sage-soft p-4">
            <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
              <div>
                <p className="text-sage/80">Monthly EMI</p>
                <p className="mt-0.5 text-base font-semibold text-sage">
                  {formatINR(preview.emiAmount)}
                </p>
              </div>
              <div>
                <p className="text-sage/80">Total Interest</p>
                <p className="mt-0.5 text-base font-semibold text-sage">
                  {formatINR(preview.totalInterest)}
                </p>
              </div>
              <div>
                <p className="text-sage/80">Remaining Principal</p>
                <p className="mt-0.5 text-base font-semibold text-sage">
                  {formatINR(preview.outstandingPrincipal)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSchedule((s) => !s)}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-sage hover:underline"
            >
              {showSchedule ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Hide EMI Schedule</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Preview EMI Schedule ({preview.schedule.length} EMIs)</span>
                </>
              )}
            </button>

            {showSchedule && (
              <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-sage-border bg-surface">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle/60 text-[11px] text-muted">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Due Date</th>
                      <th className="px-3 py-2 text-right">Principal</th>
                      <th className="px-3 py-2 text-right">Interest</th>
                      <th className="px-3 py-2 text-right">EMI</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {preview.schedule.map((row) => (
                      <tr key={row.emiNo}>
                        <td className="px-3 py-1.5 font-mono text-muted">
                          {row.emiNo}
                        </td>
                        <td className="px-3 py-1.5 text-foreground">
                          {formatDate(row.dueDate)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-foreground">
                          {formatINR(row.principalDue)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-muted">
                          {formatINR(row.interestDue)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-medium text-foreground">
                          {formatINR(row.totalDue)}
                        </td>
                        <td className="px-3 py-1.5 text-[10px] text-muted">
                          {row.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="ln-notes" className={LABEL_CLASS}>
              Notes (optional)
            </label>
            <input
              id="ln-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Purpose or reference…"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-border pt-4">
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
              {saving ? "Recording…" : "Create Loan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
