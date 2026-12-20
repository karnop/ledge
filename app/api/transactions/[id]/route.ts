import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  recalculateRdBalance,
  recalculateSavingsBalance,
} from "@/models/DepositAccount";
import { Transaction, type PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid transaction ID." },
        { status: 400 }
      );
    }

    await connectDB();
    const tx = await Transaction.findById(id);
    if (!tx) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;

    if (body.amount !== undefined) {
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json(
          { error: "Amount must be greater than 0." },
          { status: 400 }
        );
      }
      tx.amount = Math.round(amount * 100) / 100;
    }

    if (body.fineAmount !== undefined) {
      const fine = Number(body.fineAmount);
      if (!Number.isFinite(fine) || fine < 0) {
        return NextResponse.json(
          { error: "Fine must be 0 or greater." },
          { status: 400 }
        );
      }
      tx.fineAmount = Math.round(fine * 100) / 100;
    }

    if (body.date) {
      tx.date = new Date(String(body.date));
    }

    if (typeof body.forMonth === "string") {
      tx.forMonth = /^\d{4}-\d{2}$/.test(body.forMonth)
        ? body.forMonth
        : undefined;
    }

    if (body.paymentMode === "CASH" || body.paymentMode === "BANK_UPI") {
      tx.paymentMode = body.paymentMode as PaymentMode;
    }

    if (typeof body.note === "string") {
      tx.note = body.note.trim();
    }

    await tx.save();

    if (
      tx.accountId &&
      (tx.category === "SAVINGS_DEPOSIT" ||
        tx.category === "SAVINGS_WITHDRAWAL")
    ) {
      await recalculateSavingsBalance(tx.accountId);
    } else if (tx.accountId && tx.category === "RD_INSTALLMENT") {
      await recalculateRdBalance(tx.accountId);
    }

    return NextResponse.json({ transaction: tx.toObject() });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update transaction.";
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
      return NextResponse.json(
        { error: "Invalid transaction ID." },
        { status: 400 }
      );
    }

    await connectDB();
    const tx = await Transaction.findByIdAndDelete(id);
    if (!tx) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    if (
      tx.accountId &&
      (tx.category === "SAVINGS_DEPOSIT" ||
        tx.category === "SAVINGS_WITHDRAWAL")
    ) {
      await recalculateSavingsBalance(tx.accountId);
    } else if (tx.accountId && tx.category === "RD_INSTALLMENT") {
      await recalculateRdBalance(tx.accountId);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete transaction.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
