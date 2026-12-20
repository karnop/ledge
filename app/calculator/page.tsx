"use client";

import { useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import {
  addMonthsToDate,
  calculateFdMaturity,
  calculateRdMaturity,
} from "@/lib/depositMath";
import { formatDate, formatINR, toDateInputValue } from "@/lib/format";
import { generateLoanSchedule } from "@/lib/loanMath";
import type {
  ISettings,
  LoanCalculationMethod,
  RdInterestMethod,
} from "@/models/Settings";

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none";
const LABEL_CLASS = "block text-xs font-medium text-muted";

export default function CalculatorPage() {
  const [settings, setSettings] = useState<ISettings | null>(null);
  const [mode, setMode] = useState<"RD" | "LOAN" | "FD">("RD");
  const [preparedFor, setPreparedFor] = useState("");
  const [startDate, setStartDate] = useState(toDateInputValue(new Date()));

  // RD inputs
  const [rdInstallment, setRdInstallment] = useState(1000);
  const [rdTenure, setRdTenure] = useState(12);
  const [rdRate, setRdRate] = useState(10);
  const [rdMethod, setRdMethod] = useState<RdInterestMethod>("SIMPLE");

  // Loan inputs
  const [loanPrincipal, setLoanPrincipal] = useState(50000);
  const [loanTenure, setLoanTenure] = useState(12);
  const [loanRate, setLoanRate] = useState(12);
  const [loanMethod, setLoanMethod] =
    useState<LoanCalculationMethod>("REDUCING");
  const [includeScheduleInPrint, setIncludeScheduleInPrint] = useState(true);

  // FD inputs (when enabled)
  const [fdPrincipal, setFdPrincipal] = useState(50000);
  const [fdTenure, setFdTenure] = useState(12);
  const [fdRate, setFdRate] = useState(8.5);

  useEffect(() => {
    let active = true;
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data: { settings?: ISettings }) => {
        if (!active || !data.settings) return;
        const s = data.settings;
        setSettings(s);
        if (s.rdSchemes && s.rdSchemes.length > 0) {
          setRdTenure(s.rdSchemes[0].tenureMonths);
          setRdRate(s.rdSchemes[0].interestRate);
        }
        if (s.rdInterestMethod) setRdMethod(s.rdInterestMethod);
        setLoanRate(s.defaultLoanRate);
        setLoanMethod(s.defaultLoanMethod);
        setFdRate(s.defaultFdRate);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const societyName = settings?.societyName || "Dhan Sanchay TCCS";
  const rdSchemes = settings?.rdSchemes ?? [
    { tenureMonths: 12, interestRate: 10 },
    { tenureMonths: 24, interestRate: 11 },
  ];

  const rdResult = useMemo(
    () => calculateRdMaturity(rdInstallment, rdRate, rdTenure, rdMethod),
    [rdInstallment, rdRate, rdTenure, rdMethod]
  );

  const rdMaturityDate = useMemo(
    () => addMonthsToDate(startDate || new Date(), rdTenure),
    [startDate, rdTenure]
  );

  const loanResult = useMemo(
    () =>
      generateLoanSchedule({
        principal: loanPrincipal,
        annualRate: loanRate,
        tenureMonths: loanTenure,
        method: loanMethod,
        startDate: startDate || new Date(),
        dueDay: settings?.monthlyDueDay ?? 10,
        priorEmisPaid: 0,
      }),
    [
      loanPrincipal,
      loanRate,
      loanTenure,
      loanMethod,
      startDate,
      settings?.monthlyDueDay,
    ]
  );

  const loanProcessingFee = useMemo(() => {
    if (!settings) return 0;
    if (settings.defaultLoanProcessingFeeType === "PERCENT") {
      return (
        Math.round(
          ((Math.max(0, loanPrincipal) * settings.defaultLoanProcessingFee) /
            100) *
            100
        ) / 100
      );
    }
    return settings.defaultLoanProcessingFee;
  }, [settings, loanPrincipal]);

  const fdResult = useMemo(
    () => calculateFdMaturity(fdPrincipal, fdRate, fdTenure),
    [fdPrincipal, fdRate, fdTenure]
  );

  const fdMaturityDate = useMemo(
    () => addMonthsToDate(startDate || new Date(), fdTenure),
    [startDate, fdTenure]
  );

  const todayFormatted = formatDate(new Date());

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title="Calculator & Quote Sheet"
          description="Calculate RD maturity or Loan EMI estimates on the spot and print a branded handout for members."
          actions={
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover"
            >
              <Printer className="h-4 w-4" strokeWidth={1.75} />
              <span>Print Quote Sheet</span>
            </button>
          }
        />

        {/* Mode Tabs */}
        <div className="mb-6 flex items-center gap-6 border-b border-border">
          {(
            [
              { id: "RD", label: "RD Maturity Calculator" },
              { id: "LOAN", label: "Loan EMI Calculator" },
              ...(settings?.enableFdModule
                ? [{ id: "FD" as const, label: "FD Calculator" }]
                : []),
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className={`relative pb-3 text-sm font-medium transition-colors ${
                mode === t.id
                  ? "text-sage"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {t.label}
              {mode === t.id && (
                <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 print:block">
        {/* Left Controls (hidden on print) */}
        <section className="space-y-4 rounded-xl border border-border bg-surface p-6 lg:col-span-5 print:hidden">
          <h2 className="text-sm font-semibold text-foreground">
            Parameters
          </h2>

          <div>
            <label htmlFor="calc-for" className={LABEL_CLASS}>
              Prepared For (Optional Member / Visitor Name)
            </label>
            <input
              id="calc-for"
              type="text"
              value={preparedFor}
              onChange={(e) => setPreparedFor(e.target.value)}
              placeholder="e.g. Rajesh Kumar"
              className={INPUT_CLASS}
            />
          </div>

          {mode === "RD" && (
            <>
              <div>
                <span className={LABEL_CLASS}>Society RD Scheme Presets</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {rdSchemes.map((s, idx) => {
                    const selected =
                      rdTenure === s.tenureMonths && rdRate === s.interestRate;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setRdTenure(s.tenureMonths);
                          setRdRate(s.interestRate);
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

              <div>
                <label htmlFor="c-rd-amt" className={LABEL_CLASS}>
                  Monthly Deposit (₹)
                </label>
                <input
                  id="c-rd-amt"
                  type="number"
                  min={1}
                  step="any"
                  value={rdInstallment}
                  onChange={(e) => setRdInstallment(Number(e.target.value))}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-rd-ten" className={LABEL_CLASS}>
                    Tenure (Months)
                  </label>
                  <input
                    id="c-rd-ten"
                    type="number"
                    min={1}
                    max={240}
                    step={1}
                    value={rdTenure}
                    onChange={(e) => setRdTenure(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="c-rd-rate" className={LABEL_CLASS}>
                    Interest Rate (% p.a.)
                  </label>
                  <input
                    id="c-rd-rate"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={rdRate}
                    onChange={(e) => setRdRate(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>
            </>
          )}

          {mode === "LOAN" && (
            <>
              <div>
                <label htmlFor="c-ln-prin" className={LABEL_CLASS}>
                  Loan Principal (₹)
                </label>
                <input
                  id="c-ln-prin"
                  type="number"
                  min={1}
                  step="any"
                  value={loanPrincipal}
                  onChange={(e) => setLoanPrincipal(Number(e.target.value))}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-ln-ten" className={LABEL_CLASS}>
                    Tenure (Months)
                  </label>
                  <input
                    id="c-ln-ten"
                    type="number"
                    min={1}
                    max={240}
                    step={1}
                    value={loanTenure}
                    onChange={(e) => setLoanTenure(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="c-ln-rate" className={LABEL_CLASS}>
                    Interest Rate (% p.a.)
                  </label>
                  <input
                    id="c-ln-rate"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={loanRate}
                    onChange={(e) => setLoanRate(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="c-ln-method" className={LABEL_CLASS}>
                  Calculation Method
                </label>
                <select
                  id="c-ln-method"
                  value={loanMethod}
                  onChange={(e) =>
                    setLoanMethod(e.target.value as LoanCalculationMethod)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="REDUCING">Reducing Balance</option>
                  <option value="FLAT">Flat Rate</option>
                </select>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={includeScheduleInPrint}
                  onChange={(e) => setIncludeScheduleInPrint(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-sage"
                />
                <span>Include monthly EMI table on quote sheet</span>
              </label>
            </>
          )}

          {mode === "FD" && (
            <>
              <div>
                <label htmlFor="c-fd-prin" className={LABEL_CLASS}>
                  FD Principal (₹)
                </label>
                <input
                  id="c-fd-prin"
                  type="number"
                  min={1}
                  step="any"
                  value={fdPrincipal}
                  onChange={(e) => setFdPrincipal(Number(e.target.value))}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-fd-ten" className={LABEL_CLASS}>
                    Tenure (Months)
                  </label>
                  <input
                    id="c-fd-ten"
                    type="number"
                    min={1}
                    max={240}
                    step={1}
                    value={fdTenure}
                    onChange={(e) => setFdTenure(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="c-fd-rate" className={LABEL_CLASS}>
                    Interest Rate (% p.a.)
                  </label>
                  <input
                    id="c-fd-rate"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={fdRate}
                    onChange={(e) => setFdRate(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="c-start" className={LABEL_CLASS}>
              Start Date
            </label>
            <input
              id="c-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </section>

        {/* Right Column: Printable Society-Branded Quote Sheet */}
        <article className="rounded-xl border border-border bg-surface p-7 lg:col-span-7 print:rounded-none print:border-0 print:p-0">
          {/* Branded Header (stacked gracefully for long society names) */}
          <div className="border-b border-border pb-5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sage text-xs font-semibold tracking-tight text-white">
                {(() => {
                  const words = societyName
                    .trim()
                    .split(/\s+/)
                    .filter((w) => w.length > 0 && !/^(the|of|and|&)$/i.test(w));
                  if (words.length === 0) return "DS";
                  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
                  return `${words[0][0]}${words[1][0]}`.toUpperCase();
                })()}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold leading-snug tracking-tight text-foreground break-words print:text-lg">
                  {societyName}
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  {mode === "RD"
                    ? "Recurring Deposit (RD) Maturity Estimate"
                    : mode === "LOAN"
                    ? "Loan EMI & Repayment Estimate"
                    : "Fixed Deposit (FD) Maturity Estimate"}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-subtle/60 px-3.5 py-2 text-xs text-muted tabular-nums print:border print:border-border print:bg-white">
              <span>
                {preparedFor.trim() ? (
                  <>
                    Prepared for:{" "}
                    <strong className="font-medium text-foreground">
                      {preparedFor.trim()}
                    </strong>
                  </>
                ) : (
                  "Member Estimate"
                )}
              </span>
              <span>Date: {todayFormatted}</span>
            </div>
          </div>

          {/* RD Output */}
          {mode === "RD" && (
            <div className="mt-6 space-y-6">
              <div className="rounded-xl border border-sage-border bg-sage-soft p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-sage">
                  Estimated Maturity Value
                </p>
                <p className="mt-1.5 text-3xl font-semibold tracking-tight text-sage tabular-nums">
                  {formatINR(rdResult.maturityAmount)}
                </p>
                <p className="mt-1 text-xs text-sage/80 tabular-nums">
                  On {formatDate(rdMaturityDate)} ({rdTenure} months @ {rdRate}%
                  p.a.,{" "}
                  {rdMethod === "SIMPLE"
                    ? "simple interest"
                    : "quarterly compounded"}
                  )
                </p>
              </div>

              <dl className="divide-y divide-border text-sm tabular-nums">
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Monthly Installment</dt>
                  <dd className="font-medium text-foreground">
                    {formatINR(rdInstallment)} / month
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Tenure</dt>
                  <dd className="font-medium text-foreground">
                    {rdTenure} months
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Interest Rate</dt>
                  <dd className="font-medium text-foreground">
                    {rdRate}% p.a.
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Total Amount You Deposit</dt>
                  <dd className="font-medium text-foreground">
                    {formatINR(rdResult.totalDeposited)}
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Total Interest Earned</dt>
                  <dd className="font-semibold text-sage">
                    +{formatINR(rdResult.interestEarned)}
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Start Date → Maturity Date</dt>
                  <dd className="font-medium text-foreground">
                    {formatDate(startDate)} → {formatDate(rdMaturityDate)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* Loan Output */}
          {mode === "LOAN" && (
            <div className="mt-6 space-y-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-sage-border bg-sage-soft p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-sage">
                    Monthly EMI
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-sage tabular-nums">
                    {formatINR(loanResult.emiAmount)}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-background p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    Total Interest
                  </p>
                  <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                    {formatINR(loanResult.totalInterest)}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-background p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    Total Payable
                  </p>
                  <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                    {formatINR(loanResult.totalPayable)}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-border text-sm tabular-nums">
                <div className="flex justify-between py-2.5">
                  <dt className="text-muted">Loan Principal</dt>
                  <dd className="font-medium text-foreground">
                    {formatINR(loanPrincipal)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-muted">Interest Rate &amp; Method</dt>
                  <dd className="font-medium text-foreground">
                    {loanRate}% p.a. (
                    {loanMethod === "FLAT" ? "Flat Rate" : "Reducing Balance"})
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-muted">Tenure</dt>
                  <dd className="font-medium text-foreground">
                    {loanTenure} monthly EMIs
                  </dd>
                </div>
                {loanProcessingFee > 0 && (
                  <div className="flex justify-between py-2.5">
                    <dt className="text-muted">
                      Estimated Processing Fee
                      {settings?.defaultLoanProcessingFeeType === "PERCENT"
                        ? ` (${settings.defaultLoanProcessingFee}%)`
                        : " (Flat)"}
                    </dt>
                    <dd className="font-medium text-foreground">
                      {formatINR(loanProcessingFee)}
                    </dd>
                  </div>
                )}
              </dl>

              {includeScheduleInPrint && loanResult.schedule.length > 0 && (
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted">
                    Repayment Schedule
                  </h3>
                  <div className="overflow-hidden rounded-lg border border-border">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead>
                        <tr className="border-b border-border bg-surface-subtle/60 text-[11px] text-muted">
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Due Date</th>
                          <th className="px-3 py-2 text-right">Principal</th>
                          <th className="px-3 py-2 text-right">Interest</th>
                          <th className="px-3 py-2 text-right">Total EMI</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {loanResult.schedule.map((row) => (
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
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* FD Output */}
          {mode === "FD" && (
            <div className="mt-6 space-y-6">
              <div className="rounded-xl border border-sage-border bg-sage-soft p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-sage">
                  Estimated Maturity Value
                </p>
                <p className="mt-1.5 text-3xl font-semibold tracking-tight text-sage tabular-nums">
                  {formatINR(fdResult.maturityAmount)}
                </p>
                <p className="mt-1 text-xs text-sage/80 tabular-nums">
                  On {formatDate(fdMaturityDate)} ({fdTenure} months @ {fdRate}%
                  p.a., quarterly compounded)
                </p>
              </div>

              <dl className="divide-y divide-border text-sm tabular-nums">
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Deposit Principal</dt>
                  <dd className="font-medium text-foreground">
                    {formatINR(fdPrincipal)}
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Total Interest Earned</dt>
                  <dd className="font-semibold text-sage">
                    +{formatINR(fdResult.interestEarned)}
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-muted">Start Date → Maturity Date</dt>
                  <dd className="font-medium text-foreground">
                    {formatDate(startDate)} → {formatDate(fdMaturityDate)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* Branded Footer */}
          <div className="mt-8 flex items-end justify-between border-t border-border pt-4 text-[11px] text-muted">
            <p>
              Indicative calculation for member reference · Subject to{" "}
              {societyName} rules &amp; bylaws.
            </p>
            <p className="hidden font-medium text-foreground print:block">
              Authorised Signatory
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}
