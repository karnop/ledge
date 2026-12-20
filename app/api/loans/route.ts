import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { calculateLateFee, type LateFeeConfig } from "@/lib/lateFee";
import { generateLoanSchedule } from "@/lib/loanMath";
import { connectDB } from "@/lib/mongodb";
import {
  generateNextLoanNo,
  Loan,
  type LoanStatus,
  type LoanType,
} from "@/models/Loan";
import { Member } from "@/models/Member";
import {
  getOrCreateSettings,
  type LoanCalculationMethod,
} from "@/models/Settings";
import { Transaction, type PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

const VALID_LOAN_TYPES: LoanType[] = ["PERSONAL", "DEPOSIT_LOAN", "EMERGENCY"];
const VALID_METHODS: LoanCalculationMethod[] = ["REDUCING", "FLAT"];

export async function GET() {
  try {
    await connectDB();

    const [rawLoans, members, settings] = await Promise.all([
      Loan.find({})
        .populate("memberId", "memberNo name phone status")
        .populate("guarantorIds", "memberNo name phone")
        .sort({ loanNo: -1 })
        .lean(),
      Member.find({}, { memberNo: 1, name: 1, phone: 1, status: 1 })
        .sort({ memberNo: 1 })
        .lean(),
      getOrCreateSettings(),
    ]);

    const lateFeeConfig: LateFeeConfig = {
      monthlyDueDay: settings.monthlyDueDay,
      graceDays: settings.graceDays,
      lateFeeType: settings.lateFeeType,
      lateFeeAmount: settings.lateFeeAmount,
      lateFeeStartMonth: settings.lateFeeStartMonth,
    };

    const today = new Date();
    let activeLoans = 0;
    let overdueLoans = 0;
    let closedLoans = 0;
    let totalDisbursed = 0;
    let totalOutstanding = 0;

    const loans = rawLoans.map((loan) => {
      const paidCount = loan.schedule.filter(
        (s) => s.status === "PAID" || s.status === "PRIOR"
      ).length;
      const pendingEmis = loan.schedule.filter((s) => s.status === "PENDING");
      const nextDueEmi = pendingEmis[0] ?? null;

      let overdueCount = 0;
      if (loan.status !== "CLOSED") {
        for (const emi of pendingEmis) {
          const check = calculateLateFee({
            forMonth: emi.month,
            paymentDate: today,
            dueAmount: emi.totalDue,
            config: lateFeeConfig,
          });
          if (check.isLate) overdueCount += 1;
        }
      }

      const computedStatus: LoanStatus =
        loan.status === "CLOSED"
          ? "CLOSED"
          : overdueCount > 0
          ? "OVERDUE"
          : "ACTIVE";

      totalDisbursed += loan.principalAmount || 0;
      if (computedStatus === "CLOSED") {
        closedLoans += 1;
      } else {
        activeLoans += 1;
        totalOutstanding += loan.outstandingPrincipal || 0;
        if (computedStatus === "OVERDUE") overdueLoans += 1;
      }

      return {
        ...loan,
        computedStatus,
        paidEmisCount: paidCount,
        overdueCount,
        nextDueEmi: nextDueEmi
          ? {
              emiNo: nextDueEmi.emiNo,
              month: nextDueEmi.month,
              dueDate: nextDueEmi.dueDate,
              totalDue: nextDueEmi.totalDue,
            }
          : null,
      };
    });

    return NextResponse.json({
      loans,
      members,
      summary: {
        totalLoans: loans.length,
        activeLoans,
        overdueLoans,
        closedLoans,
        totalDisbursed: Math.round(totalDisbursed * 100) / 100,
        totalOutstanding: Math.round(totalOutstanding * 100) / 100,
      },
      defaults: {
        defaultLoanRate: settings.defaultLoanRate,
        defaultLoanMethod: settings.defaultLoanMethod,
        defaultLoanProcessingFeeType: settings.defaultLoanProcessingFeeType,
        defaultLoanProcessingFee: settings.defaultLoanProcessingFee,
        monthlyDueDay: settings.monthlyDueDay,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load loans.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = (await request.json()) as Record<string, unknown>;

    const memberId = typeof body.memberId === "string" ? body.memberId : "";
    if (!mongoose.Types.ObjectId.isValid(memberId)) {
      return NextResponse.json(
        { error: "Please select a valid borrower." },
        { status: 400 }
      );
    }

    const borrower = await Member.findById(memberId).lean();
    if (!borrower) {
      return NextResponse.json(
        { error: "Borrower not found." },
        { status: 404 }
      );
    }

    const rawGuarantors = Array.isArray(body.guarantorIds)
      ? body.guarantorIds
      : [];
    const guarantorIds = Array.from(
      new Set(
        rawGuarantors
          .filter(
            (g): g is string =>
              typeof g === "string" &&
              mongoose.Types.ObjectId.isValid(g) &&
              g !== memberId
          )
      )
    );

    const loanType = (
      typeof body.loanType === "string" ? body.loanType.toUpperCase() : "PERSONAL"
    ) as LoanType;
    if (!VALID_LOAN_TYPES.includes(loanType)) {
      return NextResponse.json({ error: "Invalid loan type." }, { status: 400 });
    }

    const principalAmount = Number(body.principalAmount);
    if (!Number.isFinite(principalAmount) || principalAmount <= 0) {
      return NextResponse.json(
        { error: "Principal amount must be greater than 0." },
        { status: 400 }
      );
    }

    const settings = await getOrCreateSettings();

    const interestRate = Number(body.interestRate ?? settings.defaultLoanRate);
    if (!Number.isFinite(interestRate) || interestRate < 0 || interestRate > 100) {
      return NextResponse.json(
        { error: "Interest rate must be between 0 and 100." },
        { status: 400 }
      );
    }

    const tenureMonths = Math.round(Number(body.tenureMonths));
    if (!Number.isFinite(tenureMonths) || tenureMonths < 1 || tenureMonths > 240) {
      return NextResponse.json(
        { error: "Tenure must be between 1 and 240 months." },
        { status: 400 }
      );
    }

    const calculationMethod = (
      typeof body.calculationMethod === "string"
        ? body.calculationMethod.toUpperCase()
        : settings.defaultLoanMethod
    ) as LoanCalculationMethod;
    if (!VALID_METHODS.includes(calculationMethod)) {
      return NextResponse.json(
        { error: "Invalid calculation method." },
        { status: 400 }
      );
    }

    const processingFee = Math.max(0, Number(body.processingFee ?? 0));
    const priorEmisPaid = Math.min(
      tenureMonths,
      Math.max(0, Math.round(Number(body.priorEmisPaid ?? 0)))
    );
    const startDate = body.startDate ? new Date(String(body.startDate)) : new Date();
    const paymentMode: PaymentMode =
      body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    const generated = generateLoanSchedule({
      principal: principalAmount,
      annualRate: interestRate,
      tenureMonths,
      method: calculationMethod,
      startDate,
      dueDay: settings.monthlyDueDay,
      priorEmisPaid,
    });

    const loanNo = await generateNextLoanNo();
    const isAlreadyClosed = generated.outstandingPrincipal <= 0;

    const created = await Loan.create({
      loanNo,
      memberId,
      guarantorIds,
      loanType,
      principalAmount: Math.round(principalAmount * 100) / 100,
      interestRate,
      tenureMonths,
      calculationMethod,
      processingFee: Math.round(processingFee * 100) / 100,
      emiAmount: generated.emiAmount,
      priorEmisPaid,
      outstandingPrincipal: generated.outstandingPrincipal,
      totalInterestPaid: 0,
      totalFinesPaid: 0,
      startDate,
      status: isAlreadyClosed ? "CLOSED" : "ACTIVE",
      notes,
      schedule: generated.schedule,
    });

    const recordDisbursement =
      body.recordDisbursement !== undefined
        ? Boolean(body.recordDisbursement)
        : priorEmisPaid === 0;

    if (recordDisbursement) {
      await Transaction.create({
        memberId,
        loanId: created._id,
        category: "LOAN_DISBURSEMENT",
        direction: "OUT",
        amount: Math.round(principalAmount * 100) / 100,
        fineAmount: 0,
        date: startDate,
        paymentMode,
        note: notes || `Loan disbursed (${loanNo})`,
      });
    }

    return NextResponse.json({ loan: created.toObject() }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create loan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
