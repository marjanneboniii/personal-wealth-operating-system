import { Skeleton } from "@/components/ui/Card";

export default function Loading() {
  return (
    <div className="space-y-5" role="status" aria-label="در حال بارگذاری سبد دارایی">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-10 w-24 rounded-[var(--r-md)]" />
      </div>
      <Skeleton className="h-36 w-full rounded-[var(--r-lg)]" />
      <Skeleton className="h-44 w-full rounded-[var(--r-lg)]" />
      <div className="card divide-y overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
