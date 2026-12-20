import { PlaceholderPage } from "@/components/PlaceholderPage";

export default function LoansPage() {
  return (
    <PlaceholderPage
      title="Loans"
      description="Complete bookkeeping for all loans given, guarantors, EMI schedules, and overdues."
      step="Steps 9 & 10"
      upcomingItems={[
        "Record loans given with borrower, 1–2 guarantors, rate, tenure, and processing fee",
        "Auto-generated Reducing Balance or Flat EMI schedules",
        "One-by-one EMI collection splitting Fine + Interest + Principal, plus overdue tracking",
      ]}
    />
  );
}
