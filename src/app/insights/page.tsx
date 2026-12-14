import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { seedIfEmpty } from "@/db/seed";
import { getCashflow, getLiabilitiesTotal, countUnreviewed } from "@/features/ledger/queries";
import { getFlowByCategory } from "@/features/categories/service";
import { getCurrentNetWorth } from "@/features/portfolio/service";
import { listDebts, projectCashflow } from "@/features/planning/service";
import { computeDebtService, WINDOW_DAYS } from "@/features/planning/debtService";
import { isInstallmentOutstanding, isReceivable, remainingToman } from "@/features/planning/obligations";
import { resolveInstallmentToman } from "@/features/planning/installmentFx";
import { Alert, EmptyState, PageHeader, Progress, Section } from "@/components/ui/Card";
import FormattedMoney from "@/components/ui/FormattedMoney";
import Icon, { type IconName } from "@/components/ui/Icon";
import { D, Decimal } from "@/domain/decimal";
import { formatDaysUntil, formatMoney, formatNumber, formatPct, formatShortDate, jalaliMonthStartIso, todayIso, toJalali, faCount, toIrtMoney } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";
import { coverageGaps, gapHref, insuranceReminders } from "@/features/insurance/service";
import { reconcileMismatches } from "@/features/reconcile/service";
import { dataCoverage } from "@/features/coverage/service";
import CoverageRing from "@/components/ui/CoverageRing";

export const dynamic = "force-dynamic";

export const metadata = { title: "بینش‌ها" };

/**
 * بینش‌ها — System-driven observations.
 *
 * STRICT READ MODEL (§27, §58, §67):
 *   Read → Analyze → Explain → Alert.
 *
 * This page must never create a journal entry, posting, lot or account
 * mutation, and must never write derived state. It does not call
 * `getAnalyticsSummary()` — that engine is reserved for the wealth page,
 * and run tracking is an explicit mutation (`recordAnalyticsRun` /
 * `fetchAnalyticsSummaryAction`), never a page render. All figures come
 * from existing read primitives:
 *   getCurrentNetWorth · getCashflow · getFlowByCategory ·
 *   listDebts · projectCashflow · getLiabilitiesTotal · countUnreviewed
 * and pure derivations of them (computeDebtService).
 */

type Insight = {
  tone: "pos" | "warn" | "neg" | "info";
  icon: IconName;
  title: string;
  body: string;
  href?: string;
  action?: string;
};

type HealthKpi = {
  key: string;
  icon: IconName;
  label: string;
  value: string;
  tone: "up" | "neutral" | "warn" | "down";
  statusLabel: string;
  hint: string;
  meterPct: number;
};

const SEV_LABEL: Record<Insight["tone"], string> = {
  neg: "فوری",
  warn: "هشدار",
  info: "اطلاع",
  pos: "سالم",
};

export default async function InsightsPage() {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id ?? null;
  await seedIfEmpty();

  const today = todayIso();
  const [nw, flow, categories, debts, projection, liabilities, unreviewed, fx, gaps, mismatches, coverage, insurance] = await Promise.all([
    getCurrentNetWorth(),
    getCashflow(6),
    getFlowByCategory(3),
    listDebts(),
    projectCashflow(12),
    getLiabilitiesTotal(),
    countUnreviewed(),
    getLatestUsdIrtRate(),
    userId ? coverageGaps(userId).catch(() => []) : Promise.resolve([]),
    userId ? reconcileMismatches(userId).catch(() => []) : Promise.resolve([]),
    userId ? dataCoverage(userId).catch(() => null) : Promise.resolve(null),
    userId ? insuranceReminders(userId, today, today).catch(() => ({ premiums: [], expiring: [] })) : Promise.resolve({ premiums: [], expiring: [] }),
  ]);
  const toIrt = (usd: string | number) => toIrtMoney(usd, fx.rate);

  /* ── Financial health ─────────────────────────────────────────── */

  const totalAssets = D(nw.totalAssets);
  const totalLiabilities = D(liabilities);
  const liquid = D(nw.liquid);

  // Debt-to-asset ratio
  const debtRatio = totalAssets.isZero() ? Decimal.zero() : totalLiabilities.div(totalAssets).mul(100);

  // Exclude the incomplete current Jalali month from averages & MoM deltas
  // (falling back to all months only when no completed month exists yet).
  const currentMonthStart = jalaliMonthStartIso(today);
  const completedOutflowMonths = flow.filter((f) => f.month < currentMonthStart && Number(f.outflow) > 0);
  const monthsWithFlow = completedOutflowMonths.length > 0 ? completedOutflowMonths : flow.filter((f) => Number(f.outflow) > 0);
  const avgOutflow = monthsWithFlow.length
    ? Decimal.sum(monthsWithFlow.map((f) => f.outflow)).div(String(monthsWithFlow.length))
    : Decimal.zero();
  // FROZEN Toman average of the same past outflows — valid only when every
  // outflow entry of the window carries its commit-time FX snapshot.
  const outflowCovered = monthsWithFlow.length > 0 && monthsWithFlow.every((f) => f.outflowEntries === f.outflowEntriesSnap);
  const avgOutflowToman = outflowCovered
    ? monthsWithFlow.reduce((sum, f) => sum.add(D(f.outflowToman ?? "0")), Decimal.zero()).div(String(monthsWithFlow.length)).toFixed(0)
    : null;

  // Installments vs income — what share of a month's income is already promised.
  const service = computeDebtService({ today, rate: fx.rate, debts, cashflow: flow });
  const serviceRatio = service.ratioPct != null ? D(service.ratioPct) : null;

  // Liquidity runway: include mandatory monthly installments alongside average
  // living expenses, and compute in Toman when covered.
  const monthlyBurnToman = avgOutflowToman
    ? D(avgOutflowToman).add(service.monthlyInstallmentsToman)
    : fx.rate && D(fx.rate).gt(0) && !avgOutflow.isZero()
      ? avgOutflow.mul(fx.rate).add(service.monthlyInstallmentsToman)
      : null;
  const runwayMonths = monthlyBurnToman && monthlyBurnToman.gt(0)
    ? D(nw.liquidToman).div(monthlyBurnToman)
    : avgOutflow.isZero()
      ? null
      : liquid.div(avgOutflow);

  // Savings rate over the window (use frozen Toman when fully covered)
  const totalIn = Decimal.sum(flow.map((f) => f.inflow));
  const totalOut = Decimal.sum(flow.map((f) => f.outflow));
  const windowInCovered = flow.length > 0 && flow.every((f) => f.inflowEntries === f.inflowEntriesSnap);
  const windowOutCovered = flow.length > 0 && flow.every((f) => f.outflowEntries === f.outflowEntriesSnap);
  const totalInToman = windowInCovered ? Decimal.sum(flow.map((f) => f.inflowToman ?? "0")) : null;
  const totalOutToman = windowOutCovered ? Decimal.sum(flow.map((f) => f.outflowToman ?? "0")) : null;
  const savingsRate = totalInToman && totalOutToman
    ? (totalInToman.isZero() ? Decimal.zero() : totalInToman.sub(totalOutToman).div(totalInToman).mul(100))
    : (totalIn.isZero() ? Decimal.zero() : totalIn.sub(totalOut).div(totalIn).mul(100));

  const liquidShare = totalAssets.isZero() ? Decimal.zero() : liquid.div(totalAssets).mul(100);

  /* ── Spending analysis ────────────────────────────────────────── */

  const spendTotal = Decimal.sum(categories.map((c) => c.total));
  const spendTotalTomanAllFrozen =
    categories.length > 0 && categories.every((c) => c.entries > 0 && c.entries === c.entriesWithSnap && D(c.totalToman).gt(0));
  const spendTotalToman = spendTotalTomanAllFrozen
    ? categories.reduce((sum, c) => sum.add(D(c.totalToman)), Decimal.zero()).toFixed(0)
    : null;
  const topCategories = [...categories].sort((a, b) => Number(b.total) - Number(a.total)).slice(0, 6);

  // Month-over-month expense movement: compare the last two CONSECUTIVE completed Jalali months.
  const completedFlow = flow.filter((f) => f.month < currentMonthStart);
  const lastTwo = completedFlow.slice(-2);
  const isConsecutiveJalali =
    lastTwo.length === 2 &&
    (() => {
      const a = toJalali(lastTwo[0].month);
      const b = toJalali(lastTwo[1].month);
      return (b.y - a.y) * 12 + (b.m - a.m) === 1;
    })();
  const spendDelta =
    isConsecutiveJalali && Number(lastTwo[0].outflow) > 0
      ? (() => {
          const prevFrozen = lastTwo[0].outflowEntries === lastTwo[0].outflowEntriesSnap && lastTwo[0].outflowToman;
          const currFrozen = lastTwo[1].outflowEntries === lastTwo[1].outflowEntriesSnap && lastTwo[1].outflowToman;
          if (prevFrozen && currFrozen && D(lastTwo[0].outflowToman!).gt(0)) {
            return D(lastTwo[1].outflowToman!).sub(lastTwo[0].outflowToman!).div(lastTwo[0].outflowToman!).mul(100);
          }
          return D(lastTwo[1].outflow).sub(lastTwo[0].outflow).div(lastTwo[0].outflow).mul(100);
        })()
      : null;

  /* ── Asset concentration ──────────────────────────────────────── */

  const byClass = [...nw.byClass].sort((a, b) => Number(b.value) - Number(a.value));
  const topClass = byClass[0] ?? null;

  /* ── Alerts (derived, never stored) ───────────────────────────── */

  const insights: Insight[] = [];

  const deficit = projection.points.find((p) => p.deficit);
  if (deficit) {
    insights.push({
      tone: "neg",
      icon: "alert",
      title: "کسری نقدینگی پیش‌بینی می‌شود",
      body: `اگر برنامه‌ها و اقساط طبق زمان‌بندی فعلی پیش بروند، در ${formatShortDate(deficit.month)} نقدینگی شما منفی می‌شود.`,
      href: "/planning",
      action: "دیدن پیش‌بینی",
    });
  }

  const overdue = debts
    .filter((d) => !isReceivable(d.direction))
    .flatMap((d) => d.installments.filter((i) => isInstallmentOutstanding(i.status) && i.dueDate < today));
  if (overdue.length > 0) {
    const overdueToman = overdue.reduce((sum, i) => {
      const toman = resolveInstallmentToman(i, fx.rate);
      if (toman == null) return sum;
      return sum.add(remainingToman({ status: i.status, amountToman: toman, paidToman: i.paidToman }));
    }, Decimal.zero());
    const overdueLabel = overdueToman.gt(0)
      ? formatMoney(overdueToman.toFixed(0), "IRT")
      : toIrt(Decimal.sum(overdue.map((i) => i.amountBase)).toString()) ?? formatMoney(Decimal.sum(overdue.map((i) => i.amountBase)).toString());
    insights.push({
      tone: "neg",
      icon: "clock",
      title: `${faCount(overdue.length)} قسط سررسید گذشته دارید`,
      body: `مجموع ${overdueLabel} در انتظار پرداخت است.`,
      href: "/debts/installments",
      action: "مشاهده اقساط",
    });
  }

  if (debtRatio.gt("50")) {
    insights.push({
      tone: "warn",
      icon: "scale",
      title: "نسبت بدهی به دارایی بالاست",
      body: `بدهی‌های شما ${formatPct(debtRatio.toFixed(1), 1)} از کل دارایی‌ها را تشکیل می‌دهند. کاهش این نسبت، انعطاف مالی شما را بیشتر می‌کند.`,
      href: "/debts",
      action: "مدیریت بدهی",
    });
  }

  if (serviceRatio && serviceRatio.gt("40")) {
    insights.push({
      tone: "warn",
      icon: "calendar",
      title: "اقساط سهم بزرگی از درآمد را گرفته است",
      body: `در ${faCount(WINDOW_DAYS)} روز آینده، به‌طور میانگین ${formatPct(serviceRatio.toFixed(0), 0)} از درآمد ماهانه‌تان صرف قسط می‌شود. پیش از بدهی تازه، به این عدد نگاه کنید.`,
      href: "/debts/installments",
      action: "مشاهده اقساط",
    });
  }

  if (runwayMonths && runwayMonths.lt("3")) {
    insights.push({
      tone: "warn",
      icon: "wallet",
      title: "ذخیره نقدی کمتر از سه ماه است",
      body: `با میانگین هزینه ماهانه فعلی، نقدینگی شما حدود ${formatNumber(runwayMonths.toFixed(1), { decimals: 1 })} ماه دوام می‌آورد.`,
      href: "/accounts",
      action: "بررسی حساب‌ها",
    });
  }

  if (topClass && Number(topClass.share) > 60) {
    insights.push({
      tone: "warn",
      icon: "pie",
      title: "تمرکز دارایی بالاست",
      body: `${formatPct(Number(topClass.share), 1)} از دارایی‌های شما در «${topClass.className}» است. تمرکز زیاد، نوسان ثروت را بیشتر می‌کند.`,
      href: "/portfolio",
      action: "بررسی سبد",
    });
  }

  if (spendDelta && spendDelta.gt("25")) {
    insights.push({
      tone: "warn",
      icon: "trend-up",
      title: "هزینه‌های ماه اخیر جهش داشته است",
      body: `هزینه ماه گذشته نسبت به ماه پیش از آن ${formatPct(spendDelta.toFixed(0), 0)} بیشتر شده است.`,
      href: "/cash-flow",
      action: "تحلیل جریان نقدی",
    });
  }

  if (unreviewed > 0) {
    insights.push({
      tone: "info",
      icon: "check",
      title: `${faCount(unreviewed)} رکورد درون‌ریزی‌شده بازبینی نشده است`,
      body: "پیش از اتکا به گزارش‌ها، این رکوردها را تأیید کنید.",
      href: "/transactions?review=unreviewed",
      action: "بازبینی",
    });
  }

  // Books that disagree with the bank make every other figure on this page suspect.
  if (mismatches.length > 0) {
    insights.push({
      tone: "warn",
      icon: "scale",
      title: `موجودی ${faCount(mismatches.length)} حساب با بانک یکی نیست`,
      body: "احتمالاً تراکنشی ثبت نشده است؛ تا تطبیق نشود، مانده‌ها و گزارش‌ها کامل نیستند.",
      href: "/accounts/reconcile",
      action: "تطبیق",
    });
  }

  const uninsuredCars = gaps.filter((g) => g.kind === "vehicle_no_third_party");
  if (uninsuredCars.length > 0) {
    insights.push({
      tone: "neg",
      icon: "shield",
      title: uninsuredCars.length === 1 ? `${uninsuredCars[0].subject}: ${uninsuredCars[0].title}` : `بیمه‌ی شخص ثالث ${faCount(uninsuredCars.length)} خودرو فعال نیست`,
      body: "رانندگی بدون بیمه‌ی شخص ثالث جریمه دارد و خسارت طرف مقابل با شماست.",
      // Straight into the form, already set to third-party for that car.
      href: uninsuredCars.length === 1 ? gapHref(uninsuredCars[0]) : "/insurance",
      action: "ثبت بیمه",
    });
  }
  const homeGaps = gaps.filter((g) => g.kind !== "vehicle_no_third_party");
  if (homeGaps.length > 0) {
    insights.push({
      tone: "warn",
      icon: "shield",
      title:
        homeGaps.length === 1
          ? `${homeGaps[0].subject}: ${homeGaps[0].title}`
          : homeGaps.every((g) => g.kind === "property_uninsured")
            ? `${faCount(homeGaps.length)} ملک بیمه‌ی آتش‌سوزی ندارد`
            : `بیمه‌ی ${faCount(homeGaps.length)} ملک کافی نیست`,
      body: homeGaps[0].kind === "property_underinsured" ? "هنگام تمدید، سرمایه‌ی بیمه را به ارزش روز برسانید." : "حق بیمه‌ی آتش‌سوزی کسر کوچکی از ارزش ملک است.",
      href: homeGaps.length === 1 ? gapHref(homeGaps[0]) : "/insurance",
      action: homeGaps[0].kind === "property_underinsured" ? "بیمه‌نامه‌ها" : "ثبت بیمه",
    });
  }
  // A policy about to end (or just ended, unrenewed) — the same reminder «بیمه‌نامه‌ها» shows.
  for (const p of insurance.expiring) {
    const days = p.endDate ? Math.round((Date.parse(`${p.endDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : 0;
    insights.push({
      tone: days < 0 ? "neg" : "warn",
      icon: "shield",
      title: days < 0 ? `«${p.title}» تمام شده است` : `«${p.title}» ${formatDaysUntil(days)} تمام می‌شود`,
      body: "با تمدید، حق بیمه‌ی دوره‌ی تازه یادآوری می‌شود.",
      href: `/insurance#policy-${p.id}`,
      action: "تمدید",
    });
  }

  if (savingsRate.gte("20") && !totalIn.isZero()) {
    insights.push({
      tone: "pos",
      icon: "trend-up",
      title: "نرخ پس‌انداز شما سالم است",
      body: `در بازه اخیر ${formatPct(savingsRate.toFixed(1), 1)} از درآمدتان باقی مانده است.`,
      href: "/net-worth",
      action: "دیدن رشد ثروت",
    });
  }

  /* ── Executive Pulse & Health KPI Cards ──────────────────────── */

  const urgentCount = insights.filter((n) => n.tone === "neg").length;
  const warnCount = insights.filter((n) => n.tone === "warn").length;
  const infoCount = insights.filter((n) => n.tone === "info").length;
  const posCount = insights.filter((n) => n.tone === "pos").length;
  const attentionCount = urgentCount + warnCount + infoCount;
  const topPriority = insights.find((n) => n.tone !== "pos" && n.href) ?? null;

  const pulseTone: "pos" | "warn" | "neg" = urgentCount > 0 ? "neg" : warnCount > 0 ? "warn" : "pos";
  const pulseLabel =
    urgentCount > 0 ? "نیاز به اقدام فوری" : warnCount > 0 ? "نیازمند توجه و بررسی" : "وضعیت متعادل و سالم";
  const pulseHeadline =
    urgentCount > 0
      ? `${faCount(urgentCount)} مورد فوری نیازمند اقدام برای حفظ نقدینگی یا پوشش بیمه`
      : warnCount > 0
        ? posCount > 0
          ? `${faCount(warnCount)} هشدار مالی و ${faCount(posCount)} نقطه قوت در وضعیت امروز`
          : `${faCount(warnCount)} هشدار مالی نیازمند بررسی در وضعیت امروز`
        : "جریان نقدینگی، بدهی‌ها و پوشش بیمه‌ای در وضعیت متعادل و امن است";

  const debtTone: HealthKpi["tone"] = debtRatio.gt("50") ? "down" : debtRatio.gt("30") ? "warn" : "up";
  const serviceTone: HealthKpi["tone"] = serviceRatio
    ? serviceRatio.gt("40")
      ? "down"
      : serviceRatio.gt("30")
        ? "warn"
        : "up"
    : "neutral";
  const savingsTone: HealthKpi["tone"] = savingsRate.gte("15") ? "up" : savingsRate.gte("0") ? "neutral" : "down";
  const runwayTone: HealthKpi["tone"] = runwayMonths
    ? runwayMonths.gte("6")
      ? "up"
      : runwayMonths.gte("3")
        ? "warn"
        : "down"
    : "neutral";
  const liquidTone: HealthKpi["tone"] = liquidShare.gte("15") ? "up" : "neutral";

  const statusText = (t: HealthKpi["tone"], hasVal = true) =>
    !hasVal ? "بدون داده" : t === "up" ? "سالم" : t === "down" ? "نیاز به توجه" : t === "warn" ? "در مرز هشدار" : "متعادل";

  const clampPct = (n: number) => Math.max(8, Math.min(100, Math.round(n)));

  const healthKpis: HealthKpi[] = [
    {
      key: "debt",
      icon: "scale",
      label: "نسبت بدهی به دارایی",
      value: formatPct(debtRatio.toFixed(1), 1),
      tone: debtTone,
      statusLabel: statusText(debtTone),
      hint: toIrt(totalLiabilities.toString()) ?? formatMoney(totalLiabilities.toString()),
      meterPct: clampPct(debtRatio.toNumber()),
    },
    {
      key: "service",
      icon: "calendar",
      label: "نسبت اقساط به درآمد",
      value: serviceRatio ? formatPct(serviceRatio.toFixed(1), 1) : "—",
      tone: serviceTone,
      statusLabel: statusText(serviceTone, serviceRatio != null),
      hint:
        service.monthlyIncomeToman == null
          ? "درآمدی در ۶ ماه اخیر ثبت نشده"
          : service.installmentsInWindow === 0
            ? `قسطی در ${faCount(WINDOW_DAYS)} روز آینده نیست`
            : `قسط ماهانه ${formatMoney(service.monthlyInstallmentsToman, "IRT")} از درآمد ${service.incomeFrozen ? "" : "≈ "}${formatMoney(service.monthlyIncomeToman, "IRT")}`,
      meterPct: serviceRatio ? clampPct(serviceRatio.toNumber()) : 12,
    },
    {
      key: "savings",
      icon: "trend-up",
      label: "نرخ پس‌انداز",
      value: formatPct(savingsRate.toFixed(1), 1),
      tone: savingsTone,
      statusLabel: statusText(savingsTone, !totalIn.isZero()),
      hint: "بازه ۶ ماه اخیر",
      meterPct: clampPct(Math.max(0, savingsRate.toNumber())),
    },
    {
      key: "runway",
      icon: "wallet",
      label: "دوام نقدینگی",
      value: runwayMonths ? `${formatNumber(runwayMonths.toFixed(1), { decimals: 1 })} ماه` : "—",
      tone: runwayTone,
      statusLabel: statusText(runwayTone, runwayMonths != null),
      hint: avgOutflow.isZero()
        ? "هزینه ثبت‌شده‌ای نیست"
        : `میانگین هزینه ${avgOutflowToman ? formatMoney(avgOutflowToman, "IRT") : toIrt(avgOutflow.toString()) ?? formatMoney(avgOutflow.toString())}`,
      meterPct: runwayMonths ? clampPct((runwayMonths.toNumber() / 12) * 100) : 12,
    },
    {
      key: "liquid",
      icon: "coins",
      label: "سهم دارایی نقدشونده",
      value: formatPct(liquidShare.toFixed(1), 1),
      tone: liquidTone,
      statusLabel: statusText(liquidTone),
      hint: toIrt(liquid.toString()) ?? formatMoney(liquid.toString()),
      meterPct: clampPct(liquidShare.toNumber()),
    },
  ];

  return (
    <div className="ins-page">
      <PageHeader title="بینش‌ها" subtitle="تحلیل لحظه‌ای سلامت مالی، هشدارها، پوشش داده و ترکیب ثروت" />

      {/* ── Dark Ink Executive Financial Pulse Hero ── */}
      <section className="ins-hero" aria-label="خلاصه وضعیت بینش‌ها">
        <div className="ins-hero-top">
          <div className="ins-hero-copy">
            <span className="ins-hero-eyebrow">
              <span className="ins-hero-dot" aria-hidden="true" />
              نبض مالی امروز
              <span className="ins-hero-pulse" data-tone={pulseTone}>
                {pulseLabel}
              </span>
            </span>
            <h2 className="ins-hero-title">{pulseHeadline}</h2>
            <p className="ins-hero-sub">
              شاخص‌ها به‌صورت زنده از دفتر کل، سبد دارایی، بدهی‌ها و بیمه‌نامه‌های شما محاسبه می‌شوند.
            </p>
          </div>
          <div className="ins-hero-actions">
            {topPriority && topPriority.href && (
              <Link href={topPriority.href} className="ins-hero-cta">
                {topPriority.action ?? "رسیدگی"}
                <Icon name="arrow-start" size={14} />
              </Link>
            )}
            <Link href="/assistant" className={topPriority ? "ins-hero-cta-sec" : "ins-hero-cta"}>
              <Icon name="sparkle" size={14} />
              مشاوره با دستیار
            </Link>
          </div>
        </div>

        <dl className="ins-hero-kpis">
          <div className="ins-hero-kpi" data-tone="mint">
            <dt className="ins-hero-kpi-label">ارزش خالص فعلی</dt>
            <dd className="ins-hero-kpi-val num money-nowrap" dir="rtl">
              <FormattedMoney value={nw.netWorthToman ? formatMoney(nw.netWorthToman, "IRT") : toIrt(nw.netWorth) ?? formatMoney(nw.netWorth)} />
            </dd>
            {fx.rate && (
              <dd className="ins-hero-kpi-sub num money-nowrap" dir="rtl">
                <FormattedMoney value={`≈ ${formatMoney(nw.netWorth)}`} />
              </dd>
            )}
          </div>
          <div className="ins-hero-kpi" data-tone={urgentCount > 0 ? "amber" : "teal"}>
            <dt className="ins-hero-kpi-label">وضعیت هشدارها</dt>
            <dd className="ins-hero-kpi-val" dir="rtl">
              {attentionCount > 0 ? `${faCount(attentionCount)} مورد نیازمند بررسی` : "بدون هشدار فعال"}
            </dd>
            <dd className="ins-hero-kpi-sub">
              {urgentCount > 0 ? `${faCount(urgentCount)} مورد فوری` : "بدون مورد فوری"}
              {posCount > 0 ? ` · ${faCount(posCount)} نقطه قوت` : ""}
            </dd>
          </div>
          <div className="ins-hero-kpi" data-tone="sky">
            <dt className="ins-hero-kpi-label">پوشش و کیفیت داده</dt>
            <dd className="ins-hero-kpi-val num" dir="rtl">
              {coverage && coverage.total > 0 ? formatPct(coverage.percent, 0) : "—"}
            </dd>
            <dd className="ins-hero-kpi-sub">
              {coverage && coverage.total > 0
                ? coverage.percent >= 100
                  ? "داده‌ها کامل و دقیق"
                  : `${faCount(coverage.total - coverage.passed)} مورد برای تکمیل`
                : "ارزیابی پوشش در دسترس نیست"}
            </dd>
          </div>
        </dl>
      </section>

      {/* ── سلامت مالی (5 Kashi 2.0 KPI Tiles) ── */}
      <section className="ins-health-sec" id="insights-health">
        <div className="section-head">
          <h2>سلامت مالی</h2>
          <span className="section-hint">نسبت‌های کلیدی بر مبنای ۶ ماه گذشته و ترازنامه امروز</span>
        </div>
        <div className="ins-kpi-grid">
          {healthKpis.map((k) => (
            <article key={k.key} className="ins-kpi-tile" data-tone={k.tone}>
              <div className="ins-kpi-top">
                <span className="ins-kpi-icon" aria-hidden="true">
                  <Icon name={k.icon} size={16} />
                </span>
                <span className="ins-status-pill">{k.statusLabel}</span>
              </div>
              <div className="ins-kpi-body">
                <span className="ins-kpi-label">{k.label}</span>
                <b className="ins-kpi-val" dir="rtl">
                  {k.value}
                </b>
                <span className="ins-kpi-hint" dir="rtl">
                  {k.hint}
                </span>
              </div>
              <span className="ins-kpi-meter" aria-hidden="true">
                <i style={{ width: `${k.meterPct}%` }} />
              </span>
            </article>
          ))}
        </div>
      </section>

      {/* ── هشدارها و پوشش داده ── */}
      <div className="ins-top-grid">
        <Section id="insights-alerts" title="هشدارها">
          {insights.length === 0 ? (
            <Alert tone="pos" title="هشداری نیست">
              ریسک نقدینگی، تمرکز دارایی یا قسط معوقی دیده نشد.
            </Alert>
          ) : (
            <div>
              <div className="ins-alert-summary" aria-label="تفکیک وضعیت هشدارها">
                {urgentCount > 0 && (
                  <span className="ins-sev-chip" data-tone="neg">
                    {faCount(urgentCount)} فوری
                  </span>
                )}
                {warnCount > 0 && (
                  <span className="ins-sev-chip" data-tone="warn">
                    {faCount(warnCount)} هشدار
                  </span>
                )}
                {infoCount > 0 && (
                  <span className="ins-sev-chip" data-tone="info">
                    {faCount(infoCount)} اطلاع
                  </span>
                )}
                {posCount > 0 && (
                  <span className="ins-sev-chip" data-tone="pos">
                    {faCount(posCount)} سالم
                  </span>
                )}
              </div>
              <ul className="ins-alert-list">
                {insights.map((n, i) => (
                  <li key={i} className="ins-alert-card" data-tone={n.tone}>
                    <span className="ins-alert-icon" aria-hidden="true">
                      <Icon name={n.icon} size={18} />
                    </span>
                    <div className="ins-alert-body">
                      <div className="ins-alert-head">
                        <b className="ins-alert-title">{n.title}</b>
                        <span className="ins-alert-badge">{SEV_LABEL[n.tone]}</span>
                      </div>
                      <p className="ins-alert-text">{n.body}</p>
                    </div>
                    {n.href && (
                      <Link href={n.href} className="ins-alert-cta">
                        {n.action}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        {/* ── پوشش داده: how much of the picture the numbers above stand on ── */}
        {coverage && coverage.total > 0 && (
          <Section id="data-coverage" title="پوشش داده">
            <div className="ins-coverage-card">
              <div className="ins-coverage-head">
                <CoverageRing percent={coverage.percent} size={58} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-[length:var(--fs-sm)]">
                      {coverage.percent >= 100 ? "داده‌ها کامل است" : `${faCount(coverage.total - coverage.passed)} مورد ناقص`}
                    </b>
                    <span
                      className="ins-status-pill"
                      style={{
                        background: coverage.percent >= 100 ? "var(--positive-soft)" : "var(--warning-soft)",
                        color: coverage.percent >= 100 ? "var(--positive)" : "var(--warning)",
                      }}
                    >
                      {formatPct(coverage.percent, 0)}
                    </span>
                  </div>
                  <span className="muted mt-0.5 block text-[length:var(--fs-xs)]">گزارش‌ها به اندازه‌ی همین داده‌ها دقیق‌اند.</span>
                </div>
              </div>
              {coverage.checks.some((c) => !c.ok) && (
                <ul className="ins-cov-list" role="list">
                  {coverage.checks
                    .filter((c) => !c.ok)
                    .map((c) => (
                      <li key={c.key} className="ins-cov-row">
                        <span className="flow-icon" aria-hidden="true" style={{ background: "var(--warning-soft)", color: "var(--warning)" }}>
                          <Icon name={c.icon} size={15} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[length:var(--fs-sm)] font-medium leading-snug">{c.detail ?? c.label}</p>
                        </div>
                        <Link href={c.href} className="btn btn-soft !min-h-10 shrink-0 !px-3 !py-1.5 text-[length:var(--fs-xs)]">
                          {c.action}
                        </Link>
                      </li>
                    ))}
                </ul>
              )}
              {coverage.passed > 0 && (
                <div className="ins-cov-done-wrap" aria-label="موارد تکمیل‌شده">
                  {coverage.checks
                    .filter((c) => c.ok)
                    .map((c) => (
                      <span key={c.key} className="ins-cov-done-pill">
                        <Icon name="check" size={12} />
                        {c.label}
                      </span>
                    ))}
                </div>
              )}
            </div>
          </Section>
        )}
      </div>

      {/* ── تحلیل هزینه و ترکیب دارایی ── */}
      <div className="ins-analytics-grid">
        <Section id="insights-spending" title="تحلیل هزینه" hint="سه ماه اخیر، بر اساس دسته‌بندی سند">
          {topCategories.length === 0 ? (
            <div className="card">
              <EmptyState icon="cashflow" title="هزینه‌ای در این بازه ثبت نشده است" body="با ثبت تراکنش‌های هزینه، تحلیل دسته‌بندی اینجا ساخته می‌شود." />
            </div>
          ) : (
            <div className="ins-panel-card">
              <div className="ins-panel-head">
                <div className="flex items-center gap-2">
                  <span className="ins-kpi-icon" aria-hidden="true" style={{ background: "var(--negative-soft)", color: "var(--negative)" }}>
                    <Icon name="cashflow" size={16} />
                  </span>
                  <div>
                    <span className="muted block text-[length:var(--fs-micro)]">مجموع هزینه ۳ ماه اخیر</span>
                    <b className="num text-[length:var(--fs-sm)]" dir="rtl">
                      {spendTotalToman ? formatMoney(spendTotalToman, "IRT") : toIrt(spendTotal.toString()) ?? formatMoney(spendTotal.toString())}
                    </b>
                  </div>
                </div>
                {spendDelta && (
                  <span
                    className="ins-sev-chip num"
                    data-tone={spendDelta.gt("15") ? "warn" : spendDelta.lt("-5") ? "pos" : "info"}
                    dir="rtl"
                  >
                    {spendDelta.gt("0") ? "+" : ""}
                    {formatPct(spendDelta.toFixed(0), 0)} نسبت به ماه قبل
                  </span>
                )}
              </div>
              <ul className="ins-spend-list">
                {topCategories.map((c) => {
                  const shareNum = spendTotal.isZero() ? 0 : D(c.total).div(spendTotal).mul(100).toNumber();
                  // FROZEN Toman (commit-time snapshot) when every entry of this
                  // category is snapshot-covered — never re-derived via the
                  // current rate; dynamic «≈» only for legacy rows without a freeze.
                  const frozen = c.entries > 0 && c.entries === c.entriesWithSnap && D(c.totalToman).gt(0);
                  return (
                    <li key={c.categoryId} className="ins-spend-row">
                      <div className="ins-spend-top">
                        <div className="ins-spend-title">
                          <b className="truncate text-[length:var(--fs-sm)]">{c.name}</b>
                          {c.parentName && <span className="ins-parent-pill">{c.parentName}</span>}
                        </div>
                        <span className="flex shrink-0 items-baseline gap-2">
                          <span className="num muted text-[length:var(--fs-xs)]" dir="rtl">
                            {formatPct(shareNum, 1)}
                          </span>
                          <span className="flex flex-col items-end">
                            <span className="num text-[length:var(--fs-sm)] font-bold money-nowrap" dir="rtl">
                              {frozen ? formatMoney(c.totalToman, "IRT") : toIrt(c.total) ?? formatMoney(c.total)}
                            </span>
                            {(frozen || fx.rate) && (
                              <span className="muted num text-[length:var(--fs-micro)]" dir="rtl">
                                ≈ {formatMoney(c.total)}
                              </span>
                            )}
                          </span>
                        </span>
                      </div>
                      <Progress value={shareNum} aria-label={`سهم ${c.name}`} />
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Section>

        <Section id="insights-assets" title="تحلیل دارایی" hint="تمرکز و پراکندگی ثروت شما">
          {byClass.length === 0 ? (
            <div className="card">
              <EmptyState icon="portfolio" title="دارایی‌ای برای تحلیل نیست" body="با ثبت دارایی، تحلیل تمرکز و ترکیب اینجا ساخته می‌شود." />
            </div>
          ) : (
            <div className="ins-panel-card">
              <div className="ins-panel-head">
                <div className="flex items-center gap-2">
                  <span className="ins-kpi-icon" aria-hidden="true" style={{ background: "var(--positive-soft)", color: "var(--positive)" }}>
                    <Icon name="portfolio" size={16} />
                  </span>
                  <div>
                    <span className="muted block text-[length:var(--fs-micro)]">کل دارایی‌های ناخالص</span>
                    <b className="num text-[length:var(--fs-sm)]" dir="rtl">
                      {toIrt(nw.totalAssets) ?? formatMoney(nw.totalAssets)}
                    </b>
                  </div>
                </div>
                {topClass && (
                  <span className="ins-sev-chip" data-tone={Number(topClass.share) > 60 ? "warn" : "pos"}>
                    بیشترین سهم: {topClass.className}
                  </span>
                )}
              </div>

              <div className="ins-alloc-bar" role="img" aria-label="نوار ترکیب دارایی‌ها">
                {byClass.map((c) => (
                  <span
                    key={c.className}
                    className="ins-alloc-seg"
                    style={{
                      background: c.color,
                      flexGrow: Math.max(1, Number(c.share)),
                    }}
                    title={`${c.className}: ${formatPct(Number(c.share), 1)}`}
                  />
                ))}
              </div>

              <ul className="ins-asset-list">
                {byClass.map((c) => (
                  <li key={c.className} className="ins-asset-row">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <i className="ins-asset-swatch" style={{ background: c.color }} aria-hidden="true" />
                      <span className="truncate text-[length:var(--fs-sm)] font-semibold">{c.className}</span>
                    </div>
                    <span className="flex shrink-0 items-baseline gap-2.5">
                      <span className="flex flex-col items-end">
                        <span className="num text-[length:var(--fs-sm)] font-bold money-nowrap" dir="rtl">
                          {toIrt(c.value) ?? formatMoney(c.value)}
                        </span>
                        {fx.rate && (
                          <span className="muted num text-[length:var(--fs-micro)]" dir="rtl">
                            ≈ {formatMoney(c.value)}
                          </span>
                        )}
                      </span>
                      <span className="num ins-parent-pill w-12 justify-center" dir="rtl">
                        {formatPct(Number(c.share), 1)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}
