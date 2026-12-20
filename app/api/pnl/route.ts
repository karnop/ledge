import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { DepositAccount } from "@/models/DepositAccount";
import { Expense } from "@/models/Expense";
import { Loan } from "@/models/Loan";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getDateRange(
  period: string,
  monthParam: string,
  fyStartMonth: number
): { start: Date | null; end: Date | null; label: string } {
  const now = new Date();

  if (period === "ALL") {
    return { start: null, end: null, label: "All Time" };
  }

  if (period === "MONTH") {
    const match = /^(\d{4})-(\d{2})$/.exec(monthParam);
    const year = match ? Number(match[1]) : now.getFullYear();
    const monthIndex = match ? Number(match[2]) - 1 : now.getMonth();
    const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59, 999));
    const label = new Intl.DateTimeFormat("en-IN", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(start);
    return { start, end, label };
  }

  // Default: Current Financial Year
  const currentMonth = now.getMonth() + 1; // 1-12
  const startYear =
    currentMonth >= fyStartMonth ? now.getFullYear() : now.getFullYear() - 1;
  const start = new Date(Date.UTC(startYear, fyStartMonth - 1, 1, 0, 0, 0));
  const end = new Date(
    Date.UTC(startYear + 1, fyStartMonth - 1, 0, 23, 59, 59, 999)
  );
  const label = `FY ${startYear}–${String((startYear + 1) % 100).padStart(2, "0")}`;
  return { start, end, label };
}

function inRange(date: Date | null | undefined, start: Date | null, end: Date | null): boolean {
  if (!start || !end) return true;
  if (!date) return false;
  const t = new Date(date).getTime();
  return t >= start.getTime() && t <= end.getTime();
}

export async function GET(request: Request) {
  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const period = (searchParams.get("period") || "FY").toUpperCase();
    const monthParam = searchParams.get("month") || "";

    const settings = await getOrCreateSettings();
    const { start, end, label } = getDateRange(
      period,
      monthParam,
      settings.financialYearStartMonth
    );

    const dateQuery = start && end ? { date: { $gte: start, $lte: end } } : {};

    const [loans, txs, depositAccounts, entries] = await Promise.all([
      Loan.find({}).select("processingFee startDate schedule").lean(),
      Transaction.find(dateQuery)
        .select("category direction amount fineAmount accountId date")
        .lean(),
      DepositAccount.find({ type: { $in: ["RD", "FD"] } })
        .select("_id balance")
        .lean(),
      Expense.find(dateQuery).sort({ date: -1, createdAt: -1 }).lean(),
    ]);

    // 1. Loan Interest Earned & Loan Processing Fees
    let loanInterestEarned = 0;
    let loanProcessingFees = 0;
    for (const loan of loans) {
      if (inRange(loan.startDate, start, end)) {
        loanProcessingFees += loan.processingFee || 0;
      }
      for (const emi of loan.schedule) {
        if (emi.status === "PAID" && inRange(emi.paidDate, start, end)) {
          loanInterestEarned += emi.interestPaid || 0;
        }
      }
    }

    // 2. Fines, Joining Fees, Deposit Interest Paid
    const depositBalanceMap = new Map<string, number>();
    for (const acc of depositAccounts) {
      depositBalanceMap.set(String(acc._id), acc.balance || 0);
    }

    let lateFinesCollected = 0;
    let joiningFees = 0;
    let depositInterestPaid = 0;

    for (const tx of txs) {
      if (tx.fineAmount && tx.fineAmount > 0) {
        lateFinesCollected += tx.fineAmount;
      }
      if (tx.category === "JOINING_FEE") {
        joiningFees += tx.amount;
      }
      if (tx.category === "INTEREST" && tx.direction === "OUT") {
        depositInterestPaid += tx.amount;
      }
      if (
        (tx.category === "RD_MATURITY" || tx.category === "FD_MATURITY") &&
        tx.accountId
      ) {
        const principalDeposited =
          depositBalanceMap.get(String(tx.accountId)) ?? 0;
        if (tx.amount > principalDeposited) {
          depositInterestPaid += tx.amount - principalDeposited;
        }
      }
    }

    // 3. Operational Expenses & Misc Income
    let miscIncome = 0;
    let operationalExpenses = 0;
    const expenseByCategoryMap = new Map<string, number>();

    for (const entry of entries) {
      if (entry.entryType === "MISC_INCOME") {
        miscIncome += entry.amount;
      } else {
        operationalExpenses += entry.amount;
        expenseByCategoryMap.set(
          entry.category,
          round2((expenseByCategoryMap.get(entry.category) ?? 0) + entry.amount)
        );
      }
    }

    loanInterestEarned = round2(loanInterestEarned);
    lateFinesCollected = round2(lateFinesCollected);
    loanProcessingFees = round2(loanProcessingFees);
    joiningFees = round2(joiningFees);
    miscIncome = round2(miscIncome);
    depositInterestPaid = round2(depositInterestPaid);
    operationalExpenses = round2(operationalExpenses);

    const totalIncome = round2(
      loanInterestEarned +
        lateFinesCollected +
        loanProcessingFees +
        joiningFees +
        miscIncome
    );
    const totalExpenses = round2(depositInterestPaid + operationalExpenses);
    const netProfitLoss = round2(totalIncome - totalExpenses);

    const expensesByCategory = Array.from(expenseByCategoryMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    return NextResponse.json({
      period,
      periodLabel: label,
      income: {
        loanInterestEarned,
        lateFinesCollected,
        loanProcessingFees,
        joiningFees,
        miscIncome,
        totalIncome,
      },
      expenses: {
        depositInterestPaid,
        operationalExpenses,
        expensesByCategory,
        totalExpenses,
      },
      netProfitLoss,
      entries,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to calculate Profit & Loss.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
