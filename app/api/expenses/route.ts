import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Expense, type LedgerEntryType } from "@/models/Expense";
import type { PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = (await request.json()) as Record<string, unknown>;

    const entryType: LedgerEntryType =
      body.entryType === "MISC_INCOME" ? "MISC_INCOME" : "EXPENSE";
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

    const category =
      typeof body.category === "string" && body.category.trim()
        ? body.category.trim()
        : entryType === "MISC_INCOME"
        ? "Other Income"
        : "Other Expense";

    const date = body.date ? new Date(String(body.date)) : new Date();
    const paymentMode: PaymentMode =
      body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";
    const note = typeof body.note === "string" ? body.note.trim() : "";

    const created = await Expense.create({
      entryType,
      title,
      category,
      amount: Math.round(amount * 100) / 100,
      date,
      paymentMode,
      note,
    });

    return NextResponse.json({ entry: created.toObject() }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save entry.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
