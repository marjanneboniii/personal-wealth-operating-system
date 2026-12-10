import { Skeleton } from "@/components/ui/Card";

export default function Loading() {
  return (
    <div className="space-y-5" role="status" aria-label="در حال بارگذاری جریان نقدی">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-9 w-24 rounded-[var(--r-md)]" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28 w-full rounded-[var(--r-lg)]" />
        ))}
      </div>
      <Skeleton className="h-56 w-full rounded-[var(--r-lg)]" />
    </div>
  );
}
