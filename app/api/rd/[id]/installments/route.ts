import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { DepositAccount, recalculateRdBalance } from "@/models/DepositAccount";
import { Transaction, type PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid RD ID." }, { status: 400 });
    }

    await connectDB();
    const account = await DepositAccount.findById(id);
    if (!account || account.type !== "RD") {
      return NextResponse.json(
        { error: "RD account not found." },
        { status: 404 }
      );
    }

    if (account.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Cannot record installments on a closed or matured RD." },
        { status: 400 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const amount = Number(body.amount ?? account.installmentAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Installment amount must be greater than 0." },
        { status: 400 }
      );
    }

    const fineAmount = Number(body.fineAmount ?? 0);
    if (!Number.isFinite(fineAmount) || fineAmount < 0) {
      return NextResponse.json(
        { error: "Fine amount must be 0 or greater." },
        { status: 400 }
      );
    }

    const forMonth =
      typeof body.forMonth === "string" && /^\d{4}-\d{2}$/.test(body.forMonth)
        ? body.forMonth
        : undefined;
    const date = body.date ? new Date(String(body.date)) : new Date();
    const paymentMode: PaymentMode =
      body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";
    const note = typeof body.note === "string" ? body.note.trim() : "";

    const tx = await Transaction.create({
      memberId: account.memberId,
      accountId: account._id,
      category: "RD_INSTALLMENT",
      direction: "IN",
      amount: Math.round(amount * 100) / 100,
      fineAmount: Math.round(fineAmount * 100) / 100,
      forMonth,
      date,
      paymentMode,
      note:
        note ||
        (forMonth
          ? `RD installment (${account.accountNo} · ${forMonth})`
          : `RD installment (${account.accountNo})`),
    });

    const newBalance = await recalculateRdBalance(account._id);
    tx.balanceAfter = newBalance;
    await tx.save();

    return NextResponse.json(
      { transaction: tx.toObject(), balance: newBalance },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to record installment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
