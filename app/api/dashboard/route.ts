import { NextResponse } from "next/server";
import { calculateLateFee, type LateFeeConfig } from "@/lib/lateFee";
import { connectDB } from "@/lib/mongodb";
import { DepositAccount } from "@/models/DepositAccount";
import { Expense } from "@/models/Expense";
import { Loan } from "@/models/Loan";
import { Member } from "@/models/Member";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function GET() {
  try {
    await connectDB();

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;
    const monthStart = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), 1, 0, 0, 0)
    );
    const monthEnd = new Date(
      Date.UTC(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
    );
    const monthLabel = new Intl.DateTimeFormat("en-IN", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(monthStart);

    const settings = await getOrCreateSettings();

    // Financial year range
    const fyStartMonth = settings.financialYearStartMonth || 4;
    const fyStartYear =
      now.getMonth() + 1 >= fyStartMonth
        ? now.getFullYear()
        : now.getFullYear() - 1;
    const fyStart = new Date(Date.UTC(fyStartYear, fyStartMonth - 1, 1, 0, 0, 0));
    const fyEnd = new Date(
      Date.UTC(fyStartYear + 1, fyStartMonth - 1, 0, 23, 59, 59, 999)
    );
    const fyLabel = `FY ${fyStartYear}–${String((fyStartYear + 1) % 100).padStart(2, "0")}`;

    const [
      members,
      depositAccounts,
      loans,
      monthTxs,
      fyTxs,
      fyExpenses,
      recentActivity,
    ] = await Promise.all([
      Member.find({}, { status: 1, sharesCount: 1 }).lean(),
      DepositAccount.find({}).lean(),
      Loan.find({})
        .populate("memberId", "memberNo name")
        .lean(),
      Transaction.find({ date: { $gte: monthStart, $lte: monthEnd } })
        .select("category direction amount fineAmount")
        .lean(),
      Transaction.find({ date: { $gte: fyStart, $lte: fyEnd } })
        .select("category direction amount fineAmount accountId")
        .lean(),
      Expense.find({ date: { $gte: fyStart, $lte: fyEnd } }).lean(),
      Transaction.find({})
        .populate("memberId", "memberNo name")
        .sort({ date: -1, createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    // 1. Members & Share Capital
    let activeMembers = 0;
    let totalShares = 0;
    for (const m of members) {
      if (m.status === "ACTIVE") activeMembers += 1;
      totalShares += m.sharesCount || 0;
    }
    const totalShareCapital = round2(totalShares * settings.shareFaceValue);

    // 2. Deposits Breakdown
    let savingsTotal = 0;
    let activeSavingsCount = 0;
    let rdTotal = 0;
    let activeRdCount = 0;
    let fdTotal = 0;
    let activeFdCount = 0;

    const depositBalanceMap = new Map<string, number>();
    for (const acc of depositAccounts) {
      depositBalanceMap.set(String(acc._id), acc.balance || 0);
      if (acc.type === "SAVINGS") {
        savingsTotal += acc.balance || 0;
        if (acc.status === "ACTIVE") activeSavingsCount += 1;
      } else if (acc.type === "RD") {
        if (acc.status === "ACTIVE") {
          rdTotal += acc.balance || 0;
          activeRdCount += 1;
        }
      } else if (acc.type === "FD") {
        if (acc.status === "ACTIVE") {
          fdTotal += acc.balance || 0;
          activeFdCount += 1;
        }
      }
    }

    savingsTotal = round2(savingsTotal);
    rdTotal = round2(rdTotal);
    fdTotal = round2(fdTotal);
    const totalDeposits = round2(savingsTotal + rdTotal + fdTotal);

    // 3. Loans & Overdues
    const lateFeeConfig: LateFeeConfig = {
      monthlyDueDay: settings.monthlyDueDay,
      graceDays: settings.graceDays,
      lateFeeType: settings.lateFeeType,
      lateFeeAmount: settings.lateFeeAmount,
      lateFeeStartMonth: settings.lateFeeStartMonth,
    };

    let activeLoansCount = 0;
    let totalOutstanding = 0;
    let fyLoanInterest = 0;
    let fyLoanFees = 0;

    const overdueLoans: {
      _id: string;
      loanNo: string;
      borrowerName: string;
      borrowerNo: string;
      overdueEmis: number;
      outstandingPrincipal: number;
    }[] = [];

    for (const loan of loans) {
      const startT = new Date(loan.startDate).getTime();
      if (startT >= fyStart.getTime() && startT <= fyEnd.getTime()) {
        fyLoanFees += loan.processingFee || 0;
      }

      let overdueEmis = 0;
      for (const emi of loan.schedule) {
        if (emi.status === "PAID" && emi.paidDate) {
          const paidT = new Date(emi.paidDate).getTime();
          if (paidT >= fyStart.getTime() && paidT <= fyEnd.getTime()) {
            fyLoanInterest += emi.interestPaid || 0;
          }
        } else if (emi.status === "PENDING" && loan.status !== "CLOSED") {
          const check = calculateLateFee({
            forMonth: emi.month,
            paymentDate: now,
            dueAmount: emi.totalDue,
            config: lateFeeConfig,
          });
          if (check.isLate) overdueEmis += 1;
        }
      }

      if (loan.status !== "CLOSED") {
        activeLoansCount += 1;
        totalOutstanding += loan.outstandingPrincipal || 0;
        if (overdueEmis > 0) {
          const borrower = loan.memberId as unknown as {
            memberNo?: string;
            name?: string;
          } | null;
          overdueLoans.push({
            _id: String(loan._id),
            loanNo: loan.loanNo,
            borrowerName: borrower?.name ?? "Unknown",
            borrowerNo: borrower?.memberNo ?? "",
            overdueEmis,
            outstandingPrincipal: loan.outstandingPrincipal,
          });
        }
      }
    }

    totalOutstanding = round2(totalOutstanding);

    // 4. This Month's Collections
    let monthSavings = 0;
    let monthRd = 0;
    let monthEmi = 0;
    let monthFines = 0;

    for (const tx of monthTxs) {
      if (tx.category === "SAVINGS_DEPOSIT") monthSavings += tx.amount;
      else if (tx.category === "RD_INSTALLMENT") monthRd += tx.amount;
      else if (tx.category === "LOAN_EMI") monthEmi += tx.amount;
      if (tx.fineAmount && tx.fineAmount > 0) monthFines += tx.fineAmount;
    }

    monthSavings = round2(monthSavings);
    monthRd = round2(monthRd);
    monthEmi = round2(monthEmi);
    monthFines = round2(monthFines);
    const monthTotalCollected = round2(
      monthSavings + monthRd + monthEmi + monthFines
    );

    // 5. Financial Year P&L Snapshot
    let fyFines = 0;
    let fyJoiningFees = 0;
    let fyDepositInterest = 0;

    for (const tx of fyTxs) {
      if (tx.fineAmount && tx.fineAmount > 0) fyFines += tx.fineAmount;
      if (tx.category === "JOINING_FEE") fyJoiningFees += tx.amount;
      if (tx.category === "INTEREST" && tx.direction === "OUT") {
        fyDepositInterest += tx.amount;
      }
      if (
        (tx.category === "RD_MATURITY" || tx.category === "FD_MATURITY") &&
        tx.accountId
      ) {
        const principal = depositBalanceMap.get(String(tx.accountId)) ?? 0;
        if (tx.amount > principal) {
          fyDepositInterest += tx.amount - principal;
        }
      }
    }

    let fyMiscIncome = 0;
    let fyOpExpenses = 0;
    for (const entry of fyExpenses) {
      if (entry.entryType === "MISC_INCOME") fyMiscIncome += entry.amount;
      else fyOpExpenses += entry.amount;
    }

    const fyIncome = round2(
      fyLoanInterest + fyLoanFees + fyFines + fyJoiningFees + fyMiscIncome
    );
    const fyExpensesTotal = round2(fyDepositInterest + fyOpExpenses);
    const fyNetProfitLoss = round2(fyIncome - fyExpensesTotal);

    return NextResponse.json({
      societyName: settings.societyName,
      enableFdModule: settings.enableFdModule,
      members: {
        active: activeMembers,
        total: members.length,
        totalShares,
        totalShareCapital,
      },
      deposits: {
        totalDeposits,
        savingsTotal,
        activeSavingsCount,
        rdTotal,
        activeRdCount,
        fdTotal,
        activeFdCount,
      },
      loans: {
        activeLoansCount,
        totalOutstanding,
        overdueCount: overdueLoans.length,
        overdueLoans: overdueLoans.slice(0, 8),
      },
      thisMonth: {
        month: currentMonth,
        label: monthLabel,
        savings: monthSavings,
        rd: monthRd,
        emi: monthEmi,
        fines: monthFines,
        total: monthTotalCollected,
      },
      pnl: {
        fyLabel,
        income: fyIncome,
        expenses: fyExpensesTotal,
        netProfitLoss: fyNetProfitLoss,
      },
      recentActivity,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load overview.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
