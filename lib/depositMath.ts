import type { RdInterestMethod } from "@/models/Settings";

export function addMonthsToDate(start: Date | string, months: number): Date {
  const d = typeof start === "string" ? new Date(start) : new Date(start.getTime());
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate()));
  return target;
}

export function calculateRdMaturity(
  installmentAmount: number,
  annualRate: number,
  tenureMonths: number,
  method: RdInterestMethod = "SIMPLE"
): { totalDeposited: number; maturityAmount: number; interestEarned: number } {
  const R = Math.max(0, Number.isFinite(installmentAmount) ? installmentAmount : 0);
  const nMonths = Math.max(0, Math.round(Number.isFinite(tenureMonths) ? tenureMonths : 0));
  const rate = Math.max(0, Number.isFinite(annualRate) ? annualRate : 0);

  const totalDeposited = Math.round(R * nMonths * 100) / 100;
  if (R === 0 || nMonths === 0) {
    return { totalDeposited: 0, maturityAmount: 0, interestEarned: 0 };
  }
  if (rate === 0) {
    return { totalDeposited, maturityAmount: totalDeposited, interestEarned: 0 };
  }

  if (method === "SIMPLE") {
    // Simple Interest RD: I = R * n(n+1) / (2 * 12) * (r / 100)
    const interest = (R * nMonths * (nMonths + 1) * rate) / (2 * 12 * 100);
    const interestEarned = Math.round(interest * 100) / 100;
    const maturityAmount = Math.round((totalDeposited + interestEarned) * 100) / 100;
    return { totalDeposited, maturityAmount, interestEarned };
  }

  // Quarterly compounded RD formula
  const i = rate / 400;
  const quarters = nMonths / 3;
  const maturity =
    (R * (Math.pow(1 + i, quarters) - 1)) / (1 - Math.pow(1 + i, -1 / 3));

  const maturityAmount = Math.round(maturity * 100) / 100;
  const interestEarned = Math.round((maturityAmount - totalDeposited) * 100) / 100;
  return { totalDeposited, maturityAmount, interestEarned };
}

export function calculateFdMaturity(
  principal: number,
  annualRate: number,
  tenureMonths: number
): { maturityAmount: number; interestEarned: number } {
  const P = Math.max(0, Number.isFinite(principal) ? principal : 0);
  const nMonths = Math.max(0, Math.round(Number.isFinite(tenureMonths) ? tenureMonths : 0));
  const rate = Math.max(0, Number.isFinite(annualRate) ? annualRate : 0);

  if (P === 0 || nMonths === 0 || rate === 0) {
    return { maturityAmount: P, interestEarned: 0 };
  }

  const maturity = P * Math.pow(1 + rate / 400, nMonths / 3);
  const maturityAmount = Math.round(maturity * 100) / 100;
  const interestEarned = Math.round((maturityAmount - P) * 100) / 100;
  return { maturityAmount, interestEarned };
}

export function calculateRdPrematurePayout(params: {
  totalDeposited: number;
  installmentAmount: number;
  monthsPaid: number;
  tenureMonths: number;
  rate12: number;
  rateFull: number;
  method: RdInterestMethod;
}): { payoutAmount: number; interestAwarded: number; ruleLabel: string } {
  const {
    totalDeposited,
    installmentAmount,
    monthsPaid,
    tenureMonths,
    rate12,
    rateFull,
    method,
  } = params;

  const deposited = Math.max(0, Math.round(totalDeposited * 100) / 100);

  if (monthsPaid >= tenureMonths && tenureMonths > 0) {
    const full = calculateRdMaturity(
      installmentAmount,
      rateFull,
      tenureMonths,
      method
    );
    return {
      payoutAmount: Math.round((deposited + full.interestEarned) * 100) / 100,
      interestAwarded: full.interestEarned,
      ruleLabel: `Full ${tenureMonths}-month maturity interest @ ${rateFull}%`,
    };
  }

  if (monthsPaid >= 12) {
    const twelve = calculateRdMaturity(installmentAmount, rate12, 12, method);
    return {
      payoutAmount: Math.round((deposited + twelve.interestEarned) * 100) / 100,
      interestAwarded: twelve.interestEarned,
      ruleLabel: `${monthsPaid} months paid (13–23 rule: only 12-month interest @ ${rate12}%)`,
    };
  }

  return {
    payoutAmount: deposited,
    interestAwarded: 0,
    ruleLabel: `Under 12 months paid (${monthsPaid} mo): principal only, ₹0 interest`,
  };
}

export function generateRdMonths(
  startDate: Date | string,
  tenureMonths: number
): string[] {
  const d = typeof startDate === "string" ? new Date(startDate) : startDate;
  if (Number.isNaN(d.getTime()) || tenureMonths <= 0) return [];

  const startYear = d.getUTCFullYear();
  const startMonth = d.getUTCMonth();
  const months: string[] = [];

  for (let idx = 0; idx < tenureMonths; idx++) {
    const cur = new Date(Date.UTC(startYear, startMonth + idx, 1));
    months.push(
      `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, "0")}`
    );
  }
  return months;
}
