import type { LoanCalculationMethod } from "@/models/Settings";

export interface GeneratedEmiRow {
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
  paidDate: Date | null;
  status: "PRIOR" | "PENDING";
}

export interface GeneratedLoanSchedule {
  emiAmount: number;
  totalInterest: number;
  totalPayable: number;
  outstandingPrincipal: number;
  schedule: GeneratedEmiRow[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function generateLoanSchedule(params: {
  principal: number;
  annualRate: number;
  tenureMonths: number;
  method: LoanCalculationMethod;
  startDate: Date | string;
  dueDay: number;
  priorEmisPaid?: number;
}): GeneratedLoanSchedule {
  const P = Math.max(0, Number.isFinite(params.principal) ? params.principal : 0);
  const rate = Math.max(0, Number.isFinite(params.annualRate) ? params.annualRate : 0);
  const n = Math.max(1, Math.round(Number.isFinite(params.tenureMonths) ? params.tenureMonths : 1));
  const prior = Math.min(n, Math.max(0, Math.round(params.priorEmisPaid ?? 0)));
  const dueDay = Math.min(28, Math.max(1, Math.round(params.dueDay || 10)));

  const start =
    typeof params.startDate === "string"
      ? new Date(params.startDate)
      : new Date(params.startDate.getTime());
  const baseYear = Number.isNaN(start.getTime())
    ? new Date().getUTCFullYear()
    : start.getUTCFullYear();
  const baseMonth = Number.isNaN(start.getTime())
    ? new Date().getUTCMonth()
    : start.getUTCMonth();

  const schedule: GeneratedEmiRow[] = [];
  let emiAmount = 0;
  let totalInterest = 0;

  if (params.method === "FLAT") {
    const rawTotalInterest = P * (rate / 100) * (n / 12);
    const monthlyPrincipal = round2(P / n);
    const monthlyInterest = round2(rawTotalInterest / n);
    emiAmount = round2(monthlyPrincipal + monthlyInterest);

    let remainingP = P;
    for (let i = 1; i <= n; i++) {
      // First EMI falls in the month after loan startDate
      const d = new Date(Date.UTC(baseYear, baseMonth + i, dueDay));
      const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

      const principalDue = i === n ? round2(remainingP) : monthlyPrincipal;
      const interestDue = monthlyInterest;
      const totalDue = round2(principalDue + interestDue);

      remainingP = Math.max(0, round2(remainingP - principalDue));
      totalInterest = round2(totalInterest + interestDue);

      const isPrior = i <= prior;
      schedule.push({
        emiNo: i,
        month,
        dueDate: d,
        principalDue,
        interestDue,
        totalDue,
        principalPaid: isPrior ? principalDue : 0,
        interestPaid: isPrior ? interestDue : 0,
        finePaid: 0,
        amountPaid: isPrior ? totalDue : 0,
        paidDate: null,
        status: isPrior ? "PRIOR" : "PENDING",
      });
    }
  } else {
    // REDUCING BALANCE
    const r = rate / (12 * 100);
    if (r === 0) {
      emiAmount = round2(P / n);
    } else {
      const factor = Math.pow(1 + r, n);
      emiAmount = round2((P * r * factor) / (factor - 1));
    }

    let remainingP = P;
    for (let i = 1; i <= n; i++) {
      const d = new Date(Date.UTC(baseYear, baseMonth + i, dueDay));
      const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

      const interestDue = round2(remainingP * r);
      const principalDue =
        i === n
          ? round2(remainingP)
          : Math.min(round2(remainingP), Math.max(0, round2(emiAmount - interestDue)));
      const totalDue = round2(principalDue + interestDue);

      remainingP = Math.max(0, round2(remainingP - principalDue));
      totalInterest = round2(totalInterest + interestDue);

      const isPrior = i <= prior;
      schedule.push({
        emiNo: i,
        month,
        dueDate: d,
        principalDue,
        interestDue,
        totalDue,
        principalPaid: isPrior ? principalDue : 0,
        interestPaid: isPrior ? interestDue : 0,
        finePaid: 0,
        amountPaid: isPrior ? totalDue : 0,
        paidDate: null,
        status: isPrior ? "PRIOR" : "PENDING",
      });
    }
  }

  const outstandingPrincipal = round2(
    schedule
      .filter((row) => row.status === "PENDING")
      .reduce((sum, row) => sum + row.principalDue, 0)
  );

  return {
    emiAmount,
    totalInterest,
    totalPayable: round2(P + totalInterest),
    outstandingPrincipal,
    schedule,
  };
}
