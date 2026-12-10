import { Skeleton } from "@/components/ui/Card";

export default function Loading() {
  return (
    <div className="space-y-5" role="status" aria-label="در حال بارگذاری اهداف">
      <Skeleton className="h-7 w-36" />
      <Skeleton className="h-32 w-full rounded-[var(--r-lg)]" />
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 w-full rounded-[var(--r-lg)]" />
        ))}
      </div>
    </div>
  );
}
