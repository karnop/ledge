import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Expense, type LedgerEntryType } from "@/models/Expense";
import type { PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid entry ID." }, { status: 400 });
    }

    await connectDB();
    const body = (await request.json()) as Record<string, unknown>;

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return NextResponse.json(
        { error: "Title is required." },
        { status: 400 }
      );
    }

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Amount must be greater than 0." },
        { status: 400 }
      );
    }

    const entryType: LedgerEntryType =
      body.entryType === "MISC_INCOME" ? "MISC_INCOME" : "EXPENSE";
    const category =
      typeof body.category === "string" && body.category.trim()
        ? body.category.trim()
        : "Other";
    const paymentMode: PaymentMode =
      body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";

    const updated = await Expense.findByIdAndUpdate(
      id,
      {
        $set: {
          entryType,
          title,
          category,
          amount: Math.round(amount * 100) / 100,
          date: body.date ? new Date(String(body.date)) : new Date(),
          paymentMode,
          note: typeof body.note === "string" ? body.note.trim() : "",
        },
      },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }

    return NextResponse.json({ entry: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update entry.";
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
      return NextResponse.json({ error: "Invalid entry ID." }, { status: 400 });
    }

    await connectDB();
    const deleted = await Expense.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete entry.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
