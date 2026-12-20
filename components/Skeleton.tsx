export function Skeleton({ className = "h-7 w-24" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block animate-pulse rounded-md bg-surface-subtle align-middle ${className}`}
    />
  );
}
