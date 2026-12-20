import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Loan, type ILoan } from "@/models/Loan";
import { Transaction, type PaymentMode } from "@/models/Transaction";

export const dynamic = "force-dynamic";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Single source of truth: always recomputes outstandingPrincipal,
 * totalInterestPaid, totalFinesPaid, and status directly from loan.schedule.
 * Guarantees numbers can never drift on collect or undo.
 */
function recalculateLoanTotals(loan: ILoan) {
  let principalSettled = 0;
  let interestCollected = 0;
  let finesCollected = 0;

  for (const row of loan.schedule) {
    if (row.status === "PRIOR") {
      principalSettled += row.principalPaid || row.principalDue || 0;
    } else if (row.status === "PAID") {
      principalSettled += row.principalPaid || 0;
      interestCollected += row.interestPaid || 0;
      finesCollected += row.finePaid || 0;
    }
  }

  loan.outstandingPrincipal = Math.max(
    0,
    round2((loan.principalAmount || 0) - principalSettled)
  );
  loan.totalInterestPaid = round2(interestCollected);
  loan.totalFinesPaid = round2(finesCollected);

  if (loan.outstandingPrincipal <= 0) {
    loan.outstandingPrincipal = 0;
    loan.status = "CLOSED";
    return;
  }

  loan.status = "ACTIVE";
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid loan ID." }, { status: 400 });
    }

    await connectDB();
    const loan = await Loan.findById(id);
    if (!loan) {
      return NextResponse.json({ error: "Loan not found." }, { status: 404 });
    }

    if (loan.status === "CLOSED") {
      return NextResponse.json(
        { error: "This loan is already closed." },
        { status: 400 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const action = body.action === "FORECLOSE" ? "FORECLOSE" : "EMI";

    const date = body.date ? new Date(String(body.date)) : new Date();
    const paymentMode: PaymentMode =
      body.paymentMode === "BANK_UPI" ? "BANK_UPI" : "CASH";
    const note = typeof body.note === "string" ? body.note.trim() : "";

    /* ---------- 1. Collect Monthly EMI ---------- */
    if (action === "EMI") {
      const emiNo = Math.round(Number(body.emiNo));
      const emiRow = loan.schedule.find((s) => s.emiNo === emiNo);
      if (!emiRow) {
        return NextResponse.json(
          { error: `EMI #${emiNo} not found.` },
          { status: 404 }
        );
      }
      if (emiRow.status !== "PENDING") {
        return NextResponse.json(
          { error: `EMI #${emiNo} is already marked ${emiRow.status}.` },
          { status: 400 }
        );
      }

      const rawPrincipal = round2(
        Math.max(0, Number(body.principalPaid ?? emiRow.principalDue))
      );
      const principalPaid = Math.min(rawPrincipal, loan.outstandingPrincipal);
      const interestPaid = round2(
        Math.max(0, Number(body.interestPaid ?? emiRow.interestDue))
      );
      const finePaid = round2(Math.max(0, Number(body.fineAmount ?? 0)));

      if (principalPaid + interestPaid <= 0) {
        return NextResponse.json(
          { error: "Payment amount must be greater than 0." },
          { status: 400 }
        );
      }

      emiRow.principalPaid = principalPaid;
      emiRow.interestPaid = interestPaid;
      emiRow.finePaid = finePaid;
      emiRow.amountPaid = round2(principalPaid + interestPaid + finePaid);
      emiRow.paidDate = date;
      emiRow.paymentMode = paymentMode;
      emiRow.status = "PAID";

      recalculateLoanTotals(loan);
      await loan.save();

      const tx = await Transaction.create({
        memberId: loan.memberId,
        loanId: loan._id,
        category: "LOAN_EMI",
        direction: "IN",
        amount: round2(principalPaid + interestPaid),
        fineAmount: finePaid,
        balanceAfter: loan.outstandingPrincipal,
        forMonth: emiRow.month,
        date,
        paymentMode,
        note:
          note ||
          `EMI #${emiRow.emiNo} (${loan.loanNo} · P: ₹${principalPaid}, I: ₹${interestPaid})`,
      });

      return NextResponse.json(
        { loan: loan.toObject(), transaction: tx.toObject() },
        { status: 201 }
      );
    }

    /* ---------- 2. Early Closure / Full Settlement ---------- */
    const firstPending = loan.schedule.find((s) => s.status === "PENDING");
    if (!firstPending) {
      return NextResponse.json(
        { error: "No pending EMIs left to close." },
        { status: 400 }
      );
    }

    const principalPaid = round2(
      Math.max(0, Number(body.principalPaid ?? loan.outstandingPrincipal))
    );
    const interestPaid = round2(Math.max(0, Number(body.interestPaid ?? 0)));
    const finePaid = round2(Math.max(0, Number(body.fineAmount ?? 0)));

    // Record full settlement on the next pending slot so Undo cleanly reverses it
    firstPending.principalPaid = principalPaid;
    firstPending.interestPaid = interestPaid;
    firstPending.finePaid = finePaid;
    firstPending.amountPaid = round2(principalPaid + interestPaid + finePaid);
    firstPending.paidDate = date;
    firstPending.paymentMode = paymentMode;
    firstPending.status = "PAID";

    recalculateLoanTotals(loan);
    loan.outstandingPrincipal = 0;
    loan.status = "CLOSED";
    await loan.save();

    const tx = await Transaction.create({
      memberId: loan.memberId,
      loanId: loan._id,
      category: "LOAN_EMI",
      direction: "IN",
      amount: round2(principalPaid + interestPaid),
      fineAmount: finePaid,
      balanceAfter: 0,
      forMonth: firstPending.month,
      date,
      paymentMode,
      note:
        note ||
        `Full closure (${loan.loanNo} · P: ₹${principalPaid}, I: ₹${interestPaid})`,
    });

    return NextResponse.json(
      { loan: loan.toObject(), transaction: tx.toObject() },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to record payment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid loan ID." }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const emiNoParam = searchParams.get("emiNo");
    const txIdParam = searchParams.get("txId");

    await connectDB();
    const loan = await Loan.findById(id);
    if (!loan) {
      return NextResponse.json({ error: "Loan not found." }, { status: 404 });
    }

    let targetEmiNo: number | null = emiNoParam
      ? Math.round(Number(emiNoParam))
      : null;
    let targetTx = null;

    if (txIdParam) {
      if (!mongoose.Types.ObjectId.isValid(txIdParam)) {
        return NextResponse.json(
          { error: "Invalid transaction ID." },
          { status: 400 }
        );
      }
      targetTx = await Transaction.findOne({
        _id: txIdParam,
        loanId: loan._id,
        category: "LOAN_EMI",
      });
      if (!targetTx) {
        return NextResponse.json(
          { error: "Loan payment transaction not found." },
          { status: 404 }
        );
      }
      if (targetTx.forMonth) {
        const matched = loan.schedule.find(
          (s) => s.month === targetTx!.forMonth && s.status === "PAID"
        );
        if (matched) targetEmiNo = matched.emiNo;
      }
    }

    if (targetEmiNo !== null && Number.isFinite(targetEmiNo) && targetEmiNo > 0) {
      const emiRow = loan.schedule.find((s) => s.emiNo === targetEmiNo);
      if (!emiRow) {
        return NextResponse.json(
          { error: `EMI #${targetEmiNo} not found.` },
          { status: 404 }
        );
      }
      if (emiRow.status !== "PAID") {
        return NextResponse.json(
          { error: `EMI #${targetEmiNo} is not marked PAID.` },
          { status: 400 }
        );
      }

      emiRow.principalPaid = 0;
      emiRow.interestPaid = 0;
      emiRow.finePaid = 0;
      emiRow.amountPaid = 0;
      emiRow.paidDate = null;
      emiRow.paymentMode = undefined;
      emiRow.status = "PENDING";

      recalculateLoanTotals(loan);
      await loan.save();

      if (targetTx) {
        await Transaction.findByIdAndDelete(targetTx._id);
      } else {
        await Transaction.findOneAndDelete({
          loanId: loan._id,
          category: "LOAN_EMI",
          forMonth: emiRow.month,
        }).sort({ createdAt: -1 });
      }

      return NextResponse.json({ loan: loan.toObject() });
    }

    // Legacy fallback if an older transaction had no forMonth
    if (targetTx) {
      await Transaction.findByIdAndDelete(targetTx._id);
      recalculateLoanTotals(loan);
      await loan.save();
      return NextResponse.json({ loan: loan.toObject() });
    }

    return NextResponse.json(
      { error: "Provide emiNo or txId to undo a payment." },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to undo payment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
