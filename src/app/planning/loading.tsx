import { Skeleton } from "@/components/ui/Card";

export default function Loading() {
  return (
    <div className="space-y-5" role="status" aria-label="در حال بارگذاری پیش‌بینی مالی">
      <Skeleton className="h-7 w-36" />
      <Skeleton className="h-52 w-full rounded-[var(--r-lg)]" />
      <Skeleton className="h-40 w-full rounded-[var(--r-lg)]" />
    </div>
  );
}
