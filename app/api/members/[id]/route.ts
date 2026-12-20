import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { DepositAccount } from "@/models/DepositAccount";
import { Loan } from "@/models/Loan";
import { Member, type MemberStatus } from "@/models/Member";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

const VALID_STATUSES: MemberStatus[] = ["ACTIVE", "INACTIVE", "RESIGNED"];

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    const objectId = new mongoose.Types.ObjectId(id);

    await connectDB();
    const [
      member,
      settings,
      transactions,
      depositAccounts,
      borrowedLoans,
      guaranteedLoans,
    ] = await Promise.all([
      Member.findById(objectId).lean(),
      getOrCreateSettings(),
      Transaction.find({ memberId: objectId })
        .sort({ date: -1, createdAt: -1 })
        .limit(200)
        .lean(),
      DepositAccount.find({ memberId: objectId }).lean(),
      Loan.find({ memberId: objectId })
        .populate("guarantorIds", "memberNo name")
        .select(
          "loanNo loanType principalAmount emiAmount outstandingPrincipal interestRate tenureMonths status guarantorIds"
        )
        .sort({ loanNo: -1 })
        .lean(),
      Loan.find({ guarantorIds: objectId, status: { $ne: "CLOSED" } })
        .populate("memberId", "memberNo name")
        .select("loanNo memberId principalAmount outstandingPrincipal status")
        .sort({ loanNo: -1 })
        .lean(),
    ]);

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const savingsAccount = depositAccounts.find((a) => a.type === "SAVINGS");
    const activeRdAccounts = depositAccounts.filter(
      (a) => a.type === "RD" && a.status === "ACTIVE"
    );
    const rdBalance = activeRdAccounts.reduce(
      (sum, a) => sum + (a.balance || 0),
      0
    );
    const activeLoansList = borrowedLoans.filter((l) => l.status !== "CLOSED");
    const loanOutstanding = activeLoansList.reduce(
      (sum, l) => sum + (l.outstandingPrincipal || 0),
      0
    );

    return NextResponse.json({
      member,
      defaults: {
        shareFaceValue: settings.shareFaceValue,
        minShares: settings.minShares,
        joiningFee: settings.joiningFee,
      },
      holdings: {
        sharesCount: member.sharesCount,
        shareCapital: member.sharesCount * settings.shareFaceValue,
        savingsBalance: savingsAccount?.balance ?? 0,
        savingsOpeningBalance: savingsAccount?.openingBalance ?? 0,
        activeRds: activeRdAccounts.length,
        rdBalance: Math.round(rdBalance * 100) / 100,
        activeLoans: activeLoansList.length,
        loanOutstanding: Math.round(loanOutstanding * 100) / 100,
      },
      borrowedLoans,
      guaranteedLoans,
      transactions,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load member.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(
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

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";

    if (!name) {
      return NextResponse.json(
        { error: "Member name is required." },
        { status: 400 }
      );
    }
    if (!phone) {
      return NextResponse.json(
        { error: "Phone number is required." },
        { status: 400 }
      );
    }

    const sharesCount = Number(body.sharesCount ?? 0);
    if (!Number.isFinite(sharesCount) || sharesCount < 0) {
      return NextResponse.json(
        { error: "Shares count must be 0 or greater." },
        { status: 400 }
      );
    }

    const joiningFeePaid = Number(body.joiningFeePaid ?? 0);
    if (!Number.isFinite(joiningFeePaid) || joiningFeePaid < 0) {
      return NextResponse.json(
        { error: "Joining fee paid must be 0 or greater." },
        { status: 400 }
      );
    }

    const status = (
      typeof body.status === "string" ? body.status.toUpperCase() : "ACTIVE"
    ) as MemberStatus;
    if (!VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: "Invalid member status." },
        { status: 400 }
      );
    }

    const nomineeRaw = (body.nominee as Record<string, unknown>) || {};
    const kycRaw = (body.kyc as Record<string, unknown>) || {};

    const updated = await Member.findByIdAndUpdate(
      id,
      {
        $set: {
          name,
          fatherOrSpouseName:
            typeof body.fatherOrSpouseName === "string"
              ? body.fatherOrSpouseName.trim()
              : "",
          phone,
          address: typeof body.address === "string" ? body.address.trim() : "",
          dob: body.dob ? new Date(String(body.dob)) : null,
          nominee: {
            name:
              typeof nomineeRaw.name === "string" ? nomineeRaw.name.trim() : "",
            relation:
              typeof nomineeRaw.relation === "string"
                ? nomineeRaw.relation.trim()
                : "",
            phone:
              typeof nomineeRaw.phone === "string"
                ? nomineeRaw.phone.trim()
                : "",
          },
          kyc: {
            aadhaarNo:
              typeof kycRaw.aadhaarNo === "string"
                ? kycRaw.aadhaarNo.trim()
                : "",
            panNo:
              typeof kycRaw.panNo === "string"
                ? kycRaw.panNo.trim().toUpperCase()
                : "",
          },
          sharesCount: Math.round(sharesCount),
          joiningFeePaid,
          joiningDate: body.joiningDate
            ? new Date(String(body.joiningDate))
            : new Date(),
          status,
          notes: typeof body.notes === "string" ? body.notes.trim() : "",
        },
      },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    return NextResponse.json({ member: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update member.";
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
      return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
    }

    await connectDB();
    const deleted = await Member.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete member.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
