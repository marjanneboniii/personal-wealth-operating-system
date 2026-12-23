import { Skeleton } from "@/components/ui/Card";

export default function Loading() {
  return (
    <div className="space-y-5" role="status" aria-label="در حال بارگذاری پرداخت‌های دوره‌ای">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="h-9 w-28 rounded-[var(--r-md)]" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24 w-full rounded-[var(--r-lg)]" />
        <Skeleton className="h-24 w-full rounded-[var(--r-lg)]" />
      </div>
      <Skeleton className="h-48 w-full rounded-[var(--r-lg)]" />
    </div>
  );
}
