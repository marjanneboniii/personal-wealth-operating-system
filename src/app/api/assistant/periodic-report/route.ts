import { NextResponse } from "next/server";
import { Decimal } from "@/domain/decimal";
import { buildPeriodicReviewInsight } from "@/features/assistant/periodicReviewEngine";
import { getFxRateHistory } from "@/features/fx/rates";
import {
  buildPeriodFinancialReport,
  parseReportPeriod,
  reportPeriodWindow,
} from "@/features/ledger/periodReport";
import { getRealizedPnl, getTransactions } from "@/features/ledger/queries";
import { getCurrentNetWorth } from "@/features/portfolio/service";
import { authenticateApi } from "@/lib/authGuard";
import { todayIso, toJalali } from "@/lib/format";
import { getLatestUsdIrtRateForUser } from "@/lib/fx";
import { isStablecoinSymbol } from "@/lib/stablecoins";

export const dynamic = "force-dynamic";

function parseMonthKey(raw: string | null): { y: number; m: number } | null {
  const match = raw ? /^(\d{4})-(\d{1,2})$/.exec(raw.trim()) : null;
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  return y >= 1300 && y <= 1500 && m >= 1 && m <= 12 ? { y, m } : null;
}

export async function GET(request: Request) {
  const auth = await authenticateApi(request);
  if (!auth.authenticated || !auth.user?.id) {
    return NextResponse.json({ ok: false, error: "احراز هویت لازم است." }, { status: 401 });
  }
  const userId = auth.user.id;
  const { searchParams } = new URL(request.url);

  const periodMonths = parseReportPeriod(searchParams.get("period") ?? "3");
  const nowJ = toJalali(todayIso());
  const picked = parseMonthKey(searchParams.get("month"));
  const endMonth =
    picked && (picked.y < nowJ.y || (picked.y === nowJ.y && picked.m <= nowJ.m))
      ? picked
      : { y: nowJ.y, m: nowJ.m };
  const periodWin = reportPeriodWindow(endMonth, periodMonths);

  const [nw, pnl, fx, fxHistory, txs] = await Promise.all([
    getCurrentNetWorth(userId),
    getRealizedPnl(userId),
    getLatestUsdIrtRateForUser(userId),
    getFxRateHistory("USD", "IRT", 400).catch(() => []),
    getTransactions({
      userId,
      from: periodWin.from,
      to: periodWin.to,
      sort: "old",
      limit: 5000,
    }),
  ]);

  const realizedStablecoinPnlToman = pnl.bySymbol
    .filter((s) => isStablecoinSymbol(s.symbol))
    .reduce((acc, s) => acc.add(s.pnlToman), Decimal.zero())
    .toFixed(0);

  const report = buildPeriodFinancialReport(txs, endMonth, periodMonths, fx.rate, {
    fxHistory: fxHistory.map((h) => ({ effectiveDate: h.effectiveDate, rate: h.rate })),
    liquidToman: nw.liquidToman,
    totalLiabilitiesToman: nw.totalLiabilitiesToman,
    realizedStablecoinPnlToman,
  });

  const insight = buildPeriodicReviewInsight(report);
  return NextResponse.json({ ok: true, insight });
}
