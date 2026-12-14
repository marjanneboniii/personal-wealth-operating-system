export type WealthSpecialty =
  | "wealth_strategy"
  | "portfolio_intelligence"
  | "debt_optimization"
  | "smart_financing"
  | "scenario_studio"
  | "proactive_wealth"
  | "goal_funding"
  | "monthly_review"
  | "periodic_report"
  | "decision_intelligence";

export type IntentRoutingResult = {
  specialties: WealthSpecialty[];
  isComplexAnalysis: boolean;
  recommendedTools: string[];
  routingNote: string;
};

const SPECIALTY_RULES: Array<{
  specialty: WealthSpecialty;
  pattern: RegExp;
  tools: string[];
  label: string;
}> = [
  {
    specialty: "wealth_strategy",
    pattern: /استراتژی|تخصیص|بالانس|بازتوازن|rebalanc|ساختار ثروت|تمرکز سرمایه|وابستگی.*دلار|ارزش خالص/i,
    tools: ["get_wealth_strategy", "get_advanced_portfolio_intelligence"],
    label: "استراتژی جامع ثروت",
  },
  {
    specialty: "portfolio_intelligence",
    pattern: /پرتفوی|سبد|دارایی|ارز|رمزارز|کریپتو|بیت‌کوین|بیت کوین|اتریوم|eth|btc|sol|طلا|سکه|سهام|بورس|صندوق|بازدهی|سود و زیان|benchmark|شاخص/i,
    tools: ["get_advanced_portfolio_intelligence", "get_market_rates"],
    label: "هوش تحلیلی پرتفوی",
  },
  {
    specialty: "debt_optimization",
    pattern: /بدهی|وام|قسط|اقساط|چک|تسویه|بهمن|avalanche|snowball|جریمه|سررسید|اسنپ‌پی|اسنپ پی|دیجی‌پی|دیجی پی|تارا|ازکی|وندا|bnpl|خط اعتباری/i,
    tools: ["optimize_debt_repayment", "get_debts_and_deposits", "get_bnpl_credit_lines", "list_cheques"],
    label: "بهینه‌سازی بدهی، اعتبار خرید و تعهدات",
  },
  {
    specialty: "smart_financing",
    pattern: /خرید|بخرم|تأمین مالی|تامین مالی|قسطی|نقدی|اقساطی|پیش‌پرداخت|پیش پرداخت|کالا|ماشین|گوشی|لپ‌تاپ|لپتاپ|اعتبار خرید|bnpl|اسنپ‌پی|دیجی‌پی|تارا/i,
    tools: ["evaluate_purchase", "compare_financing_options", "get_bnpl_credit_lines", "get_liquidity_flows"],
    label: "مشاور هوشمند تأمین مالی",
  },
  {
    specialty: "scenario_studio",
    pattern: /سناریو|اگر|بیکار|بیکاری|شبیه‌سازی|شبیه سازی|افزایش دلار|کاهش دلار|ریزش|سقوط|what.?if|آینده/i,
    tools: ["compare_financial_scenarios", "simulate_what_if"],
    label: "استودیوی شبیه‌سازی سناریو",
  },
  {
    specialty: "proactive_wealth",
    pattern: /هشدار|ریسک|کسری|نقدینگی|پایش|چک‌ها|تعهدات آینده|پوشش هزینه|runway/i,
    tools: ["get_liquidity_flows", "optimize_debt_repayment"],
    label: "پایش فعال ثروت",
  },
  {
    specialty: "goal_funding",
    pattern: /هدف|اهداف|صندوق|خانواده|حمایت|پس‌انداز|پس انداز|تأمین هدف/i,
    tools: ["analyze_goal_funding", "get_wealth_strategy"],
    label: "بهینه‌ساز اهداف و خانواده",
  },
  {
    specialty: "monthly_review",
    pattern: /گزارش ماهانه|عملکرد ماه|مرور ماه|جمع‌بندی ماه|این ماه|ماه گذشته|سلامت مالی/i,
    tools: ["generate_monthly_wealth_review", "get_periodic_financial_report"],
    label: "گزارش جامع ماهانه ثروت",
  },
  {
    specialty: "periodic_report",
    pattern: /گزارش دوره‌ای|گزارش دوره ای|گزارش فصلی|گزارش ۳ ماهه|گزارش ۶ ماهه|گزارش سالانه|مهندسی بانکی|قدرت خرید|آربیتراژ|روند هزینه|گزارش رسمی/i,
    tools: ["get_periodic_financial_report"],
    label: "گزارش‌های رسمی و مهندسی دوره‌ای",
  },
  {
    specialty: "decision_intelligence",
    pattern: /تصمیم|بازبینی|نتیجه تصمیم|قبلاً|تعویق|ترجیحات/i,
    tools: ["manage_financial_decision"],
    label: "حافظه تصمیم‌های مالی",
  },
];

/**
 * Classifies the user's request into one or more TAVAZON WEALTH AI specialties
 * and recommends the exact deterministic tools to combine before answering.
 */
export function detectWealthIntent(message: string): IntentRoutingResult {
  const text = message.trim();
  const matched = SPECIALTY_RULES.filter((r) => r.pattern.test(text));
  const specialties = matched.map((m) => m.specialty);
  const toolSet = new Set<string>();
  for (const m of matched) {
    for (const t of m.tools) toolSet.add(t);
  }

  // Composite cross-module detection: e.g., selling crypto to pay debt, or unemployment + portfolio
  if (/فروش.*(اتریوم|بیت|تتر|طلا|دارایی).*(بدهی|وام|قسط|چک)/i.test(text)) {
    for (const s of ["portfolio_intelligence", "debt_optimization", "wealth_strategy"] as WealthSpecialty[]) {
      if (!specialties.includes(s)) specialties.push(s);
    }
    toolSet.add("get_advanced_portfolio_intelligence");
    toolSet.add("optimize_debt_repayment");
    toolSet.add("get_wealth_strategy");
  }

  const isComplexAnalysis =
    specialties.length >= 2 ||
    /تحلیل|مقایسه|برنامه‌ریزی|برنامه ریزی|استراتژی|چکار کنم|چه کار کنم|بهترین روش|بخرم یا نه/i.test(text);

  if (specialties.length === 0) {
    return {
      specialties: [],
      isComplexAnalysis: false,
      recommendedTools: [],
      routingNote: "درخواست عمومی یا ساده: پاسخ کوتاه، دقیق و متصل به داده‌های واقعی بدون پیچیدگی اضافی.",
    };
  }

  const labels = matched.map((m) => m.label).join(" + ");
  return {
    specialties,
    isComplexAnalysis,
    recommendedTools: Array.from(toolSet).slice(0, 5),
    routingNote: `تخصص‌های فعال TAVAZON WEALTH AI: ${labels || specialties.join(", ")}. ابزارهای قطعی پیشنهادی: ${Array.from(toolSet).join("، ")}.`,
  };
}
