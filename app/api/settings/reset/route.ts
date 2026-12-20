import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { DepositAccount } from "@/models/DepositAccount";
import { Expense } from "@/models/Expense";
import { Loan } from "@/models/Loan";
import { Member } from "@/models/Member";
import { DEFAULT_SETTINGS, Settings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = (await request.json()) as {
      confirmText?: unknown;
      includeSettings?: unknown;
    };

    if (body.confirmText !== "RESET") {
      return NextResponse.json(
        { error: 'Please type "RESET" to confirm.' },
        { status: 400 }
      );
    }

    const includeSettings = Boolean(body.includeSettings);

    await Promise.all([
      Member.deleteMany({}),
      DepositAccount.deleteMany({}),
      Transaction.deleteMany({}),
      Loan.deleteMany({}),
      Expense.deleteMany({}),
    ]);

    if (includeSettings) {
      await Settings.deleteMany({});
      await Settings.create(DEFAULT_SETTINGS);
    }

    return NextResponse.json({ ok: true, includeSettings });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to reset society data.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
