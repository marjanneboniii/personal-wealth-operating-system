import { Skeleton } from "@/components/ui/Card";

export default function Loading() {
  return (
    <div className="space-y-5" role="status" aria-label="در حال بارگذاری دارایی‌ها">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-10 w-24 rounded-[var(--r-md)]" />
      </div>
      <Skeleton className="h-36 w-full rounded-[var(--r-lg)]" />
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 w-full rounded-[var(--r-lg)]" />
        ))}
      </div>
    </div>
  );
}
