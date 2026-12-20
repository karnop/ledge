import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";

const summaryCards = [
  { label: "Active Members", value: "0", note: "Up to 500 capacity" },
  { label: "Total Deposits", value: "₹0", note: "Savings & RD" },
  { label: "Loans Outstanding", value: "₹0", note: "0 active loans" },
  { label: "Net Profit / Loss", value: "₹0", note: "Current financial year" },
];

const quickLinks = [
  { href: "/settings", label: "Configure Society Settings", step: "Step 3" },
  { href: "/members", label: "Add & Manage Members", step: "Step 4" },
  { href: "/savings", label: "Record Monthly Savings", step: "Step 6" },
  { href: "/loans", label: "Track Loans & EMIs", step: "Step 9" },
];

export default function OverviewPage() {
  return (
    <div>
      <PageHeader
        title="Overview"
        description="Real-time bookkeeping snapshot for Dhan Sanchay society."
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-border bg-surface p-5"
          >
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              {card.label}
            </p>
            <p className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {card.value}
            </p>
            <p className="mt-1 text-xs text-muted">{card.note}</p>
          </div>
        ))}
      </section>

      <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-6 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Workspace Ready
            </h2>
            <span className="rounded-full border border-sage-border bg-sage-soft px-2.5 py-0.5 text-xs font-medium text-sage">
              Step 1 Complete
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            The minimalist Sage Green shell and MongoDB connection layer are in
            place. Live society numbers, monthly collection progress, and
            overdue alerts will automatically populate here as each module is
            built.
          </p>
          <div className="mt-5 rounded-lg border border-border bg-surface-subtle px-4 py-3 text-xs text-muted">
            Tip: Copy <code className="font-mono text-foreground">.env.example</code> to{" "}
            <code className="font-mono text-foreground">.env.local</code> and set{" "}
            <code className="font-mono text-foreground">MONGODB_URI</code> to verify
            your database connection in the sidebar indicator.
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-foreground">
            Modules Roadmap
          </h2>
          <ul className="mt-4 divide-y divide-border">
            {quickLinks.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="group flex items-center justify-between py-2.5 text-sm text-foreground transition-colors hover:text-sage"
                >
                  <div>
                    <p className="font-medium">{item.label}</p>
                    <p className="text-xs text-muted">{item.step}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-sage" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
