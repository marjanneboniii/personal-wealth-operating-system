import { Skeleton } from "@/components/ui/Card";

export default function Loading() {
  return (
    <div className="space-y-5" role="status" aria-label="در حال بارگذاری گزارش ماهانه">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="h-10 w-32 rounded-[var(--r-md)]" />
      </div>
      <Skeleton className="h-40 w-full rounded-[var(--r-lg)]" />
      <Skeleton className="h-48 w-full rounded-[var(--r-lg)]" />
      <Skeleton className="h-48 w-full rounded-[var(--r-lg)]" />
    </div>
  );
}
