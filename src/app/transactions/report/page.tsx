import { redirect } from "next/navigation";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function LegacyTransactionReportRedirect({ searchParams }: { searchParams: SearchParams }) {
  const sp = (await searchParams) ?? {};
  const qs = new URLSearchParams();
  if (typeof sp.month === "string" && sp.month) qs.set("month", sp.month);
  if (typeof sp.period === "string" && sp.period) qs.set("period", sp.period);
  const query = qs.toString();
  redirect(query ? `/periodic-reports?${query}` : "/periodic-reports");
}
