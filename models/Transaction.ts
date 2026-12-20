import mongoose, { Schema, type Model, type Types } from "mongoose";

export type TransactionCategory =
  | "SHARE_ALLOTMENT"
  | "SHARE_SURRENDER"
  | "JOINING_FEE"
  | "SAVINGS_DEPOSIT"
  | "SAVINGS_WITHDRAWAL"
  | "RD_INSTALLMENT"
  | "RD_MATURITY"
  | "FD_DEPOSIT"
  | "FD_MATURITY"
  | "LOAN_DISBURSEMENT"
  | "LOAN_EMI"
  | "LATE_FEE"
  | "INTEREST";

export type TransactionDirection = "IN" | "OUT";
export type PaymentMode = "CASH" | "BANK_UPI";

export interface ITransaction {
  _id?: string;
  memberId: Types.ObjectId;
  accountId?: Types.ObjectId | null;
  loanId?: Types.ObjectId | null;
  category: TransactionCategory;
  direction: TransactionDirection;
  amount: number;
  fineAmount: number;
  sharesDelta?: number;
  balanceAfter?: number;
  forMonth?: string;
  date: Date;
  paymentMode: PaymentMode;
  note: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    memberId: {
      type: Schema.Types.ObjectId,
      ref: "Member",
      required: true,
      index: true,
    },
    accountId: {
      type: Schema.Types.ObjectId,
      ref: "DepositAccount",
      default: null,
      index: true,
    },
    loanId: {
      type: Schema.Types.ObjectId,
      ref: "Loan",
      default: null,
      index: true,
    },
    category: {
      type: String,
      enum: [
        "SHARE_ALLOTMENT",
        "SHARE_SURRENDER",
        "JOINING_FEE",
        "SAVINGS_DEPOSIT",
        "SAVINGS_WITHDRAWAL",
        "RD_INSTALLMENT",
        "RD_MATURITY",
        "FD_DEPOSIT",
        "FD_MATURITY",
        "LOAN_DISBURSEMENT",
        "LOAN_EMI",
        "LATE_FEE",
        "INTEREST",
      ],
      required: true,
      index: true,
    },
    direction: {
      type: String,
      enum: ["IN", "OUT"],
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    fineAmount: { type: Number, required: true, min: 0, default: 0 },
    sharesDelta: { type: Number },
    balanceAfter: { type: Number },
    forMonth: { type: String, trim: true, index: true },
    date: { type: Date, required: true, default: Date.now, index: true },
    paymentMode: {
      type: String,
      enum: ["CASH", "BANK_UPI"],
      required: true,
      default: "CASH",
    },
    note: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

export const Transaction: Model<ITransaction> =
  mongoose.models.Transaction ||
  mongoose.model<ITransaction>("Transaction", TransactionSchema);
