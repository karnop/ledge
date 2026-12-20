import mongoose, { Schema, type Model, type Types } from "mongoose";
import type { LoanCalculationMethod } from "@/models/Settings";

export type LoanType = "PERSONAL" | "DEPOSIT_LOAN" | "EMERGENCY";
export type LoanStatus = "ACTIVE" | "OVERDUE" | "CLOSED";
export type EmiStatus = "PRIOR" | "PAID" | "PENDING";

export interface IEmiScheduleItem {
  emiNo: number;
  month: string; // YYYY-MM
  dueDate: Date;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  principalPaid: number;
  interestPaid: number;
  finePaid: number;
  amountPaid: number;
  paidDate?: Date | null;
  paymentMode?: "CASH" | "BANK_UPI";
  status: EmiStatus;
}

export interface ILoan {
  _id?: string;
  loanNo: string;
  memberId: Types.ObjectId;
  guarantorIds: Types.ObjectId[];
  loanType: LoanType;
  principalAmount: number;
  interestRate: number;
  tenureMonths: number;
  calculationMethod: LoanCalculationMethod;
  processingFee: number;
  emiAmount: number;
  priorEmisPaid: number;
  outstandingPrincipal: number;
  totalInterestPaid: number;
  totalFinesPaid: number;
  startDate: Date;
  status: LoanStatus;
  notes: string;
  schedule: IEmiScheduleItem[];
  createdAt?: Date;
  updatedAt?: Date;
}

const EmiScheduleSchema = new Schema<IEmiScheduleItem>(
  {
    emiNo: { type: Number, required: true },
    month: { type: String, required: true },
    dueDate: { type: Date, required: true },
    principalDue: { type: Number, required: true, min: 0 },
    interestDue: { type: Number, required: true, min: 0 },
    totalDue: { type: Number, required: true, min: 0 },
    principalPaid: { type: Number, required: true, min: 0, default: 0 },
    interestPaid: { type: Number, required: true, min: 0, default: 0 },
    finePaid: { type: Number, required: true, min: 0, default: 0 },
    amountPaid: { type: Number, required: true, min: 0, default: 0 },
    paidDate: { type: Date, default: null },
    paymentMode: { type: String, enum: ["CASH", "BANK_UPI"] },
    status: {
      type: String,
      enum: ["PRIOR", "PAID", "PENDING"],
      required: true,
      default: "PENDING",
    },
  },
  { _id: false }
);

const LoanSchema = new Schema<ILoan>(
  {
    loanNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    memberId: {
      type: Schema.Types.ObjectId,
      ref: "Member",
      required: true,
      index: true,
    },
    guarantorIds: [
      {
        type: Schema.Types.ObjectId,
        ref: "Member",
        index: true,
      },
    ],
    loanType: {
      type: String,
      enum: ["PERSONAL", "DEPOSIT_LOAN", "EMERGENCY"],
      required: true,
      default: "PERSONAL",
    },
    principalAmount: { type: Number, required: true, min: 1 },
    interestRate: { type: Number, required: true, min: 0, max: 100 },
    tenureMonths: { type: Number, required: true, min: 1, max: 240 },
    calculationMethod: {
      type: String,
      enum: ["REDUCING", "FLAT"],
      required: true,
      default: "REDUCING",
    },
    processingFee: { type: Number, required: true, min: 0, default: 0 },
    emiAmount: { type: Number, required: true, min: 0 },
    priorEmisPaid: { type: Number, required: true, min: 0, default: 0 },
    outstandingPrincipal: { type: Number, required: true, min: 0 },
    totalInterestPaid: { type: Number, required: true, min: 0, default: 0 },
    totalFinesPaid: { type: Number, required: true, min: 0, default: 0 },
    startDate: { type: Date, required: true, default: Date.now },
    status: {
      type: String,
      enum: ["ACTIVE", "OVERDUE", "CLOSED"],
      required: true,
      default: "ACTIVE",
      index: true,
    },
    notes: { type: String, trim: true, default: "" },
    schedule: { type: [EmiScheduleSchema], default: [] },
  },
  { timestamps: true }
);

export const Loan: Model<ILoan> =
  mongoose.models.Loan || mongoose.model<ILoan>("Loan", LoanSchema);

export async function generateNextLoanNo(): Promise<string> {
  const loans = await Loan.find({}, { loanNo: 1 }).lean();
  let maxNum = 0;

  for (const l of loans) {
    const match = /^LN-(\d+)$/i.exec(l.loanNo || "");
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }

  return `LN-${String(maxNum + 1).padStart(3, "0")}`;
}
