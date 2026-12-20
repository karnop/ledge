import mongoose, { Schema, type Model, type Types } from "mongoose";
import { addMonthsToDate } from "@/lib/depositMath";
import { getOrCreateSettings } from "@/models/Settings";
import { Transaction } from "@/models/Transaction";

export type DepositAccountType = "SAVINGS" | "RD" | "FD";
export type DepositAccountStatus = "ACTIVE" | "CLOSED" | "MATURED";

export interface IDepositAccount {
  _id?: string;
  accountNo: string;
  memberId: Types.ObjectId;
  type: DepositAccountType;
  openingBalance: number;
  openingBalanceDate?: Date | null;
  balance: number;
  interestRate: number;
  installmentAmount: number;
  tenureMonths: number;
  priorInstallmentsPaid: number;
  startDate: Date;
  maturityDate?: Date | null;
  status: DepositAccountStatus;
  notes: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const DepositAccountSchema = new Schema<IDepositAccount>(
  {
    accountNo: {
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
    type: {
      type: String,
      enum: ["SAVINGS", "RD", "FD"],
      required: true,
      index: true,
    },
    openingBalance: { type: Number, required: true, min: 0, default: 0 },
    openingBalanceDate: { type: Date, default: null },
    balance: { type: Number, required: true, default: 0 },
    interestRate: { type: Number, required: true, min: 0, default: 4 },
    installmentAmount: { type: Number, required: true, min: 0, default: 0 },
    tenureMonths: { type: Number, required: true, min: 0, default: 0 },
    priorInstallmentsPaid: { type: Number, required: true, min: 0, default: 0 },
    startDate: { type: Date, required: true, default: Date.now },
    maturityDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ["ACTIVE", "CLOSED", "MATURED"],
      required: true,
      default: "ACTIVE",
      index: true,
    },
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

if (
  mongoose.models.DepositAccount &&
  !mongoose.models.DepositAccount.schema.path("priorInstallmentsPaid")
) {
  delete mongoose.models.DepositAccount;
}

export const DepositAccount: Model<IDepositAccount> =
  mongoose.models.DepositAccount ||
  mongoose.model<IDepositAccount>("DepositAccount", DepositAccountSchema);

const PREFIX_MAP: Record<DepositAccountType, string> = {
  SAVINGS: "SB",
  RD: "RD",
  FD: "FD",
};

export async function generateNextAccountNo(
  type: DepositAccountType
): Promise<string> {
  const prefix = PREFIX_MAP[type];
  const accounts = await DepositAccount.find({ type }, { accountNo: 1 }).lean();
  let maxNum = 0;

  const regex = new RegExp(`^${prefix}-(\\d+)$`, "i");
  for (const acc of accounts) {
    const match = regex.exec(acc.accountNo || "");
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }

  return `${prefix}-${String(maxNum + 1).padStart(3, "0")}`;
}

export async function recalculateSavingsBalance(
  accountId: string | Types.ObjectId
): Promise<number> {
  const account = await DepositAccount.findById(accountId);
  if (!account) {
    throw new Error("Deposit account not found.");
  }

  const txs = await Transaction.find({
    accountId: account._id,
    category: { $in: ["SAVINGS_DEPOSIT", "SAVINGS_WITHDRAWAL", "INTEREST"] },
  })
    .sort({ date: 1, createdAt: 1 })
    .lean();

  let running = account.openingBalance || 0;
  for (const tx of txs) {
    if (tx.category === "SAVINGS_WITHDRAWAL") {
      running -= tx.amount;
    } else {
      running += tx.amount;
    }
  }

  account.balance = Math.round(running * 100) / 100;

  // Auto-convert 12-month RD to 24-month RD once 12 installments are completed
  const totalPaidCount = (account.priorInstallmentsPaid || 0) + txs.length;
  if (
    account.type === "RD" &&
    account.status === "ACTIVE" &&
    account.tenureMonths === 12 &&
    totalPaidCount >= 12
  ) {
    const settings = await getOrCreateSettings();
    const scheme24 = settings.rdSchemes?.find((s) => s.tenureMonths === 24);
    account.tenureMonths = 24;
    account.interestRate = scheme24?.interestRate ?? 11;
    account.maturityDate = addMonthsToDate(account.startDate, 24);
  }

  await account.save();
  return account.balance;
}

export async function recalculateRdBalance(
  accountId: string | Types.ObjectId
): Promise<number> {
  const account = await DepositAccount.findById(accountId);
  if (!account) {
    throw new Error("RD account not found.");
  }

  const txs = await Transaction.find({
    accountId: account._id,
    category: "RD_INSTALLMENT",
  }).lean();

  let running = account.openingBalance || 0;
  for (const tx of txs) {
    running += tx.amount;
  }

  account.balance = Math.round(running * 100) / 100;

  // Auto-convert 12-month RD to 24-month RD once 12 installments are completed
  const totalPaidCount = (account.priorInstallmentsPaid || 0) + txs.length;
  if (
    account.type === "RD" &&
    account.status === "ACTIVE" &&
    account.tenureMonths === 12 &&
    totalPaidCount >= 12
  ) {
    const settings = await getOrCreateSettings();
    const scheme24 = settings.rdSchemes?.find((s) => s.tenureMonths === 24);
    account.tenureMonths = 24;
    account.interestRate = scheme24?.interestRate ?? 11;
    account.maturityDate = addMonthsToDate(account.startDate, 24);
  }

  await account.save();
  return account.balance;
}
