"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Plus, Save, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import type {
  FeeType,
  ISettings,
  LateFeeType,
  LoanCalculationMethod,
} from "@/models/Settings";

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

type SettingsFormState = Omit<ISettings, "key" | "createdAt" | "updatedAt">;

const INPUT_CLASS =
  "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none tabular-nums";

const LABEL_CLASS = "block text-xs font-medium text-muted";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export default function SettingsPage() {
  const [form, setForm] = useState<SettingsFormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/settings")
      .then(async (res) => {
        const data = (await res.json()) as {
          settings?: SettingsFormState;
          error?: string;
        };
        if (!res.ok || !data.settings) {
          throw new Error(data.error || "Unable to load settings.");
        }
        if (active) {
          setForm(data.settings);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load settings."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function updateField<K extends keyof SettingsFormState>(
    key: K,
    value: SettingsFormState[K]
  ) {
    setSaved(false);
    setError("");
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;

    setSaving(true);
    setError("");
    setSaved(false);

    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json()) as {
        settings?: SettingsFormState;
        error?: string;
      };
      if (!res.ok || !data.settings) {
        throw new Error(data.error || "Failed to save settings.");
      }
      setForm(data.settings);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  function renderFinePreview(state: SettingsFormState): string {
    const cutoff = Math.min(31, state.monthlyDueDay + state.graceDays);
    const graceNote =
      state.graceDays > 0
        ? ` (${ordinal(state.monthlyDueDay)} + ${state.graceDays}d grace)`
        : "";
    if (state.lateFeeAmount <= 0) {
      return `Due on the ${ordinal(state.monthlyDueDay)} of each month. No late fine configured.`;
    }
    if (state.lateFeeType === "FLAT") {
      return `Payments after the ${ordinal(cutoff)}${graceNote} incur a flat ₹${state.lateFeeAmount} fine.`;
    }
    if (state.lateFeeType === "PER_DAY") {
      return `Payments after the ${ordinal(cutoff)}${graceNote} incur ₹${state.lateFeeAmount} per day late.`;
    }
    return `Payments after the ${ordinal(cutoff)}${graceNote} incur a ${state.lateFeeAmount}% penalty on the due amount.`;
  }

  if (loading) {
    return (
      <div>
        <PageHeader
          title="Settings"
          description="Centralized society constants for fees, due dates, fines, and default rates."
        />
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-xl border border-border bg-surface"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!form) {
    return (
      <div>
        <PageHeader
          title="Settings"
          description="Centralized society constants for fees, due dates, fines, and default rates."
        />
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
          {error || "Could not load society settings."}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <PageHeader
        title="Settings"
        description="Centralized society constants for fees, due dates, fines, and default rates."
        actions={
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover disabled:opacity-50"
          >
            {saved ? (
              <>
                <Check className="h-4 w-4" strokeWidth={2} />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" strokeWidth={1.75} />
                <span>{saving ? "Saving…" : "Save Changes"}</span>
              </>
            )}
          </button>
        }
      />

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="space-y-6">
        {/* General */}
        <section className="rounded-xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-foreground">General</h2>
          <p className="mt-0.5 text-xs text-muted">
            Basic identity and financial year configuration.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="societyName" className={LABEL_CLASS}>
                Society Name
              </label>
              <input
                id="societyName"
                type="text"
                required
                value={form.societyName}
                onChange={(e) => updateField("societyName", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="fyMonth" className={LABEL_CLASS}>
                Financial Year Start Month
              </label>
              <select
                id="fyMonth"
                value={form.financialYearStartMonth}
                onChange={(e) =>
                  updateField("financialYearStartMonth", Number(e.target.value))
                }
                className={INPUT_CLASS}
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Membership & Shares */}
        <section className="rounded-xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-foreground">
            Membership &amp; Shares
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Default values applied when enrolling a new member or recording
            monthly savings.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="joiningFee" className={LABEL_CLASS}>
                Joining Fee (₹)
              </label>
              <input
                id="joiningFee"
                type="number"
                min={0}
                step="any"
                value={form.joiningFee}
                onChange={(e) =>
                  updateField("joiningFee", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="shareFaceValue" className={LABEL_CLASS}>
                Share Face Value (₹)
              </label>
              <input
                id="shareFaceValue"
                type="number"
                min={1}
                step="any"
                value={form.shareFaceValue}
                onChange={(e) =>
                  updateField("shareFaceValue", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="minShares" className={LABEL_CLASS}>
                Minimum Shares
              </label>
              <input
                id="minShares"
                type="number"
                min={0}
                step={1}
                value={form.minShares}
                onChange={(e) =>
                  updateField("minShares", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="defaultMonthlySavings" className={LABEL_CLASS}>
                Default Monthly Savings (₹)
              </label>
              <input
                id="defaultMonthlySavings"
                type="number"
                min={0}
                step="any"
                value={form.defaultMonthlySavings}
                onChange={(e) =>
                  updateField("defaultMonthlySavings", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </section>

        {/* Monthly Due Date & Late Fees */}
        <section className="rounded-xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-foreground">
            Monthly Due Date &amp; Late Fees
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Used to automatically calculate fines on overdue savings, RD
            installments, and EMIs.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="lateFeeStartMonth" className={LABEL_CLASS}>
                Track Fines Starting From
              </label>
              <input
                id="lateFeeStartMonth"
                type="month"
                value={form.lateFeeStartMonth || ""}
                onChange={(e) =>
                  updateField("lateFeeStartMonth", e.target.value)
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="monthlyDueDay" className={LABEL_CLASS}>
                Monthly Due Day (1–28)
              </label>
              <input
                id="monthlyDueDay"
                type="number"
                min={1}
                max={28}
                step={1}
                value={form.monthlyDueDay}
                onChange={(e) =>
                  updateField("monthlyDueDay", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="graceDays" className={LABEL_CLASS}>
                Grace Period (Days)
              </label>
              <input
                id="graceDays"
                type="number"
                min={0}
                max={30}
                step={1}
                value={form.graceDays}
                onChange={(e) =>
                  updateField("graceDays", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="lateFeeType" className={LABEL_CLASS}>
                Late Fee Mode
              </label>
              <select
                id="lateFeeType"
                value={form.lateFeeType}
                onChange={(e) =>
                  updateField("lateFeeType", e.target.value as LateFeeType)
                }
                className={INPUT_CLASS}
              >
                <option value="FLAT">Flat Fine (₹)</option>
                <option value="PER_DAY">Per Day Late (₹/day)</option>
                <option value="PERCENT">Percentage of Due (%)</option>
              </select>
            </div>
            <div>
              <label htmlFor="lateFeeAmount" className={LABEL_CLASS}>
                {form.lateFeeType === "PERCENT"
                  ? "Penalty Rate (%)"
                  : form.lateFeeType === "PER_DAY"
                  ? "Fine per Day (₹)"
                  : "Flat Fine Amount (₹)"}
              </label>
              <input
                id="lateFeeAmount"
                type="number"
                min={0}
                step="any"
                value={form.lateFeeAmount}
                onChange={(e) =>
                  updateField("lateFeeAmount", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-sage-border bg-sage-soft px-3.5 py-2.5 text-xs text-sage">
            {renderFinePreview(form)}
            {form.lateFeeStartMonth && (
              <span>
                {" "}
                Applies from{" "}
                <strong className="font-semibold">
                  {form.lateFeeStartMonth}
                </strong>{" "}
                onward (earlier months incur ₹0 fine).
              </span>
            )}
          </div>
        </section>

        {/* Default Interest Rates & Loan Terms */}
        <section className="rounded-xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-foreground">
            Default Rates &amp; Loan Terms
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Pre-filled when opening accounts or recording loans (can be
            overridden per account).
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="defaultSavingsRate" className={LABEL_CLASS}>
                Savings Interest Rate (% p.a.)
              </label>
              <input
                id="defaultSavingsRate"
                type="number"
                min={0}
                max={100}
                step="any"
                value={form.defaultSavingsRate}
                onChange={(e) =>
                  updateField("defaultSavingsRate", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="defaultLoanRate" className={LABEL_CLASS}>
                Loan Interest Rate (% p.a.)
              </label>
              <input
                id="defaultLoanRate"
                type="number"
                min={0}
                max={100}
                step="any"
                value={form.defaultLoanRate}
                onChange={(e) =>
                  updateField("defaultLoanRate", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="defaultLoanMethod" className={LABEL_CLASS}>
                Loan Calculation Method
              </label>
              <select
                id="defaultLoanMethod"
                value={form.defaultLoanMethod}
                onChange={(e) =>
                  updateField(
                    "defaultLoanMethod",
                    e.target.value as LoanCalculationMethod
                  )
                }
                className={INPUT_CLASS}
              >
                <option value="REDUCING">Reducing Balance</option>
                <option value="FLAT">Flat Rate</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="defaultLoanProcessingFeeType"
                  className={LABEL_CLASS}
                >
                  Loan Fee Mode
                </label>
                <select
                  id="defaultLoanProcessingFeeType"
                  value={form.defaultLoanProcessingFeeType}
                  onChange={(e) =>
                    updateField(
                      "defaultLoanProcessingFeeType",
                      e.target.value as FeeType
                    )
                  }
                  className={INPUT_CLASS}
                >
                  <option value="PERCENT">%</option>
                  <option value="FLAT">Flat ₹</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="defaultLoanProcessingFee"
                  className={LABEL_CLASS}
                >
                  Processing Fee
                </label>
                <input
                  id="defaultLoanProcessingFee"
                  type="number"
                  min={0}
                  step="any"
                  value={form.defaultLoanProcessingFee}
                  onChange={(e) =>
                    updateField(
                      "defaultLoanProcessingFee",
                      Number(e.target.value)
                    )
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          {/* RD Schemes */}
          <div className="mt-6 border-t border-border pt-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Recurring Deposit (RD) Schemes
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  Tenure &amp; rate presets shown when creating a new RD.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateField("rdSchemes", [
                    ...(form.rdSchemes ?? []),
                    { tenureMonths: 36, interestRate: 11.5 },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-surface-subtle"
              >
                <Plus className="h-3.5 w-3.5 text-muted" />
                <span>Add Scheme</span>
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              {(form.rdSchemes ?? []).map((scheme, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-background p-3"
                >
                  <div className="w-36">
                    <label className={LABEL_CLASS}>Tenure (Months)</label>
                    <input
                      type="number"
                      min={1}
                      max={240}
                      step={1}
                      value={scheme.tenureMonths}
                      onChange={(e) => {
                        const next = [...(form.rdSchemes ?? [])];
                        next[idx] = {
                          ...next[idx],
                          tenureMonths: Number(e.target.value),
                        };
                        updateField("rdSchemes", next);
                      }}
                      className={`${INPUT_CLASS} bg-surface`}
                    />
                  </div>
                  <div className="w-36">
                    <label className={LABEL_CLASS}>Interest Rate (% p.a.)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      value={scheme.interestRate}
                      onChange={(e) => {
                        const next = [...(form.rdSchemes ?? [])];
                        next[idx] = {
                          ...next[idx],
                          interestRate: Number(e.target.value),
                        };
                        updateField("rdSchemes", next);
                      }}
                      className={`${INPUT_CLASS} bg-surface`}
                    />
                  </div>
                  <span className="pb-2 text-xs text-muted tabular-nums">
                    RD Scheme: {scheme.tenureMonths} months @{" "}
                    {scheme.interestRate}%
                  </span>
                  {(form.rdSchemes?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = (form.rdSchemes ?? []).filter(
                          (_, i) => i !== idx
                        );
                        updateField("rdSchemes", next);
                      }}
                      aria-label="Remove scheme"
                      className="ml-auto rounded-md p-2 text-muted hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Optional Modules */}
        <section className="rounded-xl border border-border bg-surface p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Fixed Deposits (FD)
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Keep hidden while FD is not offered. Enable anytime to show the
                FD tab alongside Recurring Deposits.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
              <input
                type="checkbox"
                checked={form.enableFdModule}
                onChange={(e) =>
                  updateField("enableFdModule", e.target.checked)
                }
                className="h-4 w-4 rounded border-border accent-sage"
              />
              <span>Enable FD module</span>
            </label>
          </div>

          {form.enableFdModule && (
            <div className="mt-4 max-w-xs">
              <label htmlFor="defaultFdRate" className={LABEL_CLASS}>
                Default FD Interest Rate (% p.a.)
              </label>
              <input
                id="defaultFdRate"
                type="number"
                min={0}
                max={100}
                step="any"
                value={form.defaultFdRate}
                onChange={(e) =>
                  updateField("defaultFdRate", Number(e.target.value))
                }
                className={INPUT_CLASS}
              />
            </div>
          )}
        </section>
      </div>
    </form>
  );
}
