import mongoose from "mongoose";
import { NextResponse } from "next/server";
import {
  addMonthsToDate,
  calculateFdMaturity,
  calculateRdMaturity,
} from "@/lib/depositMath";
import { connectDB } from "@/lib/mongodb";
import {
  DepositAccount,
  generateNextAccountNo,
} from "@/models/DepositAccount";
import { Member } from "@/models/Member";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDB();

    const [rdAccounts, fdAccounts, members, rdTxs, settings] =
      await Promise.all([
        DepositAccount.find({ type: "RD" })
          .populate("memberId", "memberNo name phone status")
          .sort({ accountNo: 1 })
          .lean(),
        DepositAccount.find({ type: "FD" })
          .populate("memberId", "memberNo name phone status")
          .sort({ accountNo: 1 })
          .lean(),
        Member.find({}, { memberNo: 1, name: 1, phone: 1, status: 1 })
          .sort({ memberNo: 1 })
          .lean(),
        Transaction.find({ category: "RD_INSTALLMENT" })
          .select("accountId amount fineAmount forMonth date")
          .lean(),
        getOrCreateSettings(),
      ]);

    const txStatsByAccount = new Map<
      string,
      { count: number; fines: number; paidMonths: string[] }
    >();

    for (const tx of rdTxs) {
      if (!tx.accountId) continue;
      const key = String(tx.accountId);
      const prev = txStatsByAccount.get(key) ?? {
        count: 0,
        fines: 0,
        paidMonths: [],
      };
      prev.count += 1;
      prev.fines += tx.fineAmount || 0;
      if (tx.forMonth) prev.paidMonths.push(tx.forMonth);
      txStatsByAccount.set(key, prev);
    }

    let activeRds = 0;
    let totalRdDeposited = 0;
    let totalRdProjectedMaturity = 0;

    const rds = rdAccounts.map((acc) => {
      const stats = txStatsByAccount.get(String(acc._id)) ?? {
        count: 0,
        fines: 0,
        paidMonths: [],
      };
      const maturity = calculateRdMaturity(
        acc.installmentAmount,
        acc.interestRate,
        acc.tenureMonths,
        settings.rdInterestMethod
      );
      if (acc.status === "ACTIVE") {
        activeRds += 1;
        totalRdProjectedMaturity += maturity.maturityAmount;
      }
      totalRdDeposited += acc.balance || 0;

      return {
        ...acc,
        recordedInstallments: stats.count,
        totalInstallmentsPaid: (acc.priorInstallmentsPaid || 0) + stats.count,
        totalFinesPaid: Math.round(stats.fines * 100) / 100,
        paidMonths: stats.paidMonths,
        projectedMaturity: maturity.maturityAmount,
        projectedInterest: maturity.interestEarned,
      };
    });

    let activeFds = 0;
    let totalFdPrincipal = 0;

    const fds = fdAccounts.map((acc) => {
      const maturity = calculateFdMaturity(
        acc.balance,
        acc.interestRate,
        acc.tenureMonths
      );
      if (acc.status === "ACTIVE") {
        activeFds += 1;
        totalFdPrincipal += acc.balance || 0;
      }
      return {
        ...acc,
        projectedMaturity: maturity.maturityAmount,
        projectedInterest: maturity.interestEarned,
      };
    });

    return NextResponse.json({
      rds,
      fds,
      members,
      summary: {
        activeRds,
        totalRds: rds.length,
        totalRdDeposited: Math.round(totalRdDeposited * 100) / 100,
        totalRdProjectedMaturity:
          Math.round(totalRdProjectedMaturity * 100) / 100,
        activeFds,
        totalFdPrincipal: Math.round(totalFdPrincipal * 100) / 100,
      },
      defaults: {
        defaultRdRate: settings.rdSchemes?.[0]?.interestRate ?? settings.defaultRdRate,
        defaultRdTenureMonths:
          settings.rdSchemes?.[0]?.tenureMonths ?? settings.defaultRdTenureMonths,
        rdInterestMethod: settings.rdInterestMethod ?? "SIMPLE",
        rdSchemes: settings.rdSchemes ?? [
          { tenureMonths: 12, interestRate: 10 },
          { tenureMonths: 24, interestRate: 11 },
        ],
        defaultFdRate: settings.defaultFdRate,
        enableFdModule: settings.enableFdModule,
      },
      lateFeeConfig: {
        monthlyDueDay: settings.monthlyDueDay,
        graceDays: settings.graceDays,
        lateFeeType: settings.lateFeeType,
        lateFeeAmount: settings.lateFeeAmount,
        lateFeeStartMonth: settings.lateFeeStartMonth,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load RDs.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = (await request.json()) as Record<string, unknown>;

    const type = body.type === "FD" ? "FD" : "RD";
    const memberId = typeof body.memberId === "string" ? body.memberId : "";
    if (!mongoose.Types.ObjectId.isValid(memberId)) {
      return NextResponse.json(
        { error: "Please select a valid member." },
        { status: 400 }
      );
    }

    const member = await Member.findById(memberId).lean();
    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const settings = await getOrCreateSettings();

    const tenureMonths = Math.round(
      Number(body.tenureMonths ?? settings.defaultRdTenureMonths)
    );
    if (!Number.isFinite(tenureMonths) || tenureMonths < 1 || tenureMonths > 240) {
      return NextResponse.json(
        { error: "Tenure must be between 1 and 240 months." },
        { status: 400 }
      );
    }

    const interestRate = Number(
      body.interestRate ??
        (type === "FD" ? settings.defaultFdRate : settings.defaultRdRate)
    );
    if (!Number.isFinite(interestRate) || interestRate < 0 || interestRate > 100) {
      return NextResponse.json(
        { error: "Interest rate must be between 0 and 100." },
        { status: 400 }
      );
    }

    const startDate = body.startDate ? new Date(String(body.startDate)) : new Date();
    const maturityDate = addMonthsToDate(startDate, tenureMonths);
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    if (type === "FD") {
      const principal = Number(body.principal ?? body.openingBalance ?? 0);
      if (!Number.isFinite(principal) || principal <= 0) {
        return NextResponse.json(
          { error: "FD principal amount must be greater than 0." },
          { status: 400 }
        );
      }

      const accountNo = await generateNextAccountNo("FD");
      const created = await DepositAccount.create({
        accountNo,
        memberId,
        type: "FD",
        openingBalance: Math.round(principal * 100) / 100,
        openingBalanceDate: startDate,
        balance: Math.round(principal * 100) / 100,
        interestRate,
        installmentAmount: 0,
        tenureMonths,
        priorInstallmentsPaid: 0,
        startDate,
        maturityDate,
        status: "ACTIVE",
        notes,
      });

      if (body.recordAsNewDeposit) {
        await Transaction.create({
          memberId,
          accountId: created._id,
          category: "FD_DEPOSIT",
          direction: "IN",
          amount: Math.round(principal * 100) / 100,
          fineAmount: 0,
          balanceAfter: created.balance,
          date: startDate,
          paymentMode: body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH",
          note: notes || `FD opened (${accountNo})`,
        });
      }

      return NextResponse.json({ account: created.toObject() }, { status: 201 });
    }

    // RD creation
    const installmentAmount = Number(body.installmentAmount ?? 0);
    if (!Number.isFinite(installmentAmount) || installmentAmount <= 0) {
      return NextResponse.json(
        { error: "Monthly RD installment must be greater than 0." },
        { status: 400 }
      );
    }

    const priorInstallmentsPaid = Math.max(
      0,
      Math.round(Number(body.priorInstallmentsPaid ?? 0))
    );
    const openingBalance =
      body.openingBalance !== undefined && body.openingBalance !== ""
        ? Number(body.openingBalance)
        : priorInstallmentsPaid * installmentAmount;

    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      return NextResponse.json(
        { error: "Already deposited amount must be 0 or greater." },
        { status: 400 }
      );
    }

    const autoConverted = tenureMonths === 12 && priorInstallmentsPaid >= 12;
    const scheme24 = settings.rdSchemes?.find((s) => s.tenureMonths === 24);
    const finalTenure = autoConverted ? 24 : tenureMonths;
    const finalRate = autoConverted ? (scheme24?.interestRate ?? 11) : interestRate;
    const finalMaturityDate = addMonthsToDate(startDate, finalTenure);

    const accountNo = await generateNextAccountNo("RD");
    const created = await DepositAccount.create({
      accountNo,
      memberId,
      type: "RD",
      openingBalance: Math.round(openingBalance * 100) / 100,
      openingBalanceDate: openingBalance > 0 ? startDate : null,
      balance: Math.round(openingBalance * 100) / 100,
      interestRate: finalRate,
      installmentAmount: Math.round(installmentAmount * 100) / 100,
      tenureMonths: finalTenure,
      priorInstallmentsPaid,
      startDate,
      maturityDate: finalMaturityDate,
      status: "ACTIVE",
      notes,
    });

    return NextResponse.json({ account: created.toObject() }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create RD.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
