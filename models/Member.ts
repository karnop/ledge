import mongoose, { Schema, type Model } from "mongoose";

export type MemberStatus = "ACTIVE" | "INACTIVE" | "RESIGNED";

export interface IMember {
  _id?: string;
  memberNo: string;
  name: string;
  fatherOrSpouseName: string;
  phone: string;
  address: string;
  dob?: Date | null;
  nominee: {
    name: string;
    relation: string;
    phone: string;
  };
  kyc: {
    aadhaarNo: string;
    panNo: string;
  };
  sharesCount: number;
  joiningFeePaid: number;
  joiningDate: Date;
  status: MemberStatus;
  notes: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const MemberSchema = new Schema<IMember>(
  {
    memberNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    fatherOrSpouseName: { type: String, trim: true, default: "" },
    phone: { type: String, required: true, trim: true },
    address: { type: String, trim: true, default: "" },
    dob: { type: Date, default: null },
    nominee: {
      name: { type: String, trim: true, default: "" },
      relation: { type: String, trim: true, default: "" },
      phone: { type: String, trim: true, default: "" },
    },
    kyc: {
      aadhaarNo: { type: String, trim: true, default: "" },
      panNo: { type: String, trim: true, uppercase: true, default: "" },
    },
    sharesCount: { type: Number, required: true, min: 0, default: 0 },
    joiningFeePaid: { type: Number, required: true, min: 0, default: 0 },
    joiningDate: { type: Date, required: true, default: Date.now },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "RESIGNED"],
      required: true,
      default: "ACTIVE",
      index: true,
    },
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

export const Member: Model<IMember> =
  mongoose.models.Member || mongoose.model<IMember>("Member", MemberSchema);

export async function generateNextMemberNo(): Promise<string> {
  const members = await Member.find({}, { memberNo: 1 }).lean();
  let maxNum = 0;

  for (const m of members) {
    const match = /^MEM-(\d+)$/i.exec(m.memberNo || "");
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }

  const next = maxNum + 1;
  return `MEM-${String(next).padStart(3, "0")}`;
}
