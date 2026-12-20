import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  DepositAccount,
  recalculateSavingsBalance,
  type DepositAccountStatus,
} from "@/models/DepositAccount";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

const VALID_STATUSES: DepositAccountStatus[] = ["ACTIVE", "CLOSED"];

export async function PUT(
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

    const body = (await request.json()) as Record<string, unknown>;

    if (body.openingBalance !== undefined) {
      const openingBalance = Number(body.openingBalance);
      if (!Number.isFinite(openingBalance) || openingBalance < 0) {
        return NextResponse.json(
          { error: "Opening balance must be 0 or greater." },
          { status: 400 }
        );
      }
      account.openingBalance = Math.round(openingBalance * 100) / 100;
    }

    if (body.openingBalanceDate !== undefined) {
      account.openingBalanceDate = body.openingBalanceDate
        ? new Date(String(body.openingBalanceDate))
        : null;
    }

    if (body.interestRate !== undefined) {
      const rate = Number(body.interestRate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
        return NextResponse.json(
          { error: "Interest rate must be between 0 and 100." },
          { status: 400 }
        );
      }
      account.interestRate = rate;
    }

    if (typeof body.status === "string") {
      const status = body.status.toUpperCase() as DepositAccountStatus;
      if (VALID_STATUSES.includes(status)) {
        account.status = status;
      }
    }

    if (typeof body.notes === "string") {
      account.notes = body.notes.trim();
    }

    await account.save();
    await recalculateSavingsBalance(account._id);

    const updated = await DepositAccount.findById(account._id).lean();
    return NextResponse.json({ account: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update account.";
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
        { error: "Invalid account ID." },
        { status: 400 }
      );
    }

    await connectDB();
    const deleted = await DepositAccount.findOneAndDelete({
      _id: id,
      type: "SAVINGS",
    });

    if (!deleted) {
      return NextResponse.json(
        { error: "Savings account not found." },
        { status: 404 }
      );
    }

    await Transaction.deleteMany({ accountId: id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to delete savings account.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
