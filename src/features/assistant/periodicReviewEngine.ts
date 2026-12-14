import type { PeriodFinancialReport, ReportPeriodMonths } from "@/features/ledger/periodReport";

export type PeriodicPrescriptionAction = "ask_chat" | "open_loop" | "open_section";

export type PeriodicPrescription = {
  id: string;
  severity: "critical" | "warning" | "opportunity" | "good";
  title: string;
  metricBadge: string;
  detail: string;
  actionLabel: string;
  actionType: PeriodicPrescriptionAction;
  chatPrompt?: string;
  targetSection?: "strategy" | "debt_financing" | "scenarios" | "goals_review" | "decisions";
};

export type PeriodicReviewInsight = {
  periodMonths: ReportPeriodMonths;
  periodLabel: string;
  from: string;
  to: string;
  totalDays: number;
  kpis: {
    incomeToman: number;
    expenseToman: number;
    netSavingsToman: number;
    debtPaidToman: number;
    plannedPurchaseToman: number;
    savingsRatePct: number | null;
    avgMonthlyExpenseToman: number;
    avgMonthlyIncomeToman: number;
    totalExpenseUsd: number;
    totalIncomeUsd: number;
    runwayMonths: number | null;
    dsrPct: number | null;
    expenseCoveragePct: number | null;
  };
  trajectory: {
    direction: "increasing" | "decreasing" | "stable" | "insufficient";
    halfShiftPct: number | null;
    peakMonth: { label: string; expenseToman: number } | null;
    troughMonth: { label: string; expenseToman: number } | null;
    increasingDrivers: Array<{ name: string; totalToman: number; share: number; deltaPct: number | null }>;
    decreasingDrivers: Array<{ name: string; totalToman: number; share: number; deltaPct: number | null }>;
  };
  liquidityEngineering: {
    bankInflowToman: number;
    bankOutflowToman: number;
    bankNetFlowToman: number;
    topOutflowBank: string | null;
    stablecoinSoldToman: number;
    stablecoinSoldCoins: number;
    stablecoinBoughtCoins: number;
    fundingDependencyPct: number | null;
    operatingPct: number;
    debtPct: number;
    budgetPct: number;
    reservePct: number;
  };
  fxMacro: {
    startRate: number | null;
    endRate: number | null;
    tetherGrowthPct: number | null;
    nominalExpenseHalfShiftPct: number | null;
    realExpenseUsdHalfShiftPct: number | null;
    stress20ExtraMonthlyToman: number | null;
    priceInflationGroups: Array<{
      name: string;
      totalToman: number;
      share: number;
      tomanDeltaPct: number | null;
      usdDeltaPct: number | null;
      priceInflationPct: number | null;
    }>;
  };
  monthlySeries: Array<{
    key: string;
    label: string;
    shortLabel: string;
    incomeToman: number;
    expenseToman: number;
    netToman: number;
    debtPaidToman: number;
    savingsRatePct: number | null;
    stablecoinTomanOut: number;
  }>;
  prescriptions: PeriodicPrescription[];
};

const n = (v: unknown): number => {
  const x = Number(v ?? 0);
  return Number.isFinite(x) ? Math.round(x) : 0;
};

const f2 = (v: unknown): number => {
  const x = Number(v ?? 0);
  return Number.isFinite(x) ? Math.round(x * 100) / 100 : 0;
};

const fmtFa = (v: number) => Math.round(v).toLocaleString("fa-IR");

export function buildPeriodicReviewInsight(report: PeriodFinancialReport): PeriodicReviewInsight {
  const incomeToman = n(report.aggregate.income);
  const expenseToman = n(report.aggregate.expense);
  const netSavingsToman = n(report.aggregate.net);
  const debtPaidToman = n(report.aggregate.debtPaid);
  const plannedPurchaseToman = n(report.aggregate.plannedPurchase);
  const savingsRatePct =
    report.aggregate.savingsRate != null ? Math.round(report.aggregate.savingsRate * 10) / 10 : null;
  const avgMonthlyExpenseToman = n(report.expenseTrajectory.avgMonthlyExpense);
  const avgMonthlyIncomeToman = Math.round(incomeToman / Math.max(1, report.periodMonths));

  const totalExpenseUsd = f2(report.fxMacroEngineering.totalExpenseUsd);
  const totalIncomeUsd = f2(report.fxMacroEngineering.totalIncomeUsd);
  const runwayMonths =
    report.fxMacroEngineering.runwayMonths != null
      ? Math.round(report.fxMacroEngineering.runwayMonths * 10) / 10
      : null;
  const dsrPct =
    report.fxMacroEngineering.dsrPct != null
      ? Math.round(report.fxMacroEngineering.dsrPct * 10) / 10
      : null;
  const expenseCoveragePct =
    report.fxMacroEngineering.expenseCoveragePct != null
      ? Math.round(report.fxMacroEngineering.expenseCoveragePct * 10) / 10
      : null;

  const increasingDrivers = report.expenseTrajectory.increasingCategories.slice(0, 4).map((c) => ({
    name: c.name,
    totalToman: n(c.totalToman),
    share: Math.round(c.share * 10) / 10,
    deltaPct: c.deltaPct != null ? Math.round(c.deltaPct * 10) / 10 : null,
  }));
  const decreasingDrivers = report.expenseTrajectory.decreasingCategories.slice(0, 4).map((c) => ({
    name: c.name,
    totalToman: n(c.totalToman),
    share: Math.round(c.share * 10) / 10,
    deltaPct: c.deltaPct != null ? Math.round(c.deltaPct * 10) / 10 : null,
  }));

  const stablecoinSoldToman = n(report.stablecoinEngineering.totalTomanOut);
  const operatingPct = Math.round(report.stablecoinEngineering.purposeTotals.operatingPct * 10) / 10;
  const debtPct = Math.round(report.stablecoinEngineering.purposeTotals.debtPct * 10) / 10;
  const budgetPct = Math.round(report.stablecoinEngineering.purposeTotals.budgetPct * 10) / 10;
  const reservePct = Math.round(report.stablecoinEngineering.purposeTotals.reservePct * 10) / 10;
  const fundingDependencyPct =
    report.stablecoinEngineering.fundingDependencyPct != null
      ? Math.round(report.stablecoinEngineering.fundingDependencyPct * 10) / 10
      : null;

  const priceInflationGroups = report.groupPurchasingPower.priceInflationGroups.slice(0, 5).map((g) => ({
    name: g.name,
    totalToman: n(g.totalToman),
    share: Math.round(g.share * 10) / 10,
    tomanDeltaPct: g.tomanDeltaPct != null ? Math.round(g.tomanDeltaPct * 10) / 10 : null,
    usdDeltaPct: g.usdDeltaPct != null ? Math.round(g.usdDeltaPct * 10) / 10 : null,
    priceInflationPct: g.priceInflationPct != null ? Math.round(g.priceInflationPct * 10) / 10 : null,
  }));

  const prescriptions: PeriodicPrescription[] = [];

  if (netSavingsToman < 0) {
    prescriptions.push({
      id: "period-deficit",
      severity: "critical",
      title: "کسری تراز درآمد و هزینه در دوره",
      metricBadge: `${fmtFa(Math.abs(netSavingsToman))} تومان کسری`,
      detail: `در بازه ${report.periodLabel} هزینه‌های عملیاتی از درآمد پیشی گرفته است. با احتساب ${fmtFa(debtPaidToman)} تومان پرداخت بدهی، فشار نقدینگی نیازمند بازتنظیم سقف هزینه‌هاست.`,
      actionLabel: "تحلیل ریشه کسری با دستیار",
      actionType: "ask_chat",
      chatPrompt: `گزارش دوره‌ای ${report.periodMonths} ماهه (${report.periodLabel}) را با get_periodic_financial_report بررسی کن و بگو کسری ${fmtFa(Math.abs(netSavingsToman))} تومانی دقیقاً از کدام دسته‌ها ایجاد شده و چه برنامه‌ای برای جبرانش پیشنهاد می‌دهی؟`,
    });
  } else if (savingsRatePct != null && savingsRatePct < 15 && incomeToman > 0) {
    prescriptions.push({
      id: "low-savings-rate",
      severity: "warning",
      title: "حاشیه پس‌انداز پایین در دوره",
      metricBadge: `نرخ پس‌انداز ${savingsRatePct.toLocaleString("fa-IR")}٪`,
      detail: `پس‌انداز خالص دوره ${fmtFa(netSavingsToman)} تومان بوده که زیر آستانه امن ۱۵٪ است. برای پوشش تورم و اهداف سرمایه‌گذاری، هدف‌گذاری روی کاهش ۵ تا ۱۰ درصدی دسته‌های متغیر توصیه می‌شود.`,
      actionLabel: "برنامه افزایش نرخ پس‌انداز",
      actionType: "ask_chat",
      chatPrompt: `با توجه به گزارش دوره‌ای ${report.periodMonths} ماهه، نرخ پس‌انداز من ${savingsRatePct}٪ است. چطور می‌توانم با کاهش هدفمند هزینه‌ها آن را به بالای ۲۰٪ برسانم؟`,
    });
  }

  if (stablecoinSoldToman > 0 && operatingPct >= 35) {
    prescriptions.push({
      id: "stablecoin-operating-erosion",
      severity: operatingPct >= 60 ? "critical" : "warning",
      title: "مصرف استیبل‌کوین برای هزینه‌های جاری",
      metricBadge: `${operatingPct.toLocaleString("fa-IR")}٪ صرف هزینه جاری`,
      detail: `از مجموع ${fmtFa(stablecoinSoldToman)} تومان نقدشدگی استیبل‌کوین در این دوره، ${operatingPct.toLocaleString("fa-IR")}٪ صرف هزینه‌های جاری روزمره شده (در برابر ${debtPct.toLocaleString("fa-IR")}٪ بدهی و ${reservePct.toLocaleString("fa-IR")}٪ ذخیره). تبدیل مداوم دارایی دلاری برای مصرف جاری باعث فرسایش سپر تورمی می‌شود.`,
      actionLabel: "تنظیم جریان نقدینگی",
      actionType: "open_loop",
    });
  }

  if (report.expenseTrajectory.direction === "increasing" && increasingDrivers.length > 0) {
    const top = increasingDrivers[0];
    const shiftText =
      report.expenseTrajectory.halfShiftPct != null
        ? `+${Math.abs(Math.round(report.expenseTrajectory.halfShiftPct)).toLocaleString("fa-IR")}٪`
        : "صعودی";
    prescriptions.push({
      id: "expense-trajectory-up",
      severity: "warning",
      title: `رشد شتاب‌دار هزینه با پیشرانی «${top.name}»`,
      metricBadge: `رشد نیمه دوم ${shiftText}`,
      detail: `میانگین هزینه ماهانه در نیمه دوم دوره بالا رفته و گروه «${top.name}» با سهم ${top.share.toLocaleString("fa-IR")}٪ (${fmtFa(top.totalToman)} تومان) اصلی‌ترین محرک این افزایش بوده است.`,
      actionLabel: "بازبینی سقف بودجه با دستیار",
      actionType: "ask_chat",
      chatPrompt: `در گزارش دوره‌ای ${report.periodMonths} ماهه، گروه «${top.name}» بیشترین رشد هزینه را داشته است. با get_periodic_financial_report و وضعیت بودجه‌ها بررسی کن آیا نیاز به اصلاح بودجه یا محدودیت هزینه در این گروه هست؟`,
    });
  } else if (report.expenseTrajectory.direction === "decreasing" && netSavingsToman > 0) {
    const shiftText =
      report.expenseTrajectory.halfShiftPct != null
        ? `${Math.round(report.expenseTrajectory.halfShiftPct).toLocaleString("fa-IR")}٪`
        : "نزولی";
    prescriptions.push({
      id: "expense-trajectory-good",
      severity: "good",
      title: "کنترل موفق روند هزینه‌ها در نیمه دوم دوره",
      metricBadge: `تغییر ${shiftText}`,
      detail: `روند هزینه‌های عملیاتی در این دوره کاهشی بوده و ${fmtFa(netSavingsToman)} تومان مازاد نقدینگی ایجاد شده است. زمان مناسبی برای هدایت این مازاد به سمت اهداف یا دارایی‌های ضدتورم است.`,
      actionLabel: "تخصیص مازاد در استراتژی",
      actionType: "open_section",
      targetSection: "strategy",
    });
  }

  if (priceInflationGroups.length > 0) {
    const topInf = priceInflationGroups[0];
    prescriptions.push({
      id: "group-price-inflation",
      severity: "opportunity",
      title: `فشار تورمی در سبد «${topInf.name}»`,
      metricBadge:
        topInf.priceInflationPct != null
          ? `تورم ضمنی ${topInf.priceInflationPct.toLocaleString("fa-IR")}٪`
          : `رشد اسمی ${topInf.tomanDeltaPct ?? 0}٪`,
      detail: `گروه «${topInf.name}» بیشترین فشار قیمتی را در مقایسه با قدرت خرید دلاری تجربه کرده است (${fmtFa(topInf.totalToman)} تومان). بازنگری بودجه اسمی این گروه از کسری ناخواسته جلوگیری می‌کند.`,
      actionLabel: "تحلیل تورم سبد با دستیار",
      actionType: "ask_chat",
      chatPrompt: `در گزارش دوره‌ای ${report.periodMonths} ماهه، گروه‌های تحت فشار تورم قیمتی را بررسی کن و بگو قدرت خرید دلاری من در کدام دسته‌ها بیشتر افت کرده و چطور بودجه‌ام را با آن تطبیق بدهم؟`,
    });
  }

  if (runwayMonths != null && runwayMonths < 3) {
    prescriptions.push({
      id: "low-runway",
      severity: "critical",
      title: "تاب‌آوری نقدینگی زیر ۳ ماه",
      metricBadge: `${runwayMonths.toLocaleString("fa-IR")} ماه تاب‌آوری`,
      detail: `با میانگین نیاز ماهانه فعلی، نقدینگی ریالی موجود کمتر از ۳ ماه دوام می‌آورد. پیش از ایجاد تعهد جدید یا خرید اقساطی، اولویت با تقویت بافر نقدی یا مدیریت بدهی‌هاست.`,
      actionLabel: "بررسی بدهی و تأمین مالی",
      actionType: "open_section",
      targetSection: "debt_financing",
    });
  } else if (runwayMonths != null && runwayMonths >= 6 && netSavingsToman > 0) {
    prescriptions.push({
      id: "healthy-runway-invest",
      severity: "opportunity",
      title: "بافر نقدینگی پایدار و آماده تخصیص",
      metricBadge: `${runwayMonths.toLocaleString("fa-IR")} ماه تاب‌آوری`,
      detail: `تاب‌آوری نقدینگی در سطح امن (بالای ۶ ماه) قرار دارد. می‌توانید از استودیوی سناریو یا استراتژی پرتفوی برای سرمایه‌گذاری مازاد ریالی استفاده کنید.`,
      actionLabel: "شبیه‌سازی در استودیوی سناریو",
      actionType: "open_section",
      targetSection: "scenarios",
    });
  }

  return {
    periodMonths: report.periodMonths,
    periodLabel: report.periodLabel,
    from: report.from,
    to: report.to,
    totalDays: report.totalDays,
    kpis: {
      incomeToman,
      expenseToman,
      netSavingsToman,
      debtPaidToman,
      plannedPurchaseToman,
      savingsRatePct,
      avgMonthlyExpenseToman,
      avgMonthlyIncomeToman,
      totalExpenseUsd,
      totalIncomeUsd,
      runwayMonths,
      dsrPct,
      expenseCoveragePct,
    },
    trajectory: {
      direction: report.expenseTrajectory.direction,
      halfShiftPct:
        report.expenseTrajectory.halfShiftPct != null
          ? Math.round(report.expenseTrajectory.halfShiftPct * 10) / 10
          : null,
      peakMonth: report.expenseTrajectory.peakMonth
        ? { label: report.expenseTrajectory.peakMonth.label, expenseToman: n(report.expenseTrajectory.peakMonth.expense) }
        : null,
      troughMonth: report.expenseTrajectory.troughMonth
        ? { label: report.expenseTrajectory.troughMonth.label, expenseToman: n(report.expenseTrajectory.troughMonth.expense) }
        : null,
      increasingDrivers,
      decreasingDrivers,
    },
    liquidityEngineering: {
      bankInflowToman: n(report.bankEngineering.totalInflow),
      bankOutflowToman: n(report.bankEngineering.totalOutflow),
      bankNetFlowToman: n(report.bankEngineering.netFlow),
      topOutflowBank: report.bankEngineering.topOutflowBank,
      stablecoinSoldToman,
      stablecoinSoldCoins: f2(report.stablecoinEngineering.totalSoldCoins),
      stablecoinBoughtCoins: f2(report.stablecoinEngineering.totalBoughtCoins),
      fundingDependencyPct,
      operatingPct,
      debtPct,
      budgetPct,
      reservePct,
    },
    fxMacro: {
      startRate: report.fxMacroEngineering.startRate ? n(report.fxMacroEngineering.startRate) : null,
      endRate: report.fxMacroEngineering.endRate ? n(report.fxMacroEngineering.endRate) : null,
      tetherGrowthPct:
        report.fxMacroEngineering.tetherGrowthPct != null
          ? Math.round(report.fxMacroEngineering.tetherGrowthPct * 10) / 10
          : null,
      nominalExpenseHalfShiftPct:
        report.fxMacroEngineering.nominalExpenseHalfShiftPct != null
          ? Math.round(report.fxMacroEngineering.nominalExpenseHalfShiftPct * 10) / 10
          : null,
      realExpenseUsdHalfShiftPct:
        report.fxMacroEngineering.realExpenseUsdHalfShiftPct != null
          ? Math.round(report.fxMacroEngineering.realExpenseUsdHalfShiftPct * 10) / 10
          : null,
      stress20ExtraMonthlyToman: report.fxMacroEngineering.stress20ExtraMonthlyToman
        ? n(report.fxMacroEngineering.stress20ExtraMonthlyToman)
        : null,
      priceInflationGroups,
    },
    monthlySeries: report.monthlySeries.map((m) => ({
      key: m.key,
      label: m.label,
      shortLabel: m.shortLabel,
      incomeToman: n(m.income),
      expenseToman: n(m.expense),
      netToman: n(m.net),
      debtPaidToman: n(m.debtPaid),
      savingsRatePct: m.savingsRate != null ? Math.round(m.savingsRate * 10) / 10 : null,
      stablecoinTomanOut: n(m.stablecoinTomanOut),
    })),
    prescriptions,
  };
}
