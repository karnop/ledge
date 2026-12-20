import { PageHeader } from "@/components/PageHeader";

interface PlaceholderPageProps {
  title: string;
  description: string;
  step: string;
  upcomingItems: string[];
}

export function PlaceholderPage({
  title,
  description,
  step,
  upcomingItems,
}: PlaceholderPageProps) {
  return (
    <div>
      <PageHeader title={title} description={description} />

      <div className="rounded-xl border border-border bg-surface p-6">
        <div className="inline-flex items-center rounded-full border border-sage-border bg-sage-soft px-2.5 py-0.5 text-xs font-medium text-sage">
          Planned in {step}
        </div>
        <p className="mt-3 text-sm text-muted">
          This section is scaffolded and ready for implementation. Upcoming
          capabilities:
        </p>
        <ul className="mt-4 space-y-2 text-sm text-foreground">
          {upcomingItems.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
