import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  DepositAccount,
  recalculateSavingsBalance,
} from "@/models/DepositAccount";
import { Transaction, type PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid account ID." },
        { status: 400 }
      );
    }

    await connectDB();
    const account = await DepositAccount.findById(id);
    if (!account || account.type !== "SAVINGS") {
      return NextResponse.json(
        { error: "Savings account not found." },
        { status: 404 }
      );
    }

    if (account.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Cannot post transactions to a closed account." },
        { status: 400 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const txType = body.type === "WITHDRAWAL" ? "WITHDRAWAL" : "DEPOSIT";
    const amount = Number(body.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Amount must be greater than 0." },
        { status: 400 }
      );
    }

    const roundedAmount = Math.round(amount * 100) / 100;

    if (txType === "WITHDRAWAL" && roundedAmount > account.balance) {
      return NextResponse.json(
        {
          error: `Insufficient balance. Available balance is ₹${account.balance}.`,
        },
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

    const paymentMode: PaymentMode =
      body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";
    const date = body.date ? new Date(String(body.date)) : new Date();
    const forMonth =
      typeof body.forMonth === "string" && /^\d{4}-\d{2}$/.test(body.forMonth)
        ? body.forMonth
        : undefined;
    const note = typeof body.note === "string" ? body.note.trim() : "";

    const tx = await Transaction.create({
      memberId: account.memberId,
      accountId: account._id,
      category:
        txType === "DEPOSIT" ? "SAVINGS_DEPOSIT" : "SAVINGS_WITHDRAWAL",
      direction: txType === "DEPOSIT" ? "IN" : "OUT",
      amount: roundedAmount,
      fineAmount: Math.round(fineAmount * 100) / 100,
      forMonth,
      date,
      paymentMode,
      note:
        note ||
        (txType === "DEPOSIT"
          ? forMonth
            ? `Savings deposit (${forMonth})`
            : "Savings deposit"
          : "Savings withdrawal"),
    });

    const newBalance = await recalculateSavingsBalance(account._id);
    tx.balanceAfter = newBalance;
    await tx.save();

    return NextResponse.json(
      { transaction: tx.toObject(), balance: newBalance },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to record transaction.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
