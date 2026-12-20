import { PlaceholderPage } from "@/components/PlaceholderPage";

export default function ProfitLossPage() {
  return (
    <PlaceholderPage
      title="Profit & Loss"
      description="Society-wide income, expenses, and net profit or loss."
      step="Step 11"
      upcomingItems={[
        "Log operational expenses and miscellaneous society income",
        "Live breakdown of Interest Earned, Fines, and Fees vs Deposit Interest and Expenses",
        "Filterable by Month, Financial Year, or All-Time",
      ]}
    />
  );
}
