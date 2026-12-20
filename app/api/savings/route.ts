import mongoose from "mongoose";
import { NextResponse } from "next/server";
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

    const [accounts, members, recentTransactions, settings] = await Promise.all([
      DepositAccount.find({ type: "SAVINGS" })
        .populate("memberId", "memberNo name phone status")
        .sort({ accountNo: 1 })
        .lean(),
      Member.find({}, { memberNo: 1, name: 1, phone: 1, status: 1 })
        .sort({ memberNo: 1 })
        .lean(),
      Transaction.find({
        category: { $in: ["SAVINGS_DEPOSIT", "SAVINGS_WITHDRAWAL"] },
      })
        .populate("memberId", "memberNo name")
        .populate("accountId", "accountNo")
        .sort({ date: -1, createdAt: -1 })
        .limit(50)
        .lean(),
      getOrCreateSettings(),
    ]);

    const existingMemberIds = new Set(
      accounts.map((a) => {
        const m = a.memberId as unknown as { _id?: mongoose.Types.ObjectId } | mongoose.Types.ObjectId;
        return typeof m === "object" && m && "_id" in m
          ? String(m._id)
          : String(m);
      })
    );

    const membersWithoutAccount = members.filter(
      (m) => !existingMemberIds.has(String(m._id))
    );

    let totalOpeningBalance = 0;
    let totalCurrentBalance = 0;
    let activeAccounts = 0;

    for (const acc of accounts) {
      totalOpeningBalance += acc.openingBalance || 0;
      totalCurrentBalance += acc.balance || 0;
      if (acc.status === "ACTIVE") activeAccounts++;
    }

    return NextResponse.json({
      accounts,
      membersWithoutAccount,
      recentTransactions,
      summary: {
        totalAccounts: accounts.length,
        activeAccounts,
        totalOpeningBalance: Math.round(totalOpeningBalance * 100) / 100,
        totalCurrentBalance: Math.round(totalCurrentBalance * 100) / 100,
      },
      defaults: {
        defaultSavingsRate: settings.defaultSavingsRate,
        defaultMonthlySavings: settings.defaultMonthlySavings,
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
      error instanceof Error ? error.message : "Failed to load savings.";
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
        { error: "Please select a valid member." },
        { status: 400 }
      );
    }

    const member = await Member.findById(memberId).lean();
    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const existing = await DepositAccount.findOne({
      memberId,
      type: "SAVINGS",
    }).lean();
    if (existing) {
      return NextResponse.json(
        {
          error: `${member.name} already has a Savings account (${existing.accountNo}).`,
        },
        { status: 409 }
      );
    }

    const openingBalance = Number(body.openingBalance ?? 0);
    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      return NextResponse.json(
        { error: "Opening balance must be 0 or greater." },
        { status: 400 }
      );
    }

    const settings = await getOrCreateSettings();
    const interestRate =
      body.interestRate !== undefined && body.interestRate !== ""
        ? Number(body.interestRate)
        : settings.defaultSavingsRate;

    if (!Number.isFinite(interestRate) || interestRate < 0 || interestRate > 100) {
      return NextResponse.json(
        { error: "Interest rate must be between 0 and 100." },
        { status: 400 }
      );
    }

    const accountNo = await generateNextAccountNo("SAVINGS");
    const openingBalanceDate = body.openingBalanceDate
      ? new Date(String(body.openingBalanceDate))
      : new Date();

    const created = await DepositAccount.create({
      accountNo,
      memberId,
      type: "SAVINGS",
      openingBalance: Math.round(openingBalance * 100) / 100,
      openingBalanceDate,
      balance: Math.round(openingBalance * 100) / 100,
      interestRate,
      startDate: openingBalanceDate,
      status: "ACTIVE",
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
    });

    return NextResponse.json({ account: created.toObject() }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to open savings account.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
