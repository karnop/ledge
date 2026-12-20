import mongoose, { Schema, type Model } from "mongoose";

export type LateFeeType = "FLAT" | "PER_DAY" | "PERCENT";
export type LoanCalculationMethod = "REDUCING" | "FLAT";
export type RdInterestMethod = "SIMPLE" | "QUARTERLY_COMPOUND";
export type FeeType = "FLAT" | "PERCENT";

export interface IRdScheme {
  tenureMonths: number;
  interestRate: number;
}

export interface ISettings {
  key: string;
  societyName: string;
  financialYearStartMonth: number;

  // Membership & Shares
  joiningFee: number;
  shareFaceValue: number;
  minShares: number;
  defaultMonthlySavings: number;

  // Monthly Due Date & Late Fees
  monthlyDueDay: number;
  graceDays: number;
  lateFeeType: LateFeeType;
  lateFeeAmount: number;
  loanLateFeePercent: number; // % of remaining principal per missed month (default 0.25)
  lateFeeStartMonth: string; // YYYY-MM

  // Default Interest Rates & Loan Terms
  defaultSavingsRate: number;
  defaultRdRate: number;
  defaultRdTenureMonths: number;
  rdInterestMethod: RdInterestMethod;
  rdSchemes: IRdScheme[];
  defaultLoanRate: number;
  defaultLoanMethod: LoanCalculationMethod;
  defaultLoanProcessingFeeType: FeeType;
  defaultLoanProcessingFee: number;

  // Optional Modules
  enableFdModule: boolean;
  defaultFdRate: number;

  updatedAt?: Date;
  createdAt?: Date;
}

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export const DEFAULT_SETTINGS: Omit<ISettings, "updatedAt" | "createdAt"> = {
  key: "default",
  societyName: "Dhan Sanchay TCCS",
  financialYearStartMonth: 4,

  joiningFee: 100,
  shareFaceValue: 100,
  minShares: 5,
  defaultMonthlySavings: 500,

  monthlyDueDay: 10,
  graceDays: 5,
  lateFeeType: "FLAT",
  lateFeeAmount: 50,
  loanLateFeePercent: 0.25,
  lateFeeStartMonth: currentYearMonth(),

  defaultSavingsRate: 4,
  defaultRdRate: 10,
  defaultRdTenureMonths: 12,
  rdInterestMethod: "SIMPLE",
  rdSchemes: [
    { tenureMonths: 12, interestRate: 10 },
    { tenureMonths: 24, interestRate: 11 },
  ],
  defaultLoanRate: 12,
  defaultLoanMethod: "REDUCING",
  defaultLoanProcessingFeeType: "PERCENT",
  defaultLoanProcessingFee: 1,

  enableFdModule: false,
  defaultFdRate: 8.5,
};

const SettingsSchema = new Schema<ISettings>(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    societyName: { type: String, required: true, trim: true, default: DEFAULT_SETTINGS.societyName },
    financialYearStartMonth: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      default: DEFAULT_SETTINGS.financialYearStartMonth,
    },

    joiningFee: { type: Number, required: true, min: 0, default: DEFAULT_SETTINGS.joiningFee },
    shareFaceValue: { type: Number, required: true, min: 1, default: DEFAULT_SETTINGS.shareFaceValue },
    minShares: { type: Number, required: true, min: 0, default: DEFAULT_SETTINGS.minShares },
    defaultMonthlySavings: {
      type: Number,
      required: true,
      min: 0,
      default: DEFAULT_SETTINGS.defaultMonthlySavings,
    },

    monthlyDueDay: {
      type: Number,
      required: true,
      min: 1,
      max: 28,
      default: DEFAULT_SETTINGS.monthlyDueDay,
    },
    graceDays: { type: Number, required: true, min: 0, max: 30, default: DEFAULT_SETTINGS.graceDays },
    lateFeeType: {
      type: String,
      enum: ["FLAT", "PER_DAY", "PERCENT"],
      required: true,
      default: DEFAULT_SETTINGS.lateFeeType,
    },
    lateFeeAmount: { type: Number, required: true, min: 0, default: DEFAULT_SETTINGS.lateFeeAmount },
    loanLateFeePercent: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: DEFAULT_SETTINGS.loanLateFeePercent,
    },
    lateFeeStartMonth: {
      type: String,
      trim: true,
      default: currentYearMonth,
    },

    defaultSavingsRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: DEFAULT_SETTINGS.defaultSavingsRate,
    },
    defaultRdRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: DEFAULT_SETTINGS.defaultRdRate,
    },
    defaultRdTenureMonths: {
      type: Number,
      required: true,
      min: 1,
      max: 240,
      default: DEFAULT_SETTINGS.defaultRdTenureMonths,
    },
    rdInterestMethod: {
      type: String,
      enum: ["SIMPLE", "QUARTERLY_COMPOUND"],
      required: true,
      default: DEFAULT_SETTINGS.rdInterestMethod,
    },
    rdSchemes: {
      type: [
        {
          tenureMonths: { type: Number, required: true, min: 1, max: 240 },
          interestRate: { type: Number, required: true, min: 0, max: 100 },
        },
      ],
      default: () => DEFAULT_SETTINGS.rdSchemes,
    },
    defaultLoanRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: DEFAULT_SETTINGS.defaultLoanRate,
    },
    defaultLoanMethod: {
      type: String,
      enum: ["REDUCING", "FLAT"],
      required: true,
      default: DEFAULT_SETTINGS.defaultLoanMethod,
    },
    defaultLoanProcessingFeeType: {
      type: String,
      enum: ["FLAT", "PERCENT"],
      required: true,
      default: DEFAULT_SETTINGS.defaultLoanProcessingFeeType,
    },
    defaultLoanProcessingFee: {
      type: Number,
      required: true,
      min: 0,
      default: DEFAULT_SETTINGS.defaultLoanProcessingFee,
    },

    enableFdModule: { type: Boolean, required: true, default: DEFAULT_SETTINGS.enableFdModule },
    defaultFdRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: DEFAULT_SETTINGS.defaultFdRate,
    },
  },
  { timestamps: true }
);

if (
  mongoose.models.Settings &&
  (!mongoose.models.Settings.schema.path("lateFeeStartMonth") ||
    !mongoose.models.Settings.schema.path("rdSchemes") ||
    !mongoose.models.Settings.schema.path("rdInterestMethod") ||
    !mongoose.models.Settings.schema.path("loanLateFeePercent"))
) {
  delete mongoose.models.Settings;
}

export const Settings: Model<ISettings> =
  mongoose.models.Settings || mongoose.model<ISettings>("Settings", SettingsSchema);

export async function getOrCreateSettings(): Promise<ISettings> {
  let doc = await Settings.findOne({ key: "default" }).lean<ISettings | null>();
  if (!doc) {
    const created = await Settings.create(DEFAULT_SETTINGS);
    doc = created.toObject();
  } else {
    if (!doc.lateFeeStartMonth) {
      doc.lateFeeStartMonth = currentYearMonth();
    }
    if (!Array.isArray(doc.rdSchemes) || doc.rdSchemes.length === 0) {
      doc.rdSchemes = DEFAULT_SETTINGS.rdSchemes;
    }
    if (!doc.rdInterestMethod) {
      doc.rdInterestMethod = DEFAULT_SETTINGS.rdInterestMethod;
    }
    if (doc.loanLateFeePercent === undefined || doc.loanLateFeePercent === null) {
      doc.loanLateFeePercent = DEFAULT_SETTINGS.loanLateFeePercent;
    }
  }
  return doc;
}
