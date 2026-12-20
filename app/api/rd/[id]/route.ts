import mongoose from "mongoose";
import { NextResponse } from "next/server";
import {
  addMonthsToDate,
  calculateRdMaturity,
  calculateRdPrematurePayout,
  generateRdMonths,
} from "@/lib/depositMath";
import { calculateLateFee, type LateFeeConfig } from "@/lib/lateFee";
import { connectDB } from "@/lib/mongodb";
import {
  DepositAccount,
  recalculateRdBalance,
  type DepositAccountStatus,
} from "@/models/DepositAccount";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction, type PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

const VALID_STATUSES: DepositAccountStatus[] = ["ACTIVE", "MATURED", "CLOSED"];

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid RD ID." }, { status: 400 });
    }

    await connectDB();
    const [account, txs, settings] = await Promise.all([
      DepositAccount.findById(id)
        .populate("memberId", "memberNo name phone")
        .lean(),
      Transaction.find({
        accountId: id,
        category: { $in: ["RD_INSTALLMENT", "RD_MATURITY", "FD_MATURITY"] },
      })
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      getOrCreateSettings(),
    ]);

    if (!account || (account.type !== "RD" && account.type !== "FD")) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const lateFeeConfig: LateFeeConfig = {
      monthlyDueDay: settings.monthlyDueDay,
      graceDays: settings.graceDays,
      lateFeeType: settings.lateFeeType,
      lateFeeAmount: settings.lateFeeAmount,
      lateFeeStartMonth: settings.lateFeeStartMonth,
    };

    const txByMonth = new Map<
      string,
      { _id: string; amount: number; fineAmount: number; date: Date; paymentMode: string }
    >();
    for (const tx of txs) {
      if (tx.category === "RD_INSTALLMENT" && tx.forMonth) {
        txByMonth.set(tx.forMonth, {
          _id: String(tx._id),
          amount: tx.amount,
          fineAmount: tx.fineAmount || 0,
          date: tx.date,
          paymentMode: tx.paymentMode,
        });
      }
    }

    const months =
      account.type === "RD"
        ? generateRdMonths(account.startDate, account.tenureMonths)
        : [];
    const today = new Date();
    const priorCount = account.priorInstallmentsPaid || 0;

    const schedule = months.map((month, index) => {
      const paidTx = txByMonth.get(month);
      if (paidTx) {
        return {
          installmentNo: index + 1,
          month,
          status: "PAID" as const,
          amountPaid: paidTx.amount,
          finePaid: paidTx.fineAmount,
          paidDate: paidTx.date,
          daysLate: 0,
          suggestedFine: 0,
          transactionId: paidTx._id,
        };
      }

      if (index < priorCount) {
        return {
          installmentNo: index + 1,
          month,
          status: "PRIOR" as const,
          amountPaid: account.installmentAmount,
          finePaid: 0,
          paidDate: null,
          daysLate: 0,
          suggestedFine: 0,
          transactionId: null,
        };
      }

      const check = calculateLateFee({
        forMonth: month,
        paymentDate: today,
        dueAmount: account.installmentAmount,
        config: lateFeeConfig,
      });

      return {
        installmentNo: index + 1,
        month,
        status: check.isLate ? ("LATE" as const) : ("PENDING" as const),
        amountPaid: 0,
        finePaid: 0,
        paidDate: null,
        daysLate: check.daysLate,
        suggestedFine: check.suggestedFine,
        transactionId: null,
      };
    });

    const maturity = calculateRdMaturity(
      account.installmentAmount,
      account.interestRate,
      account.tenureMonths,
      settings.rdInterestMethod
    );

    const scheme12 = settings.rdSchemes?.find((s) => s.tenureMonths === 12);
    const rate12 = scheme12?.interestRate ?? 10;
    const monthsPaid =
      (account.priorInstallmentsPaid || 0) +
      txs.filter((t) => t.category === "RD_INSTALLMENT").length;

    const prematurePayout = calculateRdPrematurePayout({
      totalDeposited: account.balance,
      installmentAmount: account.installmentAmount,
      monthsPaid,
      tenureMonths: account.tenureMonths,
      rate12,
      rateFull: account.interestRate,
      method: settings.rdInterestMethod ?? "SIMPLE",
    });

    return NextResponse.json({
      account,
      schedule,
      transactions: txs,
      maturity,
      prematurePayout,
      monthsPaid,
      lateFeeConfig,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load RD details.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid account ID." }, { status: 400 });
    }

    await connectDB();
    const account = await DepositAccount.findById(id);
    if (!account || (account.type !== "RD" && account.type !== "FD")) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const body = (await request.json()) as Record<string, unknown>;

    // Close / Mature payout flow
    if (body.action === "MATURE" || body.action === "CLOSE") {
      const payoutAmount = Number(body.payoutAmount ?? account.balance);
      if (!Number.isFinite(payoutAmount) || payoutAmount < 0) {
        return NextResponse.json(
          { error: "Payout amount must be 0 or greater." },
          { status: 400 }
        );
      }

      const date = body.date ? new Date(String(body.date)) : new Date();
      const paymentMode: PaymentMode =
        body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";
      const note =
        typeof body.note === "string" && body.note.trim()
          ? body.note.trim()
          : body.action === "MATURE"
          ? `${account.type} maturity payout (${account.accountNo})`
          : `${account.type} premature closure (${account.accountNo})`;

      account.status = body.action === "MATURE" ? "MATURED" : "CLOSED";
      await account.save();

      if (payoutAmount > 0) {
        await Transaction.create({
          memberId: account.memberId,
          accountId: account._id,
          category: account.type === "FD" ? "FD_MATURITY" : "RD_MATURITY",
          direction: "OUT",
          amount: Math.round(payoutAmount * 100) / 100,
          fineAmount: 0,
          balanceAfter: 0,
          date,
          paymentMode,
          note,
        });
      }

      return NextResponse.json({ account: account.toObject() });
    }

    // Standard edit (including opening balance / prior installments)
    if (body.openingBalance !== undefined) {
      const val = Number(body.openingBalance);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json(
          { error: "Already deposited amount must be 0 or greater." },
          { status: 400 }
        );
      }
      account.openingBalance = Math.round(val * 100) / 100;
    }

    if (body.priorInstallmentsPaid !== undefined) {
      const val = Math.round(Number(body.priorInstallmentsPaid));
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json(
          { error: "Prior installments paid must be 0 or greater." },
          { status: 400 }
        );
      }
      account.priorInstallmentsPaid = val;
    }

    if (body.installmentAmount !== undefined && account.type === "RD") {
      const val = Number(body.installmentAmount);
      if (!Number.isFinite(val) || val <= 0) {
        return NextResponse.json(
          { error: "Installment amount must be greater than 0." },
          { status: 400 }
        );
      }
      account.installmentAmount = Math.round(val * 100) / 100;
    }

    if (body.interestRate !== undefined) {
      const val = Number(body.interestRate);
      if (!Number.isFinite(val) || val < 0 || val > 100) {
        return NextResponse.json(
          { error: "Interest rate must be between 0 and 100." },
          { status: 400 }
        );
      }
      account.interestRate = val;
    }

    if (body.startDate) {
      const parsedStart = new Date(String(body.startDate));
      if (!Number.isNaN(parsedStart.getTime())) {
        account.startDate = parsedStart;
        account.maturityDate = addMonthsToDate(
          parsedStart,
          account.tenureMonths
        );
      }
    }

    if (body.tenureMonths !== undefined) {
      const val = Math.round(Number(body.tenureMonths));
      if (!Number.isFinite(val) || val < 1 || val > 240) {
        return NextResponse.json(
          { error: "Tenure must be between 1 and 240 months." },
          { status: 400 }
        );
      }
      account.tenureMonths = val;
      account.maturityDate = addMonthsToDate(account.startDate, val);
    }

    if (typeof body.status === "string") {
      const status = body.status.toUpperCase() as DepositAccountStatus;
      if (VALID_STATUSES.includes(status)) {
        account.status = status;
      }
    }

    if (typeof body.notes === "string") {
      account.notes = body.notes.trim();
    }

    await account.save();

    if (account.type === "RD") {
      await recalculateRdBalance(account._id);
    } else {
      account.balance = account.openingBalance;
      await account.save();
    }

    const updated = await DepositAccount.findById(account._id).lean();
    return NextResponse.json({ account: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update account.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid account ID." }, { status: 400 });
    }

    await connectDB();
    const deleted = await DepositAccount.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    await Transaction.deleteMany({ accountId: id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete account.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
