import { PlaceholderPage } from "@/components/PlaceholderPage";

export default function SavingsPage() {
  return (
    <PlaceholderPage
      title="Savings"
      description="One-by-one monthly deposit & withdrawal bookkeeping with late-fee calculation."
      step="Steps 6 & 7"
      upcomingItems={[
        "Savings accounts linked to each member with live balance tracking",
        "Quick one-by-one Deposit & Withdrawal entry (Cash / Bank / UPI)",
        "Monthly Paid / Pending / Late tracker with auto-calculated fine based on Settings",
      ]}
    />
  );
}
