import type { LateFeeType } from "@/models/Settings";

export interface LateFeeConfig {
  monthlyDueDay: number;
  graceDays: number;
  lateFeeType: LateFeeType;
  lateFeeAmount: number;
  loanLateFeePercent?: number; // % of remaining principal per missed month
  lateFeeStartMonth?: string; // YYYY-MM — months before this incur ₹0 fine
}

export interface LateFeeResult {
  isLate: boolean;
  beforeStart: boolean;
  daysLate: number;
  suggestedFine: number;
  dueDate: string; // YYYY-MM-DD
  cutoffDate: string; // YYYY-MM-DD
}

function toUtcMidnight(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day));
}

function parseDateOnly(input: string | Date): Date {
  if (typeof input === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.trim());
    if (match) {
      return toUtcMidnight(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3])
      );
    }
    const parsed = new Date(input);
    return toUtcMidnight(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate()
    );
  }
  return toUtcMidnight(input.getFullYear(), input.getMonth(), input.getDate());
}

function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function getDueAndCutoffDates(
  forMonth: string,
  monthlyDueDay: number,
  graceDays: number
): { dueDate: Date; cutoffDate: Date } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(forMonth.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return null;

  const lastDayOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const clampedDueDay = Math.min(Math.max(1, Math.round(monthlyDueDay)), lastDayOfMonth);

  const dueDate = toUtcMidnight(year, monthIndex, clampedDueDay);
  const cutoffDate = new Date(dueDate.getTime());
  cutoffDate.setUTCDate(cutoffDate.getUTCDate() + Math.max(0, Math.round(graceDays)));

  return { dueDate, cutoffDate };
}

export function calculateLateFee(params: {
  forMonth: string;
  paymentDate: string | Date;
  dueAmount: number;
  config: LateFeeConfig;
}): LateFeeResult {
  const { forMonth, paymentDate, dueAmount, config } = params;
  const dates = getDueAndCutoffDates(
    forMonth,
    config.monthlyDueDay,
    config.graceDays
  );

  if (!dates) {
    return {
      isLate: false,
      beforeStart: false,
      daysLate: 0,
      suggestedFine: 0,
      dueDate: "",
      cutoffDate: "",
    };
  }

  if (
    config.lateFeeStartMonth &&
    /^\d{4}-\d{2}$/.test(config.lateFeeStartMonth) &&
    forMonth < config.lateFeeStartMonth
  ) {
    return {
      isLate: false,
      beforeStart: true,
      daysLate: 0,
      suggestedFine: 0,
      dueDate: formatIsoDate(dates.dueDate),
      cutoffDate: formatIsoDate(dates.cutoffDate),
    };
  }

  const paid = parseDateOnly(paymentDate);
  const diffMs = paid.getTime() - dates.cutoffDate.getTime();
  const daysLate = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (daysLate <= 0) {
    return {
      isLate: false,
      beforeStart: false,
      daysLate: 0,
      suggestedFine: 0,
      dueDate: formatIsoDate(dates.dueDate),
      cutoffDate: formatIsoDate(dates.cutoffDate),
    };
  }

  let rawFine = 0;
  if (config.lateFeeAmount > 0) {
    if (config.lateFeeType === "FLAT") {
      rawFine = config.lateFeeAmount;
    } else if (config.lateFeeType === "PER_DAY") {
      rawFine = daysLate * config.lateFeeAmount;
    } else if (config.lateFeeType === "PERCENT") {
      rawFine = (Math.max(0, dueAmount) * config.lateFeeAmount) / 100;
    }
  }

  return {
    isLate: true,
    beforeStart: false,
    daysLate,
    suggestedFine: Math.round(rawFine * 100) / 100,
    dueDate: formatIsoDate(dates.dueDate),
    cutoffDate: formatIsoDate(dates.cutoffDate),
  };
}

export function calculateLoanLateFee(params: {
  forMonth: string;
  paymentDate: string | Date;
  remainingPrincipal: number;
  config: LateFeeConfig;
}): LateFeeResult {
  const { forMonth, paymentDate, remainingPrincipal, config } = params;
  const dates = getDueAndCutoffDates(
    forMonth,
    config.monthlyDueDay,
    config.graceDays
  );

  if (!dates) {
    return {
      isLate: false,
      beforeStart: false,
      daysLate: 0,
      suggestedFine: 0,
      dueDate: "",
      cutoffDate: "",
    };
  }

  if (
    config.lateFeeStartMonth &&
    /^\d{4}-\d{2}$/.test(config.lateFeeStartMonth) &&
    forMonth < config.lateFeeStartMonth
  ) {
    return {
      isLate: false,
      beforeStart: true,
      daysLate: 0,
      suggestedFine: 0,
      dueDate: formatIsoDate(dates.dueDate),
      cutoffDate: formatIsoDate(dates.cutoffDate),
    };
  }

  const paid = parseDateOnly(paymentDate);
  const diffMs = paid.getTime() - dates.cutoffDate.getTime();
  const daysLate = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (daysLate <= 0) {
    return {
      isLate: false,
      beforeStart: false,
      daysLate: 0,
      suggestedFine: 0,
      dueDate: formatIsoDate(dates.dueDate),
      cutoffDate: formatIsoDate(dates.cutoffDate),
    };
  }

  const pct =
    config.loanLateFeePercent !== undefined ? config.loanLateFeePercent : 0.25;
  const rawFine =
    pct > 0 ? (Math.max(0, remainingPrincipal) * pct) / 100 : 0;

  return {
    isLate: true,
    beforeStart: false,
    daysLate,
    suggestedFine: Math.round(rawFine * 100) / 100,
    dueDate: formatIsoDate(dates.dueDate),
    cutoffDate: formatIsoDate(dates.cutoffDate),
  };
}
