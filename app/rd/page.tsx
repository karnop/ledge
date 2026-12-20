import { PlaceholderPage } from "@/components/PlaceholderPage";

export default function RecurringDepositsPage() {
  return (
    <PlaceholderPage
      title="Recurring Deposits"
      description="Manage member RDs, monthly installments, late fines, and maturity payouts."
      step="Step 8"
      upcomingItems={[
        "Create RD accounts with installment amount, tenure, and interest rate from Settings",
        "Paid / Pending / Late monthly installment grid with auto-calculated late fees",
        "Maturity & premature closure calculation (+ optional low-key FD tab when enabled)",
      ]}
    />
  );
}
