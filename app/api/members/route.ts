import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  generateNextMemberNo,
  Member,
  type MemberStatus,
} from "@/models/Member";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export const dynamic = "force-dynamic";

const VALID_STATUSES: MemberStatus[] = ["ACTIVE", "INACTIVE", "RESIGNED"];

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const statusParam = searchParams.get("status")?.toUpperCase() || "ALL";

    const filter: Record<string, unknown> = {};
    if (VALID_STATUSES.includes(statusParam as MemberStatus)) {
      filter.status = statusParam;
    }
    if (q) {
      const regex = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ name: regex }, { memberNo: regex }, { phone: regex }];
    }

    const [members, allStats, settings] = await Promise.all([
      Member.find(filter).sort({ memberNo: 1 }).lean(),
      Member.find({}, { status: 1, sharesCount: 1 }).lean(),
      getOrCreateSettings(),
    ]);

    let active = 0;
    let inactive = 0;
    let resigned = 0;
    let totalShares = 0;

    for (const m of allStats) {
      if (m.status === "ACTIVE") active++;
      else if (m.status === "INACTIVE") inactive++;
      else if (m.status === "RESIGNED") resigned++;
      totalShares += m.sharesCount || 0;
    }

    return NextResponse.json({
      members,
      summary: {
        total: allStats.length,
        active,
        inactive,
        resigned,
        totalShares,
        shareFaceValue: settings.shareFaceValue,
        totalShareCapital: totalShares * settings.shareFaceValue,
      },
      defaults: {
        shareFaceValue: settings.shareFaceValue,
        minShares: settings.minShares,
        joiningFee: settings.joiningFee,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load members.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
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

    const [memberNo, settings] = await Promise.all([
      generateNextMemberNo(),
      getOrCreateSettings(),
    ]);

    const joiningDate = body.joiningDate
      ? new Date(String(body.joiningDate))
      : new Date();
    const roundedShares = Math.round(sharesCount);

    const created = await Member.create({
      memberNo,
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
          typeof nomineeRaw.phone === "string" ? nomineeRaw.phone.trim() : "",
      },
      kyc: {
        aadhaarNo:
          typeof kycRaw.aadhaarNo === "string" ? kycRaw.aadhaarNo.trim() : "",
        panNo:
          typeof kycRaw.panNo === "string"
            ? kycRaw.panNo.trim().toUpperCase()
            : "",
      },
      sharesCount: roundedShares,
      joiningFeePaid,
      joiningDate,
      status,
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
    });

    const initialTxs = [];
    if (roundedShares > 0) {
      initialTxs.push({
        memberId: created._id,
        category: "SHARE_ALLOTMENT" as const,
        direction: "IN" as const,
        amount: roundedShares * settings.shareFaceValue,
        fineAmount: 0,
        sharesDelta: roundedShares,
        balanceAfter: roundedShares * settings.shareFaceValue,
        date: joiningDate,
        paymentMode: "CASH" as const,
        note: `Initial allotment (${roundedShares} share${roundedShares > 1 ? "s" : ""})`,
      });
    }
    if (joiningFeePaid > 0) {
      initialTxs.push({
        memberId: created._id,
        category: "JOINING_FEE" as const,
        direction: "IN" as const,
        amount: joiningFeePaid,
        fineAmount: 0,
        date: joiningDate,
        paymentMode: "CASH" as const,
        note: "Membership joining fee",
      });
    }
    if (initialTxs.length > 0) {
      await Transaction.insertMany(initialTxs);
    }

    return NextResponse.json({ member: created.toObject() }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create member.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
