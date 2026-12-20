import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Loan } from "@/models/Loan";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid loan ID." }, { status: 400 });
    }

    await connectDB();
    const [loan, transactions, settings] = await Promise.all([
      Loan.findById(id)
        .populate("memberId", "memberNo name phone status")
        .populate("guarantorIds", "memberNo name phone")
        .lean(),
      Transaction.find({ loanId: id })
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      getOrCreateSettings(),
    ]);

    if (!loan) {
      return NextResponse.json({ error: "Loan not found." }, { status: 404 });
    }

    return NextResponse.json({
      loan,
      transactions,
      lateFeeConfig: {
        monthlyDueDay: settings.monthlyDueDay,
        graceDays: settings.graceDays,
        lateFeeType: settings.lateFeeType,
        lateFeeAmount: settings.lateFeeAmount,
        loanLateFeePercent: settings.loanLateFeePercent ?? 0.25,
        lateFeeStartMonth: settings.lateFeeStartMonth,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load loan.";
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
      return NextResponse.json({ error: "Invalid loan ID." }, { status: 400 });
    }

    await connectDB();
    const deleted = await Loan.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Loan not found." }, { status: 404 });
    }

    await Transaction.deleteMany({ loanId: id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete loan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
