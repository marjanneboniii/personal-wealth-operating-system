import type { IconName } from "@/components/ui/Icon";

/**
 * توازن — Product Information Architecture (single source of truth).
 *
 * Navigation is organised by USER INTENT, never by database table:
 *
 *   خانه · پول · دارایی‌ها · بدهی · ثروت · برنامه‌ریزی · بینش‌ها · گزارش‌ها · تنظیمات
 *
 * Two conceptual layers stay visually apart:
 *   HUMAN FINANCE LAYER  → تراکنش‌ها، دارایی‌ها، بدهی (human, simple)
 *   ACCOUNTING TRUTH     → «سوابق مالی» + «حسابرسی» (precise, audited)
 *
 * TERMINOLOGY RULE (UI vs TECHNICAL) — never mix the two:
 *   UI label      →  «سوابق مالی»
 *   Technical     →  Ledger / General Ledger / Journal Entry / Posting / Debit / Credit
 * Routes, features and services keep the technical name (`/ledger`,
 * `src/features/ledger`) so the accounting layer stays traceable in code.
 *
 * This module is PRESENTATION ONLY. It performs no data access, derives no
 * financial value and can never mutate financial state.
 */

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  /** the financial question this page answers */
  question: string;
  /** command-palette keywords (fa/en) */
  keywords?: string[];
  /** nested destinations of a domain — rendered inside the collapsible group */
  children?: NavItem[];
  /** keep out of the command palette (anchor duplicates of a parent page) */
  paletteHidden?: boolean;
  /** ISO release date — «جدید» for NEW_BADGE_DAYS, until first visited (see newNavHrefs). */
  since?: string;
};

export type NavModule = "expenses" | "commitments" | "wealth";

export type NavGroup = {
  id: string;
  label: string;
  /** the domain's own landing destination (used for active-state + header link) */
  href?: string;
  icon?: IconName;
  items: NavItem[];
  /** large domains collapse by default to keep cognitive load low */
  collapsible?: boolean;
  /** brand module color for nav + summaries */
  module?: NavModule;
};

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "home",
    label: "خانه",
    items: [
      {
        href: "/",
        label: "نمای کلی",
        icon: "overview",
        question: "وضعیت مالی من چگونه است؟",
        keywords: ["home", "dashboard", "overview", "خانه", "داشبورد", "نمای کلی"],
      },
    ],
  },
  {
    id: "money",
    label: "پول",
    icon: "wallet",
    module: "expenses",
    collapsible: true,
    items: [
      {
        href: "/transactions",
        label: "تراکنش‌ها",
        icon: "transactions",
        question: "چه چیزی ثبت شده است؟",
        keywords: ["transactions", "activity", "تراکنش", "فعالیت"],
        children: [
          {
            href: "/transactions/import",
            label: "اتصال پیامک",
            icon: "transactions",
            question: "چطور پیامک‌های بانکی را به توازن وصل کنم؟",
            keywords: ["import", "csv", "sms", "پیامک", "صورت‌حساب", "بازبینی"],
          },
          {
            href: "/transactions/history",
            label: "سوابق گذشته",
            icon: "clock",
            question: "قبلاً چه تراکنش‌هایی داشتم؟",
            keywords: ["history", "past", "before", "سابقه", "سوابق", "تاریخچه", "گذشته"],
          },
        ],
      },
      {
        href: "/accounts",
        label: "حساب‌ها",
        icon: "accounts",
        question: "پول من کجاست؟",
        keywords: ["accounts", "wallets", "حساب", "کیف", "بانک"],
        children: [
          {
            href: "/accounts/reconcile",
            since: "2026-09-24",
            label: "تطبیق با بانک",
            icon: "scale",
            question: "موجودی حساب‌هایم با بانک یکی است؟",
            keywords: ["reconcile", "balance", "تطبیق", "مانده", "موجودی بانک", "اختلاف", "مغایرت"],
          },
        ],
      },
      {
        href: "/cash-flow",
        label: "جریان نقدی",
        icon: "cashflow",
        question: "پول از کجا می‌آید و به کجا می‌رود؟",
        keywords: ["cashflow", "income", "expense", "جریان", "درآمد", "هزینه"],
      },
      {
        href: "/deposits",
        label: "سپرده‌ها",
        icon: "coins",
        question: "سپرده‌هایم چقدر سود می‌دهند و کی سررسید می‌شوند؟",
        keywords: ["deposit", "interest", "fund", "سپرده", "سود", "سود بانکی", "صندوق درآمد ثابت", "سررسید"],
      },
      {
        href: "/recurring",
        since: "2026-09-24",
        label: "پرداخت‌های تکراری",
        icon: "receipt",
        question: "هر ماه بی‌تصمیم چقدر از حسابم می‌رود؟",
        keywords: ["subscription", "recurring", "direct debit", "اشتراک", "تکراری", "قبض", "کسورات", "پرداخت مستقیم", "هزینه ثابت"],
      },
    ],
  },
  {
    id: "assets",
    label: "دارایی‌ها",
    icon: "portfolio",
    module: "wealth",
    collapsible: true,
    items: [
      {
        href: "/assets",
        label: "همه دارایی‌ها",
        icon: "layers",
        question: "چه دارایی‌هایی دارم؟",
        keywords: ["assets", "all assets", "دارایی", "همه دارایی‌ها"],
      },
      {
        href: "/assets/financial",
        label: "دارایی‌های مالی",
        icon: "coins",
        question: "نقد، رمزارز، سهام و صندوق من چقدر است؟",
        keywords: ["financial assets", "cash", "crypto", "fund", "مالی", "نقد", "رمزارز", "صندوق"],
        // Reachable from the command palette and from the page itself, but kept
        // out of the sidebar so the domain stays four items wide.
        children: [
          {
            href: "/crypto",
            label: "رمزارزها",
            icon: "crypto",
            question: "رمزارزهای من کجا نگهداری می‌شوند؟",
            keywords: ["crypto", "bitcoin", "رمز", "بیت", "تتر", "ارز دیجیتال"],
          },
        ],
      },
      {
        href: "/asset-registry",
        label: "دارایی‌های واقعی",
        icon: "home",
        question: "ارزش املاک، خودرو و طلای من چیست؟",
        keywords: ["rwa", "real estate", "vehicle", "gold", "ملک", "خودرو", "طلا", "ارزش‌گذاری"],
        children: [
          {
            href: "/vehicles",
            since: "2026-09-24",
            label: "هزینه و سررسید خودرو",
            icon: "car",
            question: "خودروام واقعاً ماهی چقدر خرج دارد و معاینه فنی‌اش کی است؟",
            keywords: ["car", "vehicle", "inspection", "خودرو", "ماشین", "معاینه فنی", "عوارض", "سرویس", "هزینه خودرو", "بنزین"],
          },
          {
            href: "/properties",
            since: "2026-09-24",
            label: "اجاره و بازده املاک",
            icon: "home",
            question: "ملکم بعد از هزینه‌ها چقدر بازده دارد؟",
            keywords: ["rent", "rental yield", "property", "اجاره", "بازده", "ملک", "مستاجر", "شارژ", "هزینه ملک"],
          },
        ],
      },
      {
        href: "/market",
        label: "نمای بازار",
        icon: "globe",
        question: "قیمت رمزارز، سهام، شاخص و کامودیتی توکنیزه الان چند است؟",
        keywords: [
          "market",
          "prices",
          "stocks",
          "index",
          "commodity",
          "meme",
          "بازار",
          "قیمت",
          "سهام توکنیزه",
          "شاخص",
          "کامودیتی",
          "میم",
          "اوراق",
        ],
      },
      {
        href: "/portfolio",
        label: "سبد دارایی",
        icon: "pie",
        question: "دارایی‌ها را چگونه نگه داشته‌ام؟",
        keywords: ["portfolio", "holdings", "allocation", "سبد", "سرمایه", "ترکیب"],
      },
    ],
  },
  {
    id: "inflation",
    label: "تورم",
    icon: "scale",
    collapsible: true,
    items: [
      {
        href: "/inflation",
        label: "ردیاب تورم شخصی",
        icon: "scale",
        question: "قیمت کالاهای مصرفی من چقدر رشد کرده است؟",
        keywords: [
          "inflation",
          "prices",
          "groceries",
          "tracker",
          "تورم",
          "قیمت کالا",
          "سبد کالا",
          "گرانی",
          "ردیاب",
        ],
      },
    ],
  },
  {
    id: "debt",
    // «تعهدات مالی» — the domain now covers BOTH directions of an obligation:
    // money the user owes («بدهی‌های من») and money owed to them
    // («مطالبات من»). The old label «بدهی» named only one half of what the
    // section contains.
    label: "تعهدات مالی",
    icon: "debts",
    module: "commitments",
    collapsible: true,
    items: [
      {
        href: "/debts",
        label: "بدهی‌ها و مطالبات",
        icon: "debts",
        question: "چقدر بدهکارم و چقدر طلب دارم؟",
        keywords: [
          "debt",
          "liabilities",
          "receivable",
          "بدهی",
          "طلب",
          "مطالبات",
          "تعهد",
          "بستانکار",
          "بدهکار",
        ],
      },
      {
        href: "/debts/loans",
        label: "وام‌ها",
        icon: "card",
        question: "وام‌های من در چه وضعیتی هستند؟",
        keywords: ["loan", "credit", "وام", "تسهیلات", "لیزینگ"],
      },
      {
        href: "/debts/installments",
        label: "اقساط",
        icon: "installments",
        question: "چه زمانی چقدر باید بپردازم؟",
        keywords: ["installment", "schedule", "قسط", "اقساط", "سررسید"],
      },
      {
        href: "/debts/obligations",
        label: "تعهدات آینده",
        icon: "calendar",
        question: "چه پرداخت‌های دانسته‌ای در راه است؟",
        keywords: ["obligation", "future", "تعهد", "آینده", "پرداخت آینده"],
      },
      {
        href: "/debts/cheques",
        label: "دفتر چک",
        icon: "note",
        question: "کدام چک‌ها در راه است؟",
        keywords: ["cheque", "check", "sayad", "چک", "صیادی", "برگشتی", "سررسید چک"],
      },
      {
        href: "/insurance",
        since: "2026-09-24",
        label: "بیمه‌نامه‌ها",
        icon: "shield",
        question: "چه چیزهایی بیمه است و کی باید تمدید شود؟",
        keywords: ["insurance", "policy", "بیمه", "ثالث", "بدنه", "آتش‌سوزی", "عمر", "درمان تکمیلی", "حق بیمه", "تمدید"],
      },
    ],
  },
  {
    id: "wealth",
    label: "ثروت",
    icon: "networth",
    module: "wealth",
    collapsible: true,
    items: [
      {
        href: "/net-worth",
        label: "ارزش خالص",
        icon: "networth",
        question: "در مجموع چقدر ثروت دارم؟",
        keywords: ["net worth", "wealth", "ارزش خالص", "ثروت"],
      },
      {
        href: "/net-worth#wealth-growth",
        label: "رشد ثروت",
        icon: "trend-up",
        question: "ثروت من چگونه تغییر کرده است؟",
        keywords: ["growth", "change", "رشد", "تغییر"],
        paletteHidden: true,
      },
      {
        href: "/net-worth#wealth-composition",
        label: "ترکیب دارایی‌ها",
        icon: "pie",
        question: "ثروت من از چه تشکیل شده است؟",
        keywords: ["composition", "allocation", "ترکیب"],
        paletteHidden: true,
      },
      {
        href: "/net-worth#wealth-performance",
        label: "عملکرد ثروت",
        icon: "scale",
        question: "عملکرد ثروت من چگونه بوده است؟",
        keywords: ["performance", "return", "عملکرد", "بازده"],
        paletteHidden: true,
      },
    ],
  },
  {
    id: "planning",
    label: "برنامه‌ریزی",
    icon: "goals",
    collapsible: true,
    items: [
      {
        href: "/budgets",
        label: "بودجه‌ها",
        icon: "budgets",
        question: "آیا در چارچوب بودجه هستم؟",
        keywords: ["budget", "بودجه"],
      },
      {
        href: "/goals",
        label: "اهداف و صندوق‌ها",
        icon: "goals",
        question: "به اهدافم نزدیک می‌شوم؟",
        keywords: ["goals", "funds", "هدف", "صندوق", "پس‌انداز"],
      },
      {
        href: "/planning",
        label: "پیش‌بینی مالی",
        icon: "send",
        question: "ماه‌های آینده چگونه خواهد بود؟",
        keywords: ["planning", "forecast", "projection", "برنامه", "پیش‌بینی"],
      },
    ],
  },
  {
    id: "insights",
    label: "بینش‌ها",
    items: [
      {
        href: "/assistant",
        since: "2026-11-08",
        label: "دستیار هوشمند",
        icon: "sparkle",
        question: "با پولم چه کنم؟ از دستیار بپرس.",
        keywords: ["assistant", "ai", "gemini", "chat", "advisor", "دستیار", "هوش مصنوعی", "مشاور", "گفتگو", "راهنمای مالی", "تحلیل"],
        children: [
          {
            href: "/assistant?tab=cash_loop",
            label: "برنامه‌ریزی جریان نقدینگی",
            icon: "swap",
            question: "چطور اقساط، چک‌ها و خریدها را با تبدیل تتر و نقدینگی پوشش دهم؟",
            keywords: ["cash loop", "liquidity", "جریان نقدینگی", "تبدیل تتر", "تامین نقدینگی"],
          },
        ],
      },
      {
        href: "/insights",
        label: "بینش‌ها",
        icon: "info",
        question: "سیستم چه چیزی در داده‌های من می‌بیند؟",
        keywords: ["insights", "health", "alerts", "بینش", "سلامت مالی", "هشدار", "تحلیل"],
      },
      {
        href: "/notifications",
        label: "یادآورها",
        icon: "bell",
        question: "چه کاری سررسید شده است؟",
        keywords: ["notifications", "reminders", "یادآور", "اعلان", "سررسید", "قسط"],
      },
    ],
  },
  {
    id: "reports",
    label: "گزارش‌ها",
    items: [
      {
        href: "/reports",
        label: "گزارش‌های مالی",
        icon: "reports",
        question: "گزارش رسمی وضعیت مالی من چیست؟",
        keywords: ["reports", "گزارش"],
      },
      {
        href: "/periodic-reports",
        since: "2026-12-11",
        label: "گزارش‌های دوره‌ای PDF",
        icon: "download",
        question: "گزارش ماهانه، ۳ ماهه، ۶ ماهه، ۹ ماهه و یک‌ساله PDF چیست؟",
        keywords: [
          "pdf",
          "periodic reports",
          "monthly report",
          "quarterly",
          "annual",
          "گزارش ماهانه",
          "گزارش دوره‌ای",
          "سه ماهه",
          "شش ماهه",
          "نه ماهه",
          "یکساله",
        ],
      },
    ],
  },
];

/** Pinned at the bottom of the sidebar, and inside mobile "More". */
export const SECONDARY_ITEMS: NavItem[] = [
  {
    href: "/setup",
    label: "راه‌اندازی اولیه",
    icon: "check",
    question: "ارز پایه و حساب‌های اولیه را چگونه آماده کنم؟",
    keywords: ["setup", "onboarding", "opening balance", "راه‌اندازی", "شروع", "سرمایه افتتاحیه", "3010"],
  },
  {
    href: "/settings",
    label: "تنظیمات",
    icon: "settings",
    question: "حساب کاربری، نرخ ارز و پشتیبان‌گیری",
    keywords: ["settings", "backup", "security", "تنظیمات", "پشتیبان", "امنیت"],
  },
];

/**
 * Accounting-grade destinations.
 *
 * Not shown to the everyday user: they are out of the sidebar, the mobile
 * «بیشتر» sheet, settings and the command palette. The routes stay alive for
 * deep links (an entry opened from a transaction, integrity service links);
 * they are listed here only so page titles still resolve.
 */
export const ADVANCED_ITEMS: NavItem[] = [
  {
    href: "/financial-records",
    label: "سوابق مالی",
    icon: "ledger",
    paletteHidden: true,
    question: "دقیقاً چه اثر مالی‌ای ثبت شده است؟",
    keywords: [
      "financial records",
      "ledger",
      "journal",
      "posting",
      "accounting",
      "سوابق مالی",
      "دفترکل",
      "سند",
      "حسابداری",
    ],
  },
  {
    href: "/audit",
    label: "حسابرسی",
    icon: "audit",
    paletteHidden: true,
    question: "چه کسی چه چیزی را کِی تغییر داد؟",
    keywords: ["audit", "integrity", "history", "حسابرسی", "یکپارچگی", "تاریخچه تغییرات"],
  },
];

/** Flattened list of every navigable destination (groups → items → children). */
export const ALL_NAV_ITEMS: NavItem[] = [
  ...NAV_GROUPS.flatMap((g) => g.items.flatMap((i) => [i, ...(i.children ?? [])])),
  ...SECONDARY_ITEMS,
  ...ADVANCED_ITEMS,
];

/** Mobile bottom navigation — 5 top-level destinations only. */
export const MOBILE_TABS: { href: string; label: string; icon: IconName; match?: string[]; module?: NavModule }[] = [
  { href: "/", label: "خانه", icon: "home", match: ["/"] },
  {
    href: "/transactions",
    label: "پول",
    icon: "transactions",
    module: "expenses",
    match: ["/transactions", "/accounts", "/cash-flow", "/deposits", "/recurring"],
  },
  {
    href: "/assets",
    label: "دارایی‌ها",
    icon: "portfolio",
    module: "wealth",
    match: ["/assets", "/portfolio", "/crypto", "/asset-registry", "/vehicles", "/properties"],
  },
  { href: "/debts", label: "تعهدات", icon: "debts", module: "commitments", match: ["/debts", "/installments", "/insurance"] },
  { href: "/net-worth", label: "ثروت", icon: "networth", module: "wealth", match: ["/net-worth"] },
];

/** Quick actions surfaced in the command palette and mobile "More". */
export const QUICK_ACTIONS: { href: string; label: string; icon: IconName; hint: string; keywords: string[] }[] = [
  { href: "/new?type=expense", label: "ثبت هزینه", icon: "arrow-down", hint: "سریع‌ترین مسیر", keywords: ["expense", "هزینه"] },
  { href: "/new?type=income", label: "ثبت درآمد", icon: "arrow-up", hint: "", keywords: ["income", "درآمد"] },
  { href: "/new?type=transfer", label: "انتقال بین حساب‌ها", icon: "swap", hint: "", keywords: ["transfer", "انتقال"] },
  { href: "/new?type=buy", label: "خرید دارایی", icon: "plus", hint: "", keywords: ["buy", "خرید"] },
  { href: "/new?type=sell", label: "فروش دارایی", icon: "arrow-down", hint: "", keywords: ["sell", "فروش"] },
  { href: "/new", label: "ثبت تراکنش جدید", icon: "plus", hint: "فرم کامل", keywords: ["new", "transaction", "تراکنش", "جدید", "ثبت"] },
  { href: "/assistant?tab=cash_loop", label: "برنامه‌ریزی جریان نقدینگی", icon: "swap", hint: "تأمین نقدینگی و اقساط", keywords: ["cash loop", "جریان نقدینگی", "نقدینگی"] },
];

/** Strip a `#anchor` so anchor items resolve against their parent page. */
function pagePath(href: string): string {
  const i = href.indexOf("#");
  return i === -1 ? href : href.slice(0, i);
}

export function isNavActive(pathname: string, href: string): boolean {
  const path = pagePath(href);
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(path + "/");
}

/** Is any destination inside this domain currently active? */
export function isGroupActive(pathname: string, group: NavGroup): boolean {
  return group.items.some(
    (i) => isNavActive(pathname, i.href) || (i.children ?? []).some((c) => isNavActive(pathname, c.href)),
  );
}

/** How long a destination is «جدید» after its release. */
export const NEW_BADGE_DAYS = 30;
/** Never more than this many «جدید» at once — a badge on everything means nothing. */
export const MAX_NEW_BADGES = 2;

/**
 * The destinations to mark «جدید» now: released within NEW_BADGE_DAYS, not yet
 * visited on this device, newest first, at most MAX_NEW_BADGES. PURE.
 */
export function newNavHrefs(today: string, visited: ReadonlySet<string>): string[] {
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - NEW_BADGE_DAYS);
  const from = cutoff.toISOString().slice(0, 10);
  return ALL_NAV_ITEMS.filter((i) => i.since && i.since >= from && i.since <= today && !visited.has(i.href))
    .sort((a, b) => b.since!.localeCompare(a.since!))
    .slice(0, MAX_NEW_BADGES)
    .map((i) => i.href);
}
