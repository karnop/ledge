import mongoose, { Schema, type Model } from "mongoose";
import type { PaymentMode } from "@/models/Transaction";

export type LedgerEntryType = "EXPENSE" | "MISC_INCOME";

export interface IExpense {
  _id?: string;
  entryType: LedgerEntryType;
  title: string;
  category: string;
  amount: number;
  date: Date;
  paymentMode: PaymentMode;
  note: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    entryType: {
      type: String,
      enum: ["EXPENSE", "MISC_INCOME"],
      required: true,
      default: "EXPENSE",
      index: true,
    },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, default: "Other" },
    amount: { type: Number, required: true, min: 0.01 },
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

export const Expense: Model<IExpense> =
  mongoose.models.Expense || mongoose.model<IExpense>("Expense", ExpenseSchema);
