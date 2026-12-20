import { NextResponse } from "next/server";
import { calculateLateFee, type LateFeeConfig } from "@/lib/lateFee";
import { connectDB } from "@/lib/mongodb";
import { DepositAccount } from "@/models/DepositAccount";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

function currentMonthString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export async function GET(request: Request) {
  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const monthParam = searchParams.get("month")?.trim() || "";
    const month = /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : currentMonthString();

    const [settings, accounts, monthDeposits] = await Promise.all([
      getOrCreateSettings(),
      DepositAccount.find({ type: "SAVINGS", status: "ACTIVE" })
        .populate("memberId", "memberNo name phone status")
        .sort({ accountNo: 1 })
        .lean(),
      Transaction.find({
        category: "SAVINGS_DEPOSIT",
        forMonth: month,
      })
        .sort({ date: -1 })
        .lean(),
    ]);

    const lateFeeConfig: LateFeeConfig = {
      monthlyDueDay: settings.monthlyDueDay,
      graceDays: settings.graceDays,
      lateFeeType: settings.lateFeeType,
      lateFeeAmount: settings.lateFeeAmount,
      lateFeeStartMonth: settings.lateFeeStartMonth,
    };

    const depositsByAccount = new Map<
      string,
      { paidAmount: number; finePaid: number; paidDate: Date; count: number }
    >();

    for (const tx of monthDeposits) {
      if (!tx.accountId) continue;
      const key = String(tx.accountId);
      const prev = depositsByAccount.get(key);
      if (prev) {
        prev.paidAmount += tx.amount;
        prev.finePaid += tx.fineAmount || 0;
        prev.count += 1;
        if (tx.date > prev.paidDate) prev.paidDate = tx.date;
      } else {
        depositsByAccount.set(key, {
          paidAmount: tx.amount,
          finePaid: tx.fineAmount || 0,
          paidDate: tx.date,
          count: 1,
        });
      }
    }

    const today = new Date();
    const todayCheck = calculateLateFee({
      forMonth: month,
      paymentDate: today,
      dueAmount: settings.defaultMonthlySavings,
      config: lateFeeConfig,
    });

    let paidCount = 0;
    let pendingCount = 0;
    let lateCount = 0;
    let totalCollected = 0;
    let totalFinesCollected = 0;

    const rows = accounts.map((acc) => {
      const key = String(acc._id);
      const paidInfo = depositsByAccount.get(key);

      if (paidInfo) {
        paidCount += 1;
        totalCollected += paidInfo.paidAmount;
        totalFinesCollected += paidInfo.finePaid;
        return {
          accountId: key,
          accountNo: acc.accountNo,
          balance: acc.balance,
          member: acc.memberId,
          status: "PAID" as const,
          paidAmount: Math.round(paidInfo.paidAmount * 100) / 100,
          finePaid: Math.round(paidInfo.finePaid * 100) / 100,
          paidDate: paidInfo.paidDate,
          daysLate: 0,
          suggestedFine: 0,
        };
      }

      if (todayCheck.isLate) {
        lateCount += 1;
      } else {
        pendingCount += 1;
      }

      return {
        accountId: key,
        accountNo: acc.accountNo,
        balance: acc.balance,
        member: acc.memberId,
        status: todayCheck.isLate ? ("LATE" as const) : ("PENDING" as const),
        paidAmount: 0,
        finePaid: 0,
        paidDate: null,
        daysLate: todayCheck.daysLate,
        suggestedFine: todayCheck.suggestedFine,
      };
    });

    return NextResponse.json({
      month,
      dueDate: todayCheck.dueDate,
      cutoffDate: todayCheck.cutoffDate,
      beforeStart: todayCheck.beforeStart,
      lateFeeStartMonth: settings.lateFeeStartMonth,
      lateFeeConfig,
      summary: {
        totalAccounts: accounts.length,
        paidCount,
        pendingCount,
        lateCount,
        totalCollected: Math.round(totalCollected * 100) / 100,
        totalFinesCollected: Math.round(totalFinesCollected * 100) / 100,
      },
      rows,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to load monthly tracker.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
