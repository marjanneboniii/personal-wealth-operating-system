import { Skeleton } from "@/components/ui/Card";

export default function Loading() {
  return (
    <div className="space-y-4" role="status" aria-label="در حال بارگذاری گزارش‌های دوره‌ای">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-9 w-36 rounded-[var(--r-md)]" />
      </div>
      <div className="grid gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <Skeleton className="h-10 w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      </div>
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-52 w-full rounded-2xl" />
      <Skeleton className="h-44 w-full rounded-2xl" />
    </div>
  );
}
