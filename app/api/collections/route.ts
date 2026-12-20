import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { generateRdMonths } from "@/lib/depositMath";
import {
  calculateLateFee,
  calculateLoanLateFee,
  type LateFeeConfig,
} from "@/lib/lateFee";
import { connectDB } from "@/lib/mongodb";
import {
  DepositAccount,
  recalculateRdBalance,
  recalculateSavingsBalance,
} from "@/models/DepositAccount";
import { Loan, type ILoan } from "@/models/Loan";
import { Member } from "@/models/Member";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction, type PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function currentMonthString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function recalculateLoanTotals(loan: ILoan) {
  let principalSettled = 0;
  let interestCollected = 0;
  let finesCollected = 0;

  for (const row of loan.schedule) {
    if (row.status === "PRIOR") {
      principalSettled += row.principalPaid || row.principalDue || 0;
    } else if (row.status === "PAID") {
      principalSettled += row.principalPaid || 0;
      interestCollected += row.interestPaid || 0;
      finesCollected += row.finePaid || 0;
    }
  }

  loan.outstandingPrincipal = Math.max(
    0,
    round2((loan.principalAmount || 0) - principalSettled)
  );
  loan.totalInterestPaid = round2(interestCollected);
  loan.totalFinesPaid = round2(finesCollected);

  if (loan.outstandingPrincipal <= 0) {
    loan.outstandingPrincipal = 0;
    loan.status = "CLOSED";
    return;
  }

  loan.status = "ACTIVE";
}

export async function GET(request: Request) {
  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const monthParam = searchParams.get("month")?.trim() || "";
    const month = /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : currentMonthString();

    const [settings, members, depositAccounts, loans, monthTxs] =
      await Promise.all([
        getOrCreateSettings(),
        Member.find({ status: "ACTIVE" })
          .select("memberNo name phone")
          .sort({ memberNo: 1 })
          .lean(),
        DepositAccount.find({
          type: { $in: ["SAVINGS", "RD"] },
          status: "ACTIVE",
        }).lean(),
        Loan.find({ status: { $ne: "CLOSED" } }).lean(),
        Transaction.find({
          category: { $in: ["SAVINGS_DEPOSIT", "RD_INSTALLMENT"] },
          forMonth: month,
        }).lean(),
      ]);

    const lateFeeConfig: LateFeeConfig = {
      monthlyDueDay: settings.monthlyDueDay,
      graceDays: settings.graceDays,
      lateFeeType: settings.lateFeeType,
      lateFeeAmount: settings.lateFeeAmount,
      loanLateFeePercent: settings.loanLateFeePercent ?? 0.25,
      lateFeeStartMonth: settings.lateFeeStartMonth,
    };

    const today = new Date();
    const monthCheck = calculateLateFee({
      forMonth: month,
      paymentDate: today,
      dueAmount: settings.defaultMonthlySavings,
      config: lateFeeConfig,
    });

    // Index transactions by accountId
    const txByAccount = new Map<
      string,
      { paidAmount: number; finePaid: number; paidDate: Date }
    >();
    for (const tx of monthTxs) {
      if (!tx.accountId) continue;
      const key = String(tx.accountId);
      const prev = txByAccount.get(key);
      if (prev) {
        prev.paidAmount = round2(prev.paidAmount + tx.amount);
        prev.finePaid = round2(prev.finePaid + (tx.fineAmount || 0));
        if (tx.date > prev.paidDate) prev.paidDate = tx.date;
      } else {
        txByAccount.set(key, {
          paidAmount: tx.amount,
          finePaid: tx.fineAmount || 0,
          paidDate: tx.date,
        });
      }
    }

    // Group accounts and loans by memberId
    const savingsByMember = new Map<string, (typeof depositAccounts)[number]>();
    const rdsByMember = new Map<string, (typeof depositAccounts)[number][]>();
    for (const acc of depositAccounts) {
      const mKey = String(acc.memberId);
      if (acc.type === "SAVINGS") {
        savingsByMember.set(mKey, acc);
      } else if (acc.type === "RD") {
        const list = rdsByMember.get(mKey) ?? [];
        list.push(acc);
        rdsByMember.set(mKey, list);
      }
    }

    const loansByMember = new Map<string, (typeof loans)[number][]>();
    for (const loan of loans) {
      const mKey = String(loan.memberId);
      const list = loansByMember.get(mKey) ?? [];
      list.push(loan);
      loansByMember.set(mKey, list);
    }

    let paidCount = 0;
    let partialCount = 0;
    let pendingCount = 0;
    let lateCount = 0;
    let totalCollected = 0;
    let totalFinesCollected = 0;
    let totalRemaining = 0;

    const rows = members.map((m) => {
      const mKey = String(m._id);

      // 1. Savings item
      const sbAcc = savingsByMember.get(mKey);
      let savings = null;
      if (sbAcc) {
        const paid = txByAccount.get(String(sbAcc._id));
        const sbDue = settings.defaultMonthlySavings;
        if (paid && paid.paidAmount + 0.01 >= sbDue) {
          savings = {
            accountId: String(sbAcc._id),
            accountNo: sbAcc.accountNo,
            dueAmount: sbDue,
            remainingAmount: 0,
            paidAmount: paid.paidAmount,
            finePaid: paid.finePaid,
            status: "PAID" as const,
            suggestedFine: 0,
            daysLate: 0,
          };
        } else {
          const paidSoFar = paid ? paid.paidAmount : 0;
          const remaining = Math.max(0, round2(sbDue - paidSoFar));
          const check = calculateLateFee({
            forMonth: month,
            paymentDate: today,
            dueAmount: remaining,
            config: lateFeeConfig,
          });
          savings = {
            accountId: String(sbAcc._id),
            accountNo: sbAcc.accountNo,
            dueAmount: sbDue,
            remainingAmount: remaining,
            paidAmount: paidSoFar,
            finePaid: paid ? paid.finePaid : 0,
            status:
              paidSoFar > 0
                ? ("PARTIAL" as const)
                : check.isLate
                ? ("LATE" as const)
                : ("PENDING" as const),
            suggestedFine: check.suggestedFine,
            daysLate: check.daysLate,
          };
        }
      }

      // 2. Active RD items due in this month
      const memberRds = rdsByMember.get(mKey) ?? [];
      const rds = [];
      for (const rd of memberRds) {
        const months = generateRdMonths(rd.startDate, rd.tenureMonths);
        const idx = months.indexOf(month);
        if (idx === -1) continue; // RD does not cover this month

        const paid = txByAccount.get(String(rd._id));
        if (paid && paid.paidAmount + 0.01 >= rd.installmentAmount) {
          rds.push({
            accountId: String(rd._id),
            accountNo: rd.accountNo,
            dueAmount: rd.installmentAmount,
            remainingAmount: 0,
            paidAmount: paid.paidAmount,
            finePaid: paid.finePaid,
            status: "PAID" as const,
            suggestedFine: 0,
            daysLate: 0,
          });
        } else if (!paid && idx < (rd.priorInstallmentsPaid || 0)) {
          rds.push({
            accountId: String(rd._id),
            accountNo: rd.accountNo,
            dueAmount: rd.installmentAmount,
            remainingAmount: 0,
            paidAmount: rd.installmentAmount,
            finePaid: 0,
            status: "PRIOR" as const,
            suggestedFine: 0,
            daysLate: 0,
          });
        } else {
          const paidSoFar = paid ? paid.paidAmount : 0;
          const remaining = Math.max(
            0,
            round2(rd.installmentAmount - paidSoFar)
          );
          const check = calculateLateFee({
            forMonth: month,
            paymentDate: today,
            dueAmount: remaining,
            config: lateFeeConfig,
          });
          rds.push({
            accountId: String(rd._id),
            accountNo: rd.accountNo,
            dueAmount: rd.installmentAmount,
            remainingAmount: remaining,
            paidAmount: paidSoFar,
            finePaid: paid ? paid.finePaid : 0,
            status:
              paidSoFar > 0
                ? ("PARTIAL" as const)
                : check.isLate
                ? ("LATE" as const)
                : ("PENDING" as const),
            suggestedFine: check.suggestedFine,
            daysLate: check.daysLate,
          });
        }
      }

      // 3. Active Loan EMIs due in this month
      const memberLoans = loansByMember.get(mKey) ?? [];
      const loanEmis = [];
      for (const loan of memberLoans) {
        const emi = loan.schedule.find((s) => s.month === month);
        if (!emi) continue;

        if (emi.status === "PAID" || emi.status === "PRIOR") {
          loanEmis.push({
            loanId: String(loan._id),
            loanNo: loan.loanNo,
            emiNo: emi.emiNo,
            outstandingPrincipal: loan.outstandingPrincipal,
            principalDue: emi.principalDue,
            interestDue: emi.interestDue,
            totalDue: emi.totalDue,
            paidAmount:
              emi.status === "PAID"
                ? round2((emi.principalPaid || 0) + (emi.interestPaid || 0))
                : emi.totalDue,
            finePaid: emi.finePaid || 0,
            status: emi.status,
            suggestedFine: 0,
            daysLate: 0,
          });
        } else {
          const check = calculateLoanLateFee({
            forMonth: month,
            paymentDate: today,
            remainingPrincipal: loan.outstandingPrincipal,
            config: lateFeeConfig,
          });
          loanEmis.push({
            loanId: String(loan._id),
            loanNo: loan.loanNo,
            emiNo: emi.emiNo,
            outstandingPrincipal: loan.outstandingPrincipal,
            principalDue: emi.principalDue,
            interestDue: emi.interestDue,
            totalDue: emi.totalDue,
            paidAmount: 0,
            finePaid: 0,
            status: check.isLate ? ("LATE" as const) : ("PENDING" as const),
            suggestedFine: check.suggestedFine,
            daysLate: check.daysLate,
          });
        }
      }

      // Compute member-level status & totals
      const allItems = [
        ...(savings
          ? [
              {
                status: savings.status,
                remaining: savings.remainingAmount,
                paid: savings.paidAmount,
                fine: savings.finePaid,
              },
            ]
          : []),
        ...rds.map((r) => ({
          status: r.status,
          remaining: r.remainingAmount,
          paid: r.paidAmount,
          fine: r.finePaid,
        })),
        ...loanEmis.map((l) => ({
          status: l.status,
          remaining:
            l.status === "PENDING" || l.status === "LATE" ? l.totalDue : 0,
          paid: l.paidAmount,
          fine: l.finePaid,
        })),
      ];

      let status: "NONE" | "PAID" | "PARTIAL" | "PENDING" | "LATE" = "NONE";
      if (allItems.length > 0) {
        const settled = allItems.filter(
          (i) => i.status === "PAID" || i.status === "PRIOR"
        ).length;
        const anyPartial = allItems.some((i) => i.status === "PARTIAL");
        const anyLate = allItems.some((i) => i.status === "LATE");

        if (settled === allItems.length) {
          status = "PAID";
          paidCount += 1;
        } else if (settled > 0 || anyPartial) {
          status = "PARTIAL";
          partialCount += 1;
        } else if (anyLate) {
          status = "LATE";
          lateCount += 1;
        } else {
          status = "PENDING";
          pendingCount += 1;
        }
      }

      const memberCollected = round2(
        allItems.reduce(
          (s, i) => s + (i.status === "PAID" || i.status === "PARTIAL" ? i.paid : 0),
          0
        )
      );
      const memberFines = round2(allItems.reduce((s, i) => s + i.fine, 0));
      const memberRemaining = round2(
        allItems.reduce((s, i) => s + i.remaining, 0)
      );

      totalCollected = round2(totalCollected + memberCollected);
      totalFinesCollected = round2(totalFinesCollected + memberFines);
      totalRemaining = round2(totalRemaining + memberRemaining);

      return {
        member: {
          _id: mKey,
          memberNo: m.memberNo,
          name: m.name,
          phone: m.phone,
        },
        savings,
        rds,
        loanEmis,
        status,
        memberCollected,
        memberFines,
        memberRemaining,
      };
    });

    return NextResponse.json({
      month,
      dueDate: monthCheck.dueDate,
      cutoffDate: monthCheck.cutoffDate,
      beforeStart: monthCheck.beforeStart,
      lateFeeStartMonth: settings.lateFeeStartMonth,
      lateFeeConfig,
      summary: {
        totalMembers: rows.filter((r) => r.status !== "NONE").length,
        paidCount,
        partialCount,
        pendingCount,
        lateCount,
        totalCollected,
        totalFinesCollected,
        totalRemaining,
      },
      rows,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to load monthly collection sheet.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/* ---------- Combined Multi-Item Collection POST ---------- */

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = (await request.json()) as {
      month?: string;
      date?: string;
      paymentMode?: PaymentMode;
      note?: string;
      savings?: { accountId: string; amount: number; fineAmount?: number };
      rds?: { accountId: string; amount: number; fineAmount?: number }[];
      loans?: {
        loanId: string;
        emiNo: number;
        principalPaid: number;
        interestPaid: number;
        fineAmount?: number;
      }[];
    };

    const month =
      typeof body.month === "string" && /^\d{4}-\d{2}$/.test(body.month)
        ? body.month
        : currentMonthString();
    const date = body.date ? new Date(body.date) : new Date();
    const paymentMode: PaymentMode =
      body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";
    const note = typeof body.note === "string" ? body.note.trim() : "";

    let recordedCount = 0;

    // 1. Savings Deposit
    if (body.savings && mongoose.Types.ObjectId.isValid(body.savings.accountId)) {
      const amount = round2(Number(body.savings.amount));
      const fineAmount = round2(Math.max(0, Number(body.savings.fineAmount ?? 0)));
      if (amount > 0) {
        const acc = await DepositAccount.findById(body.savings.accountId);
        if (acc && acc.type === "SAVINGS" && acc.status === "ACTIVE") {
          const tx = await Transaction.create({
            memberId: acc.memberId,
            accountId: acc._id,
            category: "SAVINGS_DEPOSIT",
            direction: "IN",
            amount,
            fineAmount,
            forMonth: month,
            date,
            paymentMode,
            note: note || `Savings deposit (${month})`,
          });
          const newBal = await recalculateSavingsBalance(acc._id);
          tx.balanceAfter = newBal;
          await tx.save();
          recordedCount += 1;
        }
      }
    }

    // 2. RD Installments
    if (Array.isArray(body.rds)) {
      for (const item of body.rds) {
        if (!mongoose.Types.ObjectId.isValid(item.accountId)) continue;
        const amount = round2(Number(item.amount));
        const fineAmount = round2(Math.max(0, Number(item.fineAmount ?? 0)));
        if (amount <= 0) continue;

        const acc = await DepositAccount.findById(item.accountId);
        if (acc && acc.type === "RD" && acc.status === "ACTIVE") {
          const tx = await Transaction.create({
            memberId: acc.memberId,
            accountId: acc._id,
            category: "RD_INSTALLMENT",
            direction: "IN",
            amount,
            fineAmount,
            forMonth: month,
            date,
            paymentMode,
            note: note || `RD installment (${acc.accountNo} · ${month})`,
          });
          const newBal = await recalculateRdBalance(acc._id);
          tx.balanceAfter = newBal;
          await tx.save();
          recordedCount += 1;
        }
      }
    }

    // 3. Loan EMIs
    if (Array.isArray(body.loans)) {
      for (const item of body.loans) {
        if (!mongoose.Types.ObjectId.isValid(item.loanId)) continue;
        const loan = await Loan.findById(item.loanId);
        if (!loan || loan.status === "CLOSED") continue;

        const emiRow = loan.schedule.find((s) => s.emiNo === Math.round(item.emiNo));
        if (!emiRow || emiRow.status !== "PENDING") continue;

        const principalPaid = Math.min(
          round2(Math.max(0, Number(item.principalPaid))),
          loan.outstandingPrincipal
        );
        const interestPaid = round2(Math.max(0, Number(item.interestPaid)));
        const finePaid = round2(Math.max(0, Number(item.fineAmount ?? 0)));

        if (principalPaid + interestPaid <= 0) continue;

        emiRow.principalPaid = principalPaid;
        emiRow.interestPaid = interestPaid;
        emiRow.finePaid = finePaid;
        emiRow.amountPaid = round2(principalPaid + interestPaid + finePaid);
        emiRow.paidDate = date;
        emiRow.paymentMode = paymentMode;
        emiRow.status = "PAID";

        recalculateLoanTotals(loan);
        await loan.save();

        await Transaction.create({
          memberId: loan.memberId,
          loanId: loan._id,
          category: "LOAN_EMI",
          direction: "IN",
          amount: round2(principalPaid + interestPaid),
          fineAmount: finePaid,
          balanceAfter: loan.outstandingPrincipal,
          forMonth: emiRow.month,
          date,
          paymentMode,
          note:
            note ||
            `EMI #${emiRow.emiNo} (${loan.loanNo} · P: ₹${principalPaid}, I: ₹${interestPaid})`,
        });
        recordedCount += 1;
      }
    }

    if (recordedCount === 0) {
      return NextResponse.json(
        { error: "Please select at least one valid item to collect." },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, recordedCount }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save collection.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
