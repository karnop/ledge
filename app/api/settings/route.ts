import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  getOrCreateSettings,
  Settings,
  type FeeType,
  type LateFeeType,
  type LoanCalculationMethod,
  type RdInterestMethod,
} from "@/models/Settings";

export const dynamic = "force-dynamic";

const LATE_FEE_TYPES: LateFeeType[] = ["FLAT", "PER_DAY", "PERCENT"];
const LOAN_METHODS: LoanCalculationMethod[] = ["REDUCING", "FLAT"];
const FEE_TYPES: FeeType[] = ["FLAT", "PERCENT"];

function parseNumber(
  value: unknown,
  label: string,
  min: number,
  max?: number
): { ok: true; value: number } | { ok: false; error: string } {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) {
    return { ok: false, error: `${label} must be a valid number.` };
  }
  if (num < min) {
    return { ok: false, error: `${label} cannot be less than ${min}.` };
  }
  if (max !== undefined && num > max) {
    return { ok: false, error: `${label} cannot exceed ${max}.` };
  }
  return { ok: true, value: num };
}

export async function GET() {
  try {
    await connectDB();
    const settings = await getOrCreateSettings();
    return NextResponse.json({ settings });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load settings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    await connectDB();
    const body = (await request.json()) as Record<string, unknown>;

    const societyName =
      typeof body.societyName === "string" ? body.societyName.trim() : "";
    if (!societyName) {
      return NextResponse.json(
        { error: "Society Name is required." },
        { status: 400 }
      );
    }

    const numericChecks = {
      financialYearStartMonth: parseNumber(
        body.financialYearStartMonth,
        "Financial Year Start Month",
        1,
        12
      ),
      joiningFee: parseNumber(body.joiningFee, "Joining Fee", 0),
      shareFaceValue: parseNumber(body.shareFaceValue, "Share Face Value", 1),
      minShares: parseNumber(body.minShares, "Minimum Shares", 0),
      defaultMonthlySavings: parseNumber(
        body.defaultMonthlySavings,
        "Default Monthly Savings",
        0
      ),
      monthlyDueDay: parseNumber(body.monthlyDueDay, "Monthly Due Day", 1, 28),
      graceDays: parseNumber(body.graceDays, "Grace Period (days)", 0, 30),
      lateFeeAmount: parseNumber(body.lateFeeAmount, "Late Fee Amount", 0),
      loanLateFeePercent: parseNumber(
        body.loanLateFeePercent ?? 0.25,
        "Loan Late Fine (%)",
        0,
        100
      ),
      defaultSavingsRate: parseNumber(
        body.defaultSavingsRate,
        "Default Savings Rate",
        0,
        100
      ),
      defaultRdRate: parseNumber(body.defaultRdRate, "Default RD Rate", 0, 100),
      defaultRdTenureMonths: parseNumber(
        body.defaultRdTenureMonths,
        "Default RD Tenure",
        1,
        240
      ),
      defaultLoanRate: parseNumber(
        body.defaultLoanRate,
        "Default Loan Rate",
        0,
        100
      ),
      defaultLoanProcessingFee: parseNumber(
        body.defaultLoanProcessingFee,
        "Loan Processing Fee",
        0
      ),
      defaultFdRate: parseNumber(body.defaultFdRate, "Default FD Rate", 0, 100),
    };

    for (const result of Object.values(numericChecks)) {
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
    }

    const lateFeeType = body.lateFeeType as LateFeeType;
    if (!LATE_FEE_TYPES.includes(lateFeeType)) {
      return NextResponse.json(
        { error: "Invalid Late Fee Type." },
        { status: 400 }
      );
    }

    const defaultLoanMethod = body.defaultLoanMethod as LoanCalculationMethod;
    if (!LOAN_METHODS.includes(defaultLoanMethod)) {
      return NextResponse.json(
        { error: "Invalid Loan Calculation Method." },
        { status: 400 }
      );
    }

    const defaultLoanProcessingFeeType = body.defaultLoanProcessingFeeType as FeeType;
    if (!FEE_TYPES.includes(defaultLoanProcessingFeeType)) {
      return NextResponse.json(
        { error: "Invalid Loan Processing Fee Type." },
        { status: 400 }
      );
    }

    if (
      defaultLoanProcessingFeeType === "PERCENT" &&
      numericChecks.defaultLoanProcessingFee.ok &&
      numericChecks.defaultLoanProcessingFee.value > 100
    ) {
      return NextResponse.json(
        {
          error:
            "Loan Processing Fee cannot exceed 100% when Fee Mode is set to %. Switch Fee Mode to Flat ₹ for fixed rupee fees.",
        },
        { status: 400 }
      );
    }

    const rdInterestMethod: RdInterestMethod =
      body.rdInterestMethod === "QUARTERLY_COMPOUND"
        ? "QUARTERLY_COMPOUND"
        : "SIMPLE";

    const enableFdModule = Boolean(body.enableFdModule);
    const lateFeeStartMonth =
      typeof body.lateFeeStartMonth === "string" &&
      /^\d{4}-\d{2}$/.test(body.lateFeeStartMonth.trim())
        ? body.lateFeeStartMonth.trim()
        : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;

    let rdSchemes: { tenureMonths: number; interestRate: number }[] = [
      { tenureMonths: 12, interestRate: 10 },
      { tenureMonths: 24, interestRate: 11 },
    ];
    if (Array.isArray(body.rdSchemes) && body.rdSchemes.length > 0) {
      const parsed: { tenureMonths: number; interestRate: number }[] = [];
      for (const item of body.rdSchemes as Record<string, unknown>[]) {
        const t = Math.round(Number(item?.tenureMonths));
        const r = Number(item?.interestRate);
        if (!Number.isFinite(t) || t < 1 || t > 240) {
          return NextResponse.json(
            { error: "Each RD scheme tenure must be between 1 and 240 months." },
            { status: 400 }
          );
        }
        if (!Number.isFinite(r) || r < 0 || r > 100) {
          return NextResponse.json(
            { error: "Each RD scheme rate must be between 0 and 100%." },
            { status: 400 }
          );
        }
        parsed.push({ tenureMonths: t, interestRate: r });
      }
      rdSchemes = parsed;
    }

    const update = {
      societyName,
      financialYearStartMonth: Math.round(
        numericChecks.financialYearStartMonth.ok
          ? numericChecks.financialYearStartMonth.value
          : 4
      ),
      joiningFee: numericChecks.joiningFee.ok ? numericChecks.joiningFee.value : 0,
      shareFaceValue: numericChecks.shareFaceValue.ok
        ? numericChecks.shareFaceValue.value
        : 100,
      minShares: Math.round(
        numericChecks.minShares.ok ? numericChecks.minShares.value : 0
      ),
      defaultMonthlySavings: numericChecks.defaultMonthlySavings.ok
        ? numericChecks.defaultMonthlySavings.value
        : 0,
      monthlyDueDay: Math.round(
        numericChecks.monthlyDueDay.ok ? numericChecks.monthlyDueDay.value : 10
      ),
      graceDays: Math.round(
        numericChecks.graceDays.ok ? numericChecks.graceDays.value : 0
      ),
      lateFeeType,
      lateFeeAmount: numericChecks.lateFeeAmount.ok
        ? numericChecks.lateFeeAmount.value
        : 0,
      loanLateFeePercent: numericChecks.loanLateFeePercent.ok
        ? numericChecks.loanLateFeePercent.value
        : 0.25,
      lateFeeStartMonth,
      defaultSavingsRate: numericChecks.defaultSavingsRate.ok
        ? numericChecks.defaultSavingsRate.value
        : 0,
      defaultRdRate: rdSchemes[0]?.interestRate ?? 10,
      defaultRdTenureMonths: rdSchemes[0]?.tenureMonths ?? 12,
      rdInterestMethod,
      rdSchemes,
      defaultLoanRate: numericChecks.defaultLoanRate.ok
        ? numericChecks.defaultLoanRate.value
        : 0,
      defaultLoanMethod,
      defaultLoanProcessingFeeType,
      defaultLoanProcessingFee: numericChecks.defaultLoanProcessingFee.ok
        ? numericChecks.defaultLoanProcessingFee.value
        : 0,
      enableFdModule,
      defaultFdRate: numericChecks.defaultFdRate.ok
        ? numericChecks.defaultFdRate.value
        : 0,
    };

    const settings = await Settings.findOneAndUpdate(
      { key: "default" },
      { $set: update },
      { new: true, upsert: true, runValidators: true }
    ).lean();

    return NextResponse.json({ settings });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save settings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
