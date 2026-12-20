import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Member } from "@/models/Member";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction, type PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    await connectDB();
    const body = (await request.json()) as Record<string, unknown>;

    const action = body.action === "SURRENDER" ? "SURRENDER" : "ALLOT";
    const shares = Math.round(Number(body.shares));
    if (!Number.isFinite(shares) || shares <= 0) {
      return NextResponse.json(
        { error: "Number of shares must be a positive whole number." },
        { status: 400 }
      );
    }

    const paymentMode: PaymentMode =
      body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";
    const date = body.date ? new Date(String(body.date)) : new Date();
    const note = typeof body.note === "string" ? body.note.trim() : "";

    const [member, settings] = await Promise.all([
      Member.findById(id),
      getOrCreateSettings(),
    ]);

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (action === "SURRENDER" && shares > member.sharesCount) {
      return NextResponse.json(
        {
          error: `Cannot surrender ${shares} shares — member only holds ${member.sharesCount}.`,
        },
        { status: 400 }
      );
    }

    const delta = action === "ALLOT" ? shares : -shares;
    member.sharesCount += delta;
    await member.save();

    const amount = shares * settings.shareFaceValue;
    const tx = await Transaction.create({
      memberId: member._id,
      category: action === "ALLOT" ? "SHARE_ALLOTMENT" : "SHARE_SURRENDER",
      direction: action === "ALLOT" ? "IN" : "OUT",
      amount,
      fineAmount: 0,
      sharesDelta: delta,
      balanceAfter: member.sharesCount * settings.shareFaceValue,
      date,
      paymentMode,
      note:
        note ||
        (action === "ALLOT"
          ? `Allotted ${shares} share${shares > 1 ? "s" : ""}`
          : `Surrendered ${shares} share${shares > 1 ? "s" : ""}`),
    });

    return NextResponse.json(
      { member: member.toObject(), transaction: tx.toObject() },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update shares.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
