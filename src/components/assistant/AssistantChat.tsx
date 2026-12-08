"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import Markdown from "./Markdown";
import PurchaseAdvisorCard from "./PurchaseAdvisorCard";
import {
  decideAgentProposalAction,
  decideProposalAction,
  deleteConversationAction,
  deleteMemoryAction,
  listConversationsAction,
  listMemoriesAction,
  listPendingAgentProposalsAction,
  loadConversationAction,
  quickEvaluatePurchaseAction,
  renameConversationAction,
  updateMemoryAction,
} from "@/app/actions/assistant";
import type { AgentProposalMeta, ConversationSummary, Memory, MessageMeta, RecategorizeProposal, StoredMessage } from "@/features/assistant/store";
import type { FinancialSnapshot } from "@/features/assistant/snapshot";

const MARKER = "[[FOLLOWUPS]]";
const MAX_CHARS = 4000;

type UiMessage = {
  id: string;
  role: "user" | "model";
  content: string;
  meta: MessageMeta;
  pending?: boolean;
  error?: string;
};

type StarterCategory = "all" | "expenses_job" | "trading_invest" | "debts_purchases";

const STARTER_CATEGORIES: { id: StarterCategory; label: string; icon: "sparkle" | "briefcase" | "crypto" | "gift" }[] = [
  { id: "all", label: "همه سوالات تخصصی", icon: "sparkle" },
  { id: "expenses_job", label: "دسته‌های هزینه و شغل", icon: "briefcase" },
  { id: "trading_invest", label: "ترید و سرمایه‌گذاری", icon: "crypto" },
  { id: "debts_purchases", label: "بدهی‌ها و خریدهای آینده", icon: "gift" },
];

const OWNER_STARTER_CARDS = [
  {
    category: "expenses_job" as const,
    badge: "دسته‌های هزینه",
    icon: "receipt" as const,
    title: "تحلیل دسته‌های هزینه و نشتی‌ها",
    desc: "بررسی تنقلات، اشتراک‌ها و بهینه‌سازی هزینه‌های ماهانه",
    prompt: "دسته‌های هزینه‌ای من را تحلیل کن. کدام هزینه‌ها (مثل تنقلات، کافه یا اشتراک‌های خودکار) نشتی مالی محسوب می‌شوند و در شرایط فعلی که درآمد ثابت ندارم، چقدر و از چه بخش‌هایی باید هزینه‌های جاری‌ام را کاهش دهم تا دوره تاب‌آوری نقدی‌ام بیشتر شود؟",
  },
  {
    category: "expenses_job" as const,
    badge: "وضعیت شغلی",
    icon: "briefcase" as const,
    title: "قرارداد ۳ ماهه و ریسک بیکاری",
    desc: "سناریوی قرارداد موقت، ریسک بازگشت به بیکاری یا تمدید",
    prompt: "وضعیت شغلی من ممکن است یک قرارداد موقت ۳ ماهه باشد و بعد از ۳ ماه ممکن است دوباره بیکار شوم یا تمدید شود. چطور جریان مالی و تترها را فازبندی کنم که در صورت عدم تمدید به مشکل نخورم؟ و اگر در آینده درآمد یا هزینه‌هایم تغییر کرد چطور تحلیل‌ها را به‌روزرسانی کنم؟",
  },
  {
    category: "trading_invest" as const,
    badge: "ترید و جهش تتر",
    icon: "crypto" as const,
    title: "صعود تتر (۳۲۰ تا ۵۵۰ ه.ت) و ترید",
    desc: "جهش نرخ تتر تا سال بعد، سود سرمایه و حفظ اصل تترها",
    prompt: "ممکن است تا سال آینده قیمت تتر در ایران از ۳۲۰،۰۰۰ تومان تا ۳۷۰، ۴۲۰، ۴۵۰، ۵۰۰ یا ۵۵۰ هزار تومان صعود کند. چرا سود ترید درآمد نیست و این جهش نرخ چه کمکی به کاهش نیاز فروش تتر و تسویه بدهی‌ها می‌کند؟",
  },
  {
    category: "trading_invest" as const,
    badge: "سرمایه‌گذاری",
    icon: "portfolio" as const,
    title: "تخصیص دارایی و درآمد غیرفعال",
    desc: "توازن ثروت ۱۷٫۷ میلیاردی، اجاره املاک و پوشش تورم",
    prompt: "تحلیل جامع ترازنامه و ثروت خالص من (حدود ۱۷٫۷ میلیارد تومان): سبد دارایی من میان املاک، تتر، رمزارز و نقدینگی چطور توزیع شده است؟ برای ایجاد درآمد غیرفعال واقعی (مانند اجاره ملک یا سود استیبل‌کوین) و حفظ ارزش دارایی‌ها در برابر تورم چه راهکار مهندسی‌شده‌ای پیشنهاد می‌کنی؟",
  },
  {
    category: "trading_invest" as const,
    badge: "جبران تتر و PnL",
    icon: "crypto" as const,
    title: "جبران تترهای سوخته و سودآوری دلاری",
    desc: "محاسبه تترهای فروخته‌شده در بیت‌پین برای تنقلات و اقساط، و مثبت کردن سود دلاری سبد",
    prompt: "تترهایی که تاکنون برای هزینه‌های زندگی، تنقلات و اقساط فروخته شده و از تومان-بیت‌پین به حساب بانکی منتقل شده را بررسی کن. چطور این تترها را جبران کنم و چه برنامه‌ای برای بازخرید آن‌ها داشته باشم؟ همچنین برای سود و زیان تحقق‌نیافته دلاری سبد که منفی است چه استراتژی مهندسی‌شده‌ای پیاده کنم تا مثبت شود؟",
  },
  {
    category: "debts_purchases" as const,
    badge: "بدهی و اقساط",
    icon: "installments" as const,
    title: "بدهی‌ها و اقساط ۶ ماهه",
    desc: "بررسی کل بدهی ۴۵٫۹ میلیونی و اقساط بالای ۲ میلیون آبان به بعد",
    prompt: "کل بدهی‌های من حدود ۴۵٫۹ میلیون تومان است و برای ۶ ماه آینده (آبان تا اردیبهشت) بالای ۲ میلیون بدهی اقساطی دارم. لطفاً سررسیدها و مبلغ دقیق هر کدام را با راهکار تسویه از تتر یا درآمد به من نشان بده.",
  },
  {
    category: "debts_purchases" as const,
    badge: "خریدهای آینده",
    icon: "gift" as const,
    title: "جهیزیه، لوازم خانه و مراسم عقد",
    desc: "فازبندی ۲۸ قلم خرید ضروری، تفکیک طلا از هزینه‌های مصرفی",
    prompt: "من در ذهنم خریدهای بزرگی دارم که هنوز بودجه‌بندی نکرده‌ام (مانند خرید جاروبرقی، بخاری، پرده‌ها، اتو، کنسول، جاکفشی، کافه بار، لوستر، سرویس خواب، رگال لباس، حلقه، هزینه‌های عقد، طلا، تالار، شام و جهیزیه). چطور این هزینه‌ها را در ۳ فاز دسته‌بندی کنم، طلا را به عنوان حفظ سرمایه جدا کنم و با مدیریت فروش تتر تامین مالی کنم؟",
  },
  {
    category: "trading_invest" as const,
    badge: "جریان نقدینگی",
    icon: "swap" as const,
    title: "برنامه‌ریزی جریان نقدینگی و تاب‌آوری",
    desc: "محاسبه تتر موردنیاز برای فروش در بیت‌پین و واریز پایا",
    prompt: "چقدر نیاز دارم استیبل‌کوین (تتر) از بیت‌پین بفروشم و به تومان و حساب بانکی واریز کنم تا اقساط و هزینه‌های ماه‌های آینده‌ام تامین شود؟ چرخه گام‌به‌گام انتقال و نرخ بهینه تسویه را بگو.",
  },
  {
    category: "debts_purchases" as const,
    badge: "بیمه‌نامه",
    icon: "shield" as const,
    title: "بیمه شخص ثالث و تعهدات",
    desc: "بررسی وضعیت و مبلغ دقیق قسط ۹۰۹٬۰۹۰ تومانی بیمه",
    prompt: "وضعیت بیمه‌نامه‌ها و مبلغ دقیق قسط بیمه شخص ثالث من چقدر است و سررسید بعدی آن چه تاریخی است؟",
  },
];

export function buildDynamicStarterCards(s?: FinancialSnapshot | null) {
  const accounts = Array.isArray(s?.accounts) ? s.accounts : [];
  const byClass = Array.isArray(s?.netWorth?.byClass) ? s.netWorth.byClass : [];
  const topAssets = Array.isArray(s?.topAssets) ? s.topAssets : [];
  const debts = Array.isArray(s?.debts) ? s.debts : [];

  const hasTether =
    (s?.netWorth?.stablecoinToman ?? 0) > 0 ||
    accounts.some(
      (a) =>
        ["USDT", "USDC", "DAI"].includes(a?.currency ?? "") ||
        (typeof a?.name === "string" && a.name.includes("تتر")),
    );
  const hasCrypto =
    hasTether ||
    byClass.some((c) => c?.name?.includes("رمزارز") || c?.name?.toLowerCase().includes("crypto")) ||
    topAssets.some((a) => a?.className?.includes("رمزارز") || a?.className?.toLowerCase().includes("crypto"));

  const hasGold =
    byClass.some((c) => c?.name?.includes("طلا") || c?.name?.toLowerCase().includes("gold")) ||
    topAssets.some((a) => a?.className?.includes("طلا") || a?.className?.toLowerCase().includes("gold"));

  const hasStocks =
    byClass.some((c) => c?.name?.includes("سهام") || c?.name?.includes("بورس") || c?.name?.toLowerCase().includes("stock")) ||
    topAssets.some((a) => a?.className?.includes("سهام") || a?.className?.includes("بورس") || a?.className?.toLowerCase().includes("stock"));

  const hasRealEstate =
    byClass.some((c) => c?.name?.includes("ملک") || c?.name?.includes("املاک") || c?.name?.toLowerCase().includes("real")) ||
    topAssets.some((a) => a?.className?.includes("ملک") || a?.className?.includes("املاک"));

  const hasDebts = debts.length > 0 || (s?.netWorth?.totalDebtToman ?? 0) > 0;
  const hasIncome = (s?.cashflow?.avgMonthlyIncomeToman ?? 0) > 0 || (s?.cashflow?.currentMonth?.incomeToman ?? 0) > 0;

  const cards: typeof OWNER_STARTER_CARDS = [];

  // ۱. دسته‌های هزینه و نشتی‌ها
  cards.push({
    category: "expenses_job",
    badge: "دسته‌های هزینه",
    icon: "receipt",
    title: "تحلیل دسته‌های هزینه و نشتی‌ها",
    desc: "شناسایی هزینه‌های پرتکرار، اشتراک‌ها و راه‌های کاهش مخارج جاری",
    prompt: "دسته‌های هزینه‌ای من را بر اساس تراکنش‌های ثبت‌شده تحلیل کن. کدام هزینه‌ها بیشترین سهم را دارند و چطور می‌توانم هزینه‌های جاری و نشتی‌های مالی‌ام را کاهش دهم تا دوره تاب‌آوری نقدی‌ام بیشتر شود؟",
  });

  // ۲. وضعیت شغلی و جریان درآمد
  cards.push({
    category: "expenses_job",
    badge: hasIncome ? "امنیت درآمد و شغل" : "جریان درآمدی",
    icon: "briefcase",
    title: hasIncome ? "بودجه‌بندی حقوق و درآمد ماهانه" : "برنامه‌ریزی تنوع جریان درآمد",
    desc: hasIncome ? "تخصیص هوشمند درآمد ماهانه (قانون ۵۰/۳۰/۲۰) و پس‌انداز منظم" : "راهکارهای ایجاد درآمد پایدار و مدیریت جریان ورودی نقدی",
    prompt: hasIncome
      ? "جریان درآمد ماهانه من را بررسی کن. چطور حقوق و درآمدم را به شکل بهینه میان مخارج ضروری، پس‌انداز و سرمایه‌گذاری تقسیم کنم تا امنیت مالی بالاتری داشته باشم؟"
      : "وضعیت جریان درآمدی و نقدینگی مرا تحلیل کن. در شرایط کنونی چه استراتژی‌ای برای مدیریت مخارج و افزایش درآمدهای جدید پیشنهاد می‌کنی؟",
  });

  // ۳. کریپتو و تتر (تنها اگر کاربر رمزارز یا تتر داشته باشد)
  if (hasCrypto) {
    cards.push({
      category: "trading_invest",
      badge: hasTether ? "تتر و رمزارز" : "بازار رمزارز",
      icon: "crypto",
      title: hasTether ? "مدیریت استیبل‌کوین و پوشش ریسک ارزی" : "تحلیل دارایی‌های کریپتو و مدیریت ریسک",
      desc: hasTether ? "استراتژی تبدیل تتر، پوشش نوسان ارز و نقدشوندگی" : "بررسی پورتفوی رمزارز و استراتژی نوسان‌گیری یا هولد",
      prompt: hasTether
        ? "موجودی تتر و رمزارز مرا در برابر تورم و نوسان ارز تحلیل کن. چه زمان و به چه میزان برای هزینه‌ها تبدیل انجام دهم و چطور از اصل سرمایه محافظت کنم؟"
        : "وضعیت پورتفوی رمزارز مرا تحلیل کن. برای کنترل ریسک نوسانات و خروج به موقع به استیبل‌کوین یا تومان چه برنامه‌ای پیشنهاد می‌دهی؟",
    });
  }

  // ۴. طلا و مسکوکات (تنها در صورت داشتن طلا در سبد)
  if (hasGold) {
    cards.push({
      category: "trading_invest",
      badge: "طلا و مسکوکات",
      icon: "portfolio",
      title: "نقش طلا در سبد دارایی و حفظ ارزش",
      desc: "تحلیل بازدهی طلا در برابر تورم و استراتژی فروش یا حفظ",
      prompt: "دارایی‌های طلای من چه سهمی از کل ارزش خالص مرا تشکیل می‌دهند؟ در مقایسه با سایر بازارها، آیا افزایش سهم طلا یا صندوق‌های طلا را پیشنهاد می‌کنی؟",
    });
  }

  // ۵. بورس و سهام (تنها در صورت داشتن سهام)
  if (hasStocks) {
    cards.push({
      category: "trading_invest",
      badge: "بازار بورس",
      icon: "portfolio",
      title: "تنوع‌بخشی سهام و مدیریت بازدهی بورس",
      desc: "تحلیل عملکرد سبد بورسی، سود تقسیمی و مدیریت ریسک",
      prompt: "ترکیب سهام و صندوق‌های بورسی مرا بررسی کن. با توجه به شرایط اقتصادی، چه بازتنظیم (Rebalance) در سبد سهام پیشنهاد می‌کنی؟",
    });
  }

  // ۶. املاک (تنها در صورت داشتن ملک)
  if (hasRealEstate) {
    cards.push({
      category: "trading_invest",
      badge: "املاک و مستغلات",
      icon: "portfolio",
      title: "بازدهی املاک و جریان نقدی اجاره",
      desc: "بررسی سهم املاک در ثروت کل و بهینه‌سازی درآمد غیرفعال",
      prompt: "سهم املاک در ترازنامه مرا بررسی کن. چطور می‌توانم جریان نقدی غیرفعال (اجاره) را از این دارایی‌ها بهینه‌تر دریافت کنم؟",
    });
  }

  // اگر کاربر در هیچ بازار مالی (کریپتو، طلا، سهام) فعال نبود، یک کارت عمومی بدون ریسک نشان می‌دهیم
  if (!hasCrypto && !hasGold && !hasStocks) {
    cards.push({
      category: "trading_invest",
      badge: "سرمایه‌گذاری",
      icon: "portfolio",
      title: "حفظ ارزش پول و پس‌انداز کم‌ریسک",
      desc: "روش‌های مقابله با تورم از طریق صندوق‌های درآمد ثابت و پس‌انداز",
      prompt: "با توجه به اینکه در بازارهای پرریسک مالی فعال نیستم، بهترین راهکار برای حفظ ارزش پول نقد و پس‌انداز ماهانه‌ام در برابر تورم چیست؟",
    });
  }

  // ۷. صندوق نقدینگی و اضطراری بانکی
  cards.push({
    category: "expenses_job",
    badge: "صندوق اضطراری",
    icon: "briefcase",
    title: "ساخت صندوق اضطراری و تاب‌آوری مالی",
    desc: "محاسبه ۳ تا ۶ ماه مخارج ضروری برای سپر امن در برابر شوک‌های مالی",
    prompt: "با توجه به میانگین هزینه‌های ماهانه من، مبلغ ایده‌آل برای صندوق اضطراری من چقدر است و موجودی فعلی نقد من در بانک‌ها تا چند ماه پاسخگوی شرایط بحرانی است؟",
  });

  // ۸. بدهی‌ها و اقساط
  cards.push({
    category: "debts_purchases",
    badge: hasDebts ? "بدهی و اقساط" : "کنترل تعهدات",
    icon: "installments",
    title: hasDebts ? "مدیریت بدهی‌ها و اولویت‌بندی اقساط" : "استراتژی زندگی بدون بدهی",
    desc: hasDebts ? "بررسی سررسیدهای پیش‌رو و بهترین استراتژی تسویه بدهی‌ها" : "روش‌های استفاده بهینه از جریان نقدینگی بدون افتادن در تله بدهی",
    prompt: hasDebts
      ? "وضعیت بدهی‌ها و تعهدات اقساطی مرا بر اساس داده‌های ثبت‌شده بررسی کن. اولویت تسویه آنها چگونه باید باشد تا کمترین سود و فشار پرداخت شود؟"
      : "من بدهی ثبت‌شده‌ای ندارم؛ چطور این انضباط مالی را حفظ کنم و مازاد نقدی‌ام را بدون ایجاد تعهدات سنگین رشد دهم؟",
  });

  // ۹. خریدهای آینده
  cards.push({
    category: "debts_purchases",
    badge: "خریدهای آینده",
    icon: "gift",
    title: "برنامه‌ریزی و فازبندی خریدهای بزرگ",
    desc: "فازبندی اهداف مالی، برآورد هزینه و تامین مالی هدفمند",
    prompt: "من در ماه‌های آینده تصمیم به خریدهای ضروری و تجهیزاتی دارم. چطور این خریدها را فازبندی کنم، سقف بودجه تعیین کنم و بدون ایجاد کسری نقدینگی آنها را تامین مالی نمایم؟",
  });

  return cards;
}

const MEMORY_KIND: Record<string, string> = { goal: "هدف", preference: "ترجیح", constraint: "محدودیت", fact: "واقعیت" };

const visible = (text: string) => {
  const i = text.indexOf(MARKER);
  return i < 0 ? text : text.slice(0, i);
};
const fa = (n: number) => Math.round(n).toLocaleString("fa-IR");

export default function AssistantChat({
  configured,
  initialConversations,
  initialMemories,
  isOwner = false,
  s = null,
}: {
  configured: boolean;
  initialConversations: ConversationSummary[];
  initialMemories: Memory[];
  isOwner?: boolean;
  s?: FinancialSnapshot | null;
}) {
  const starterCards = isOwner ? OWNER_STARTER_CARDS : buildDynamicStarterCards(s);
  const [conversations, setConversations] = useState(initialConversations);
  const [memories, setMemories] = useState(initialMemories);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [pTitle, setPTitle] = useState("");
  const [pAmount, setPAmount] = useState("");
  const [pUrgency, setPUrgency] = useState<"critical" | "high" | "medium" | "low">("medium");
  const router = useRouter();
  const [starterCategory, setStarterCategory] = useState<StarterCategory>("all");
  const [pendingProposals, setPendingProposals] = useState<AgentProposalMeta[]>([]);
  const [decidingIds, setDecidingIds] = useState<Record<string, boolean>>({});
  const [pendingImage, setPendingImage] = useState<{
    mimeType: "image/jpeg" | "image/png" | "image/webp";
    data: string;
    name: string;
  } | null>(null);
  const [, startTransition] = useTransition();
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const activeIdRef = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  activeIdRef.current = activeId;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  const refreshLists = useCallback(() => {
    startTransition(async () => {
      const [c, m, p] = await Promise.all([
        listConversationsAction(),
        listMemoriesAction(),
        listPendingAgentProposalsAction(),
      ]);
      if (c.ok) setConversations(c.data);
      if (m.ok) setMemories(m.data);
      if (p.ok) setPendingProposals(p.data);
    });
  }, []);

  useEffect(() => {
    refreshLists();
  }, [refreshLists]);

  const openConversation = useCallback(async (id: string) => {
    const reqId = ++requestIdRef.current;
    abortRef.current?.abort();
    activeIdRef.current = id;
    setActiveId(id);
    setBusy(false);
    setStatus(null);
    setEditingId(null);
    setShowHistory(false);
    setLoadingConv(true);
    const res = await loadConversationAction(id);
    if (reqId !== requestIdRef.current) return;
    setLoadingConv(false);
    if (res.ok) setMessages(res.data.map((m: StoredMessage) => ({ id: m.id, role: m.role, content: m.content, meta: m.meta })));
    else setNotice(res.message);
  }, []);

  const newConversation = useCallback(() => {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    activeIdRef.current = null;
    setActiveId(null);
    setBusy(false);
    setStatus(null);
    setMessages([]);
    setEditingId(null);
    setInput("");
    setPendingImage(null);
    setShowHistory(false);
    inputRef.current?.focus();
  }, []);

  const send = useCallback(
    async (text: string, opts: { editId?: string | null } = {}) => {
      const message = text.trim();
      const img = pendingImage;
      if ((!message && !img) || busy) return;
      if (!configured) {
        setNotice("گفتگو با دستیار فعلاً در دسترس نیست.");
        return;
      }
      const reqId = ++requestIdRef.current;
      setNotice(null);
      setBusy(true);
      setStatus("در حال ارسال…");
      setInput("");
      setPendingImage(null);
      setEditingId(null);
      const tempUser = `tmp-u-${Date.now()}`;
      const tempModel = `tmp-m-${Date.now()}`;
      const displayUserText = message || (img ? `تصویر پیوست‌شده: ${img.name}` : "");
      setMessages((prev) => {
        const base = opts.editId ? prev.slice(0, Math.max(0, prev.findIndex((m) => m.id === opts.editId))) : prev;
        return [...base, { id: tempUser, role: "user", content: displayUserText, meta: {} }, { id: tempModel, role: "model", content: "", meta: {}, pending: true }];
      });

      const controller = new AbortController();
      abortRef.current = controller;
      let conversationId = activeIdRef.current;
      const handleEvent = (ev: Record<string, any>) => {
        if (reqId !== requestIdRef.current) return;
        if (ev.type === "meta") {
          conversationId = ev.conversationId;
          activeIdRef.current = ev.conversationId;
          setActiveId(ev.conversationId);
        } else if (ev.type === "status") setStatus(ev.label);
        else if (ev.type === "text") {
          setStatus(null);
          setMessages((prev) => prev.map((m) => (m.id === tempModel ? { ...m, content: m.content + ev.delta } : m)));
        } else if (ev.type === "reset") {
          setMessages((prev) => prev.map((m) => (m.id === tempModel ? { ...m, content: ev.content } : m)));
        } else if (ev.type === "done") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempModel
                ? {
                    id: ev.messageId,
                    role: "model",
                    content: ev.content,
                    meta: {
                      suggestions: ev.suggestions,
                      proposals: ev.proposals,
                      purchaseCards: ev.purchaseCards,
                      actionProposals: ev.actionProposals,
                      model: ev.model,
                    },
                  }
                : m,
            ),
          );
        } else if (ev.type === "error") {
          setMessages((prev) => prev.map((m) => (m.id === tempModel ? { ...m, pending: false, error: ev.message } : m)));
        }
      };
      try {
        const res = await fetch("/api/assistant/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message,
            conversationId,
            editMessageId: opts.editId ?? null,
            image: img ? { mimeType: img.mimeType, data: img.data } : undefined,
          }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error || "ارسال پیام ناموفق بود.");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done || reqId !== requestIdRef.current) break;
          buffer += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (!line) continue;
            handleEvent(JSON.parse(line));
          }
        }
        if (buffer.trim() && reqId === requestIdRef.current) {
          handleEvent(JSON.parse(buffer.trim()));
        }
      } catch (e) {
        if (reqId === requestIdRef.current) {
          if (controller.signal.aborted) {
            setMessages((prev) => prev.map((m) => (m.id === tempModel ? { ...m, pending: false, error: "متوقف شد." } : m)));
          } else {
            setMessages((prev) => prev.map((m) => (m.id === tempModel ? { ...m, pending: false, error: e instanceof Error ? e.message : "خطا" } : m)));
          }
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setBusy(false);
          setStatus(null);
          abortRef.current = null;
          // Real ids for the user message (edit needs them) come from the server.
          if (conversationId && activeIdRef.current === conversationId) {
            const fresh = await loadConversationAction(conversationId);
            if (reqId === requestIdRef.current && activeIdRef.current === conversationId && fresh.ok && fresh.data.length) {
              setMessages((prev) => {
                const errors = prev.filter((m) => m.error && m.role === "model" && !fresh.data.some((d) => d.id === m.id));
                const stored: UiMessage[] = fresh.data.map((m) => ({ id: m.id, role: m.role, content: m.content, meta: m.meta }));
                return errors.length ? [...stored, ...errors.map((m) => ({ ...m, pending: false }))] : stored;
              });
            }
          }
          refreshLists();
        }
      }
    },
    [busy, configured, pendingImage, refreshLists],
  );

  // Questions handed over from the dashboard («از دستیار بپرس»).
  useEffect(() => {
    const onAsk = (e: Event) => {
      const q = (e as CustomEvent<string>).detail;
      if (typeof q === "string" && q.trim()) send(q);
    };
    window.addEventListener("assistant:ask", onAsk);
    return () => window.removeEventListener("assistant:ask", onAsk);
  }, [send]);

  const handleImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"] as const;
    if (!allowed.includes(file.type as (typeof allowed)[number])) {
      setNotice("فقط تصویر با فرمت JPG، PNG یا WebP پشتیبانی می‌شود.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setNotice("حجم تصویر نباید بیشتر از ۴ مگابایت باشد.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : "";
      if (!base64) return;
      setPendingImage({
        mimeType: file.type as (typeof allowed)[number],
        data: base64,
        name: file.name,
      });
      setNotice(null);
    };
    reader.readAsDataURL(file);
  };

  const decide = async (messageId: string, p: RecategorizeProposal, decision: "apply" | "dismiss") => {
    if (decidingIds[p.id]) return;
    setDecidingIds((prev) => ({ ...prev, [p.id]: true }));
    try {
      const res = await decideProposalAction(messageId, p.id, decision);
      setNotice(res.message ?? null);
      if (res.ok) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? { ...m, meta: { ...m.meta, proposals: m.meta.proposals?.map((x) => (x.id === p.id ? { ...x, status: decision === "apply" ? "applied" : "dismissed" } : x)) } }
              : m,
          ),
        );
        router.refresh();
      }
    } finally {
      setDecidingIds((prev) => ({ ...prev, [p.id]: false }));
    }
  };

  const decideAction = async (messageId: string | null, ap: AgentProposalMeta, decision: "approve" | "reject") => {
    if (decidingIds[ap.id]) return;
    setDecidingIds((prev) => ({ ...prev, [ap.id]: true }));
    try {
      const res = await decideAgentProposalAction(ap.id, decision);
      setNotice(res.message ?? null);
      if (res.ok) {
        if (messageId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    meta: {
                      ...m.meta,
                      actionProposals: m.meta.actionProposals?.map((x) => (x.id === ap.id ? res.data : x)),
                    },
                  }
                : m,
            ),
          );
        }
        setPendingProposals((prev) =>
          res.data.status === "failed"
            ? prev.map((x) => (x.id === ap.id ? res.data : x))
            : prev.filter((x) => x.id !== ap.id),
        );
        if (res.data.status === "executed") router.refresh();
      }
    } finally {
      setDecidingIds((prev) => ({ ...prev, [ap.id]: false }));
    }
  };

  const lastUserId = [...messages].reverse().find((m) => m.role === "user")?.id;
  const lastModel = [...messages].reverse().find((m) => m.role === "model" && !m.pending && !m.error);

  return (
    <div className="ai-chat">
      <div className="ai-chat-bar">
        <button type="button" className="ai-pill is-primary" onClick={newConversation}>
          <Icon name="plus" size={14} /> <span>گفتگوی تازه</span>
        </button>
        <button
          type="button"
          className="ai-pill is-advisor"
          onClick={() => {
            setShowPurchaseForm((v) => !v);
            setShowHistory(false);
            setShowMemory(false);
          }}
          aria-expanded={showPurchaseForm}
        >
          <Icon name="gift" size={14} /> <span>مشاوره خرید جدید</span>
        </button>
        <button
          type="button"
          className="ai-pill"
          onClick={() => {
            setShowHistory((v) => !v);
            setShowPurchaseForm(false);
            setShowMemory(false);
          }}
          aria-expanded={showHistory}
        >
          <Icon name="clock" size={14} /> <span>گفتگوهای قبلی{conversations.length ? ` (${fa(conversations.length)})` : ""}</span>
        </button>
        <button
          type="button"
          className="ai-pill"
          onClick={() => {
            setShowMemory((v) => !v);
            setShowPurchaseForm(false);
            setShowHistory(false);
          }}
          aria-expanded={showMemory}
        >
          <Icon name="note" size={14} /> <span>حافظه دستیار{memories.length ? ` (${fa(memories.length)})` : ""}</span>
        </button>
      </div>

      {showPurchaseForm && (
        <div className="pa-quick" dir="rtl">
          <div className="pa-quick-banner">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="pa-quick-icon" aria-hidden="true">
                <Icon name="gift" size={20} />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="pa-quick-title">مشاوره خرید جدید</h3>
                  <span className="pa-quick-badge">محاسبه آنی و قطعی</span>
                </div>
                <p className="pa-quick-sub">
                  بودجه، نقدینگی، تعهدات ۳۰ روزه و بهترین منبع تأمین (بانک یا استیبل‌کوین) بلافاصله بررسی می‌شود.
                </p>
              </div>
            </div>
            <button type="button" className="pa-quick-close" aria-label="بستن" onClick={() => setShowPurchaseForm(false)}>
              <Icon name="x" size={16} />
            </button>
          </div>

          <div className="pa-quick-body">
          {/* فیلدهای ورودی به شکل کاشی */}
          <div className="pa-field-grid">
            <div className="pa-field-tile">
              <label className="pa-field-label" htmlFor="pa-title-input">
                <span>نام کالا یا خرید</span>
                <span className="pa-req-tag">الزامی</span>
              </label>
              <input
                id="pa-title-input"
                type="text"
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                placeholder="مثلاً ماشین لباسشویی، گوشی، لپ‌تاپ…"
                className="pa-field-input"
              />
              <div className="pa-presets">
                {["ماشین لباسشویی", "گوشی موبایل", "لپ‌تاپ", "تعمیر خودرو"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`pa-preset-chip${pTitle === preset ? " is-on" : ""}`}
                    onClick={() => setPTitle(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="pa-field-tile">
              <label className="pa-field-label" htmlFor="pa-amount-input">
                <span>مبلغ تقریبی (تومان)</span>
                <span className="pa-opt-tag">اختیاری</span>
              </label>
              <AmountInput
                id="pa-amount-input"
                value={pAmount}
                onValueChange={setPAmount}
                placeholder="مثلاً ۳۵٬۰۰۰٬۰۰۰"
                className="pa-field-input num"
                unit="toman"
                aria-label="مبلغ تقریبی خرید"
              />
              <div className="pa-presets">
                {[
                  ["۱۰ میلیون", "10000000"],
                  ["۲۵ میلیون", "25000000"],
                  ["۵۰ میلیون", "50000000"],
                  ["۱۰۰ میلیون", "100000000"],
                ].map(([lbl, val]) => (
                  <button
                    key={val}
                    type="button"
                    className={`pa-preset-chip${pAmount === val ? " is-on" : ""}`}
                    onClick={() => setPAmount(val)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-[var(--text-3)] num min-h-4">
                {Number(pAmount) > 0 ? (
                  <>
                    معادل <b className="text-[var(--text)]">{fa(Number(pAmount))} تومان</b>
                    {s?.usdToToman && s.usdToToman > 0 ? ` (≈ ${fa(Math.round(Number(pAmount) / s.usdToToman))} دلار)` : ""}
                  </>
                ) : (
                  "اگر مبلغ را ندانید، مشاور خرید بدون حدس‌زدن راهنمایی‌تان می‌کند."
                )}
              </div>
            </div>
          </div>

          {/* چهار کاشی انتخاب فوریت (۲×۲ در موبایل/PWA و ۴ستونه در وب) */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-[var(--text-2)]">میزان فوریت و ضرورت خرید</span>
            <div className="pa-urgency-grid" role="radiogroup" aria-label="میزان فوریت خرید">
              {(
                [
                  { id: "critical", title: "بسیار فوری", sub: "وسیله فعلی خراب شده" },
                  { id: "high", title: "ضروری", sub: "نیاز واقعی و مهم" },
                  { id: "medium", title: "متوسط", sub: "قابل زمان‌بندی" },
                  { id: "low", title: "اختیاری", sub: "قابل تعویق" },
                ] as const
              ).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  role="radio"
                  aria-checked={pUrgency === u.id}
                  data-u={u.id}
                  className={`pa-urgency-tile ${pUrgency === u.id ? "is-selected" : ""}`}
                  onClick={() => setPUrgency(u.id)}
                >
                  <span className="pa-urgency-title">
                    <span className="pa-urgency-dot" aria-hidden="true" />
                    {u.title}
                  </span>
                  <span className="pa-urgency-sub">{u.sub}</span>
                </button>
              ))}
            </div>
          </div>

          {/* دکمه‌های اقدام */}
          <div className="pa-quick-actions">
            <button
              type="button"
              disabled={busy || !pTitle.trim()}
              className="btn btn-primary !min-h-10 !px-4 text-[length:var(--fs-xs)]"
              onClick={async () => {
                const cleanTitle = pTitle.trim();
                if (!cleanTitle || busy) return;
                const amtNum = Number(pAmount);
                setNotice(null);
                setBusy(true);
                setStatus("در حال محاسبه آنی بودجه، نقدینگی و منابع تأمین…");
                try {
                  const res = await quickEvaluatePurchaseAction({
                    conversationId: activeId,
                    title: cleanTitle,
                    estimatedToman: amtNum > 0 ? amtNum : null,
                    urgency: pUrgency,
                  });
                  if (res.ok) {
                    setActiveId(res.data.conversationId);
                    setMessages((prev) => [
                      ...prev,
                      { id: res.data.userMessage.id, role: "user", content: res.data.userMessage.content, meta: {} },
                      { id: res.data.modelMessage.id, role: "model", content: res.data.modelMessage.content, meta: res.data.modelMessage.meta },
                    ]);
                    setShowPurchaseForm(false);
                    setPTitle("");
                    setPAmount("");
                    refreshLists();
                  } else {
                    setNotice(res.message);
                  }
                } catch {
                  setNotice("خطا در اجرای تحلیل سریع خرید. دوباره امتحان کنید.");
                } finally {
                  setBusy(false);
                  setStatus(null);
                }
              }}
            >
              <Icon name="sparkle" size={14} /> تحلیل فوری با مشاور خرید
            </button>
            {configured && (
              <button
                type="button"
                disabled={busy || !pTitle.trim()}
                className="btn btn-soft !min-h-10 !px-3.5 text-[length:var(--fs-xs)]"
                onClick={() => {
                  const cleanTitle = pTitle.trim();
                  if (!cleanTitle) return;
                  const amtNum = Number(pAmount);
                  const urgencyFa = pUrgency === "critical" ? "بسیار فوری (وسیله فعلی خراب شده)" : pUrgency === "high" ? "ضروری" : pUrgency === "low" ? "اختیاری" : "متوسط";
                  const prompt = amtNum > 0
                    ? `می‌خواهم «${cleanTitle}» با مبلغ تقریبی ${fa(amtNum)} تومان بخرم. میزان فوریت آن ${urgencyFa} است و در بودجه ثبت نکرده‌ام. لطفاً با مشاور خرید بررسی کن آیا الان زمان مناسبی است و در صورت خرید از کدام منبع یا کیف‌پول تأمین شود؟`
                    : `می‌خواهم «${cleanTitle}» بخرم (مبلغ دقیقش را هنوز مشخص نکرده‌ام). میزان فوریت آن ${urgencyFa} است و در بودجه ثبت نکرده‌ام. لطفاً با مشاور خرید بررسی کن و بگو چه اطلاعاتی لازم است.`;
                  setShowPurchaseForm(false);
                  setPTitle("");
                  setPAmount("");
                  send(prompt);
                }}
              >
                پرسش تشریحی از هوش مصنوعی
              </button>
            )}
            <button type="button" className="btn btn-ghost !min-h-10 !px-3 text-[length:var(--fs-xs)]" onClick={() => setShowPurchaseForm(false)}>
              بستن
            </button>
          </div>
          </div>
        </div>
      )}

      {showHistory && (
        <div className="card ai-panel">
          {conversations.length === 0 ? (
            <p className="muted text-[length:var(--fs-xs)]">هنوز گفتگویی ذخیره نشده است.</p>
          ) : (
            <ul role="list" className="ai-conv-list">
              {conversations.map((c) => (
                <li key={c.id} className={c.id === activeId ? "is-active" : undefined}>
                  <button type="button" className="ai-conv-open" onClick={() => openConversation(c.id)} dir="auto">
                    <span className="truncate">{c.title}</span>
                    <span className="muted text-[length:var(--fs-micro)]">{new Date(c.updatedAt).toLocaleDateString("fa-IR")}</span>
                  </button>
                  <button
                    type="button"
                    className="ai-icon-btn"
                    aria-label="تغییر نام"
                    onClick={async () => {
                      const t = window.prompt("نام تازه‌ی گفتگو", c.title);
                      if (t == null) return;
                      await renameConversationAction(c.id, t);
                      refreshLists();
                    }}
                  >
                    <Icon name="note" size={14} />
                  </button>
                  <button
                    type="button"
                    className="ai-icon-btn"
                    aria-label="حذف گفتگو"
                    onClick={async () => {
                      if (!window.confirm("این گفتگو برای همیشه حذف شود؟")) return;
                      await deleteConversationAction(c.id);
                      if (c.id === activeId) newConversation();
                      refreshLists();
                    }}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showMemory && (
        <div className="card ai-panel">
          <p className="muted mb-2 text-[length:var(--fs-xs)] leading-5">
            نکته‌هایی که در گفتگو گفته‌اید (هدف‌ها، ترجیح‌ها، محدودیت‌ها). اعداد مالی هر بار تازه از داده‌های شما خوانده می‌شوند، نه از این فهرست.
          </p>
          {memories.length === 0 ? (
            <p className="muted text-[length:var(--fs-xs)]">چیزی ذخیره نشده است.</p>
          ) : (
            <ul role="list" className="ai-conv-list">
              {memories.map((m) => (
                <li key={m.id}>
                  <span className="ai-mem-kind">{MEMORY_KIND[m.kind] ?? m.kind}</span>
                  <span className="min-w-0 flex-1 text-[length:var(--fs-sm)]" dir="auto">{m.content}</span>
                  <button
                    type="button"
                    className="ai-icon-btn"
                    aria-label="ویرایش"
                    onClick={async () => {
                      const t = window.prompt("اصلاح یادداشت", m.content);
                      if (t == null) return;
                      await updateMemoryAction(m.id, t);
                      refreshLists();
                    }}
                  >
                    <Icon name="note" size={14} />
                  </button>
                  <button
                    type="button"
                    className="ai-icon-btn"
                    aria-label="حذف"
                    onClick={async () => {
                      await deleteMemoryAction(m.id);
                      refreshLists();
                    }}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {pendingProposals.length > 0 && (
        <div className="card ai-panel ai-proposals" dir="rtl">
          <p className="text-[length:var(--fs-xs)] font-bold text-[var(--text)]">
            اقدام‌های پیشنهادی در انتظار تأیید ({fa(pendingProposals.length)})
          </p>
          {pendingProposals.map((ap) => (
            <div key={ap.id} className="ai-proposal">
              <div className="min-w-0 flex-1">
                <b className="block truncate text-[length:var(--fs-sm)]" dir="auto">{ap.title}</b>
                <span className="muted block text-[length:var(--fs-xs)]" dir="auto">{ap.summary}</span>
                {ap.executionError && (
                  <span className="block text-[length:var(--fs-xs)] text-[var(--negative)]" dir="auto">{ap.executionError}</span>
                )}
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  disabled={Boolean(decidingIds[ap.id])}
                  className="btn btn-primary !min-h-8 !px-3 text-[length:var(--fs-xs)]"
                  onClick={() => decideAction(null, ap, "approve")}
                >
                  {ap.status === "failed" ? "تلاش مجدد" : "تأیید و اجرا"}
                </button>
                <button
                  type="button"
                  disabled={Boolean(decidingIds[ap.id])}
                  className="btn btn-ghost !min-h-8 !px-2 text-[length:var(--fs-xs)]"
                  onClick={() => decideAction(null, ap, "reject")}
                >
                  رد
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="ai-thread" aria-live="polite">
        {loadingConv && <p className="muted text-[length:var(--fs-sm)]">در حال بارگذاری گفتگو…</p>}
        {!loadingConv && messages.length === 0 && (
          <div className="ai-empty">
            <div className="ai-empty-avatar" aria-hidden="true">
              <Icon name="sparkle" size={26} />
            </div>
            <h2 className="ai-empty-title">دستیار هوشمند توازن</h2>
            <p className="ai-empty-desc">
              تحلیل و پاسخ‌گویی بر اساس داده‌های زنده و واقعی حساب‌ها، هزینه‌ها، وضعیت شغلی، ترید و سود سرمایه، بدهی‌ها و بودجه‌های شما.
            </p>
            <div className="ai-starters-tabs" role="tablist" aria-label="دسته‌بندی موضوعات">
              {STARTER_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={starterCategory === cat.id}
                  className={`ai-starters-tab ${starterCategory === cat.id ? "is-active" : ""}`}
                  onClick={() => setStarterCategory(cat.id)}
                >
                  <Icon name={cat.icon} size={13} />
                  <span>{cat.label}</span>
                  <span className="ai-tab-count num">
                    {fa(cat.id === "all" ? starterCards.length : starterCards.filter((c) => c.category === cat.id).length)}
                  </span>
                </button>
              ))}
            </div>
            <div className="ai-starters-grid">
              {starterCards.filter((c) => starterCategory === "all" || c.category === starterCategory).map((c) => (
                <button
                  key={c.title}
                  type="button"
                  className="ai-starter-card"
                  data-cat={c.category}
                  onClick={() => send(c.prompt)}
                  disabled={busy || !configured}
                >
                  <div className="ai-starter-icon">
                    <Icon name={c.icon} size={18} />
                  </div>
                  <div className="ai-starter-text">
                    <div className="ai-starter-head">
                      <b className="ai-starter-title">{c.title}</b>
                      <span className="ai-starter-badge">{c.badge}</span>
                    </div>
                    <span className="ai-starter-desc">{c.desc}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`ai-msg ai-msg-${m.role}`}>
            {m.role === "user" ? (
              <div className="ai-user-wrap">
                <div className="ai-bubble" dir="auto">
                  {m.content}
                </div>
                {m.id === lastUserId && !busy && !m.id.startsWith("tmp-") && (
                  <button
                    type="button"
                    className="ai-edit-btn"
                    onClick={() => {
                      setEditingId(m.id);
                      setInput(m.content);
                      inputRef.current?.focus();
                    }}
                  >
                    <Icon name="note" size={11} />
                    <span>ویرایش پیام</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="ai-answer">
                <div className="ai-model-header">
                  <div className="ai-avatar" aria-hidden="true">
                    <Icon name="sparkle" size={13} />
                  </div>
                  <span className="ai-model-name">دستیار هوشمند</span>
                  {m.meta.model && <span className="ai-model-tag" dir="ltr">{m.meta.model}</span>}
                </div>
                <div className="ai-answer-body">
                  {m.content ? <Markdown text={visible(m.content)} /> : null}
                  {m.pending && !m.content && (
                    <div className="ai-status">
                      <span className="ai-dots" aria-hidden="true"><i /><i /><i /></span>
                      <span>{status ?? "در حال تحلیل و تنظیم پاسخ…"}</span>
                    </div>
                  )}
                  {m.pending && m.content && status && (
                    <div className="ai-status is-streaming">
                      <span className="ai-dots" aria-hidden="true"><i /><i /><i /></span>
                      <span className="muted">{status}</span>
                    </div>
                  )}
                  {m.error && (
                    <div className="ai-error flex flex-wrap items-center justify-between gap-2" role="alert">
                      <span className="flex items-center gap-1.5">
                        <Icon name="alert" size={14} /> {m.error}
                      </span>
                      {!busy && (
                        <button
                          type="button"
                          className="btn btn-soft !min-h-7 !px-2.5 text-[length:var(--fs-xs)]"
                          onClick={() => {
                            const prevUser = [...messages]
                              .slice(0, messages.findIndex((x) => x.id === m.id))
                              .reverse()
                              .find((x) => x.role === "user");
                            if (prevUser?.content) send(prevUser.content);
                          }}
                        >
                          تلاش مجدد
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {(m.meta.purchaseCards ?? []).length > 0 && (
                  <div className="space-y-3">
                    {m.meta.purchaseCards!.map((card) => (
                      <PurchaseAdvisorCard
                        key={card.id}
                        messageId={m.id}
                        card={card}
                        budgets={s?.budgetDetails ?? []}
                        onUpdated={(st, msg) => {
                          if (msg) setNotice(msg);
                          setMessages((prev) =>
                            prev.map((msgRow) =>
                              msgRow.id === m.id
                                ? {
                                    ...msgRow,
                                    meta: {
                                      ...msgRow.meta,
                                      purchaseCards: msgRow.meta.purchaseCards?.map((c) => (c.id === card.id ? { ...c, actionStatus: st } : c)),
                                    },
                                  }
                                : msgRow,
                            ),
                          );
                        }}
                      />
                    ))}
                  </div>
                )}
                {(m.meta.proposals ?? []).length > 0 && (
                  <div className="ai-proposals">
                    <p className="muted text-[length:var(--fs-xs)]">پیشنهاد اصلاح دسته‌بندی — تا تأیید نکنید چیزی تغییر نمی‌کند:</p>
                    {m.meta.proposals!.map((p) => (
                      <div key={p.id} className="ai-proposal">
                        <div className="min-w-0 flex-1">
                          <b className="block truncate text-[length:var(--fs-sm)]" dir="auto">{p.description || "بدون شرح"}</b>
                          <span className="muted block text-[length:var(--fs-xs)]">
                            {p.entryDate ? new Date(p.entryDate).toLocaleDateString("fa-IR") : ""} · {fa(p.amountToman)} تومان · {p.fromCategory ?? "بدون دسته"} ← <b>{p.toCategoryName}</b> · اطمینان {fa(p.confidence * 100)}٪
                          </span>
                          {p.reason && <span className="muted block text-[length:var(--fs-xs)]" dir="auto">{p.reason}</span>}
                        </div>
                        {p.status === "pending" ? (
                          <div className="flex shrink-0 gap-1.5">
                            <button type="button" disabled={Boolean(decidingIds[p.id])} className="btn btn-primary !min-h-8 !px-3 text-[length:var(--fs-xs)]" onClick={() => decide(m.id, p, "apply")}>
                              اعمال
                            </button>
                            <button type="button" disabled={Boolean(decidingIds[p.id])} className="btn btn-ghost !min-h-8 !px-2 text-[length:var(--fs-xs)]" onClick={() => decide(m.id, p, "dismiss")}>
                              رد
                            </button>
                          </div>
                        ) : (
                          <span className="muted shrink-0 text-[length:var(--fs-xs)]">{p.status === "applied" ? "اعمال شد ✓" : "رد شد"}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {(m.meta.actionProposals ?? []).length > 0 && (
                  <div className="ai-proposals">
                    <p className="muted text-[length:var(--fs-xs)]">پیشنهاد اقدام مالی هوشمند — تا تأیید نکنید هیچ تغییری ثبت نمی‌شود:</p>
                    {m.meta.actionProposals!.map((ap) => (
                      <div key={ap.id} className="ai-proposal">
                        <div className="min-w-0 flex-1">
                          <b className="block truncate text-[length:var(--fs-sm)]" dir="auto">{ap.title}</b>
                          <span className="muted block text-[length:var(--fs-xs)]" dir="auto">{ap.summary}</span>
                          {ap.executionError && (
                            <span className="block text-[length:var(--fs-xs)] text-[var(--negative)]" dir="auto">{ap.executionError}</span>
                          )}
                        </div>
                        {ap.status === "pending" || ap.status === "failed" ? (
                          <div className="flex shrink-0 gap-1.5">
                            <button type="button" disabled={Boolean(decidingIds[ap.id])} className="btn btn-primary !min-h-8 !px-3 text-[length:var(--fs-xs)]" onClick={() => decideAction(m.id, ap, "approve")}>
                              {ap.status === "failed" ? "تلاش مجدد" : "تأیید و اجرا"}
                            </button>
                            <button type="button" disabled={Boolean(decidingIds[ap.id])} className="btn btn-ghost !min-h-8 !px-2 text-[length:var(--fs-xs)]" onClick={() => decideAction(m.id, ap, "reject")}>
                              رد
                            </button>
                          </div>
                        ) : (
                          <span className="muted shrink-0 text-[length:var(--fs-xs)]">
                            {ap.status === "executed" ? "اجرا شد ✓" : ap.status === "rejected" ? "رد شد" : "تأیید شده"}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {!m.pending && m.content && (
                  <div className="ai-tools">
                    <button type="button" className="ai-link" onClick={() => navigator.clipboard?.writeText(visible(m.content))}>
                      <Icon name="copy" size={12} /> کپی پاسخ
                    </button>
                  </div>
                )}
                {m === lastModel && !busy && (m.meta.suggestions ?? []).length > 0 && (
                  <div className="ai-chips">
                    {m.meta.suggestions!.map((s) => (
                      <button key={s} type="button" className="ai-chip-btn" onClick={() => send(s)} dir="auto">
                        <Icon name="sparkle" size={11} />
                        <span>{s}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {notice && (
        <p className="ai-notice" role="status">
          {notice}
          <button type="button" className="ai-icon-btn" aria-label="بستن" onClick={() => setNotice(null)}>
            <Icon name="x" size={12} />
          </button>
        </p>
      )}

      <form
        className="ai-composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(input, { editId: editingId });
        }}
      >
        {editingId && (
          <div className="ai-editing">
            ویرایش آخرین پیام — پاسخ قبلی جایگزین می‌شود.
            <button type="button" className="ai-link" onClick={() => { setEditingId(null); setInput(""); }}>
              انصراف
            </button>
          </div>
        )}
        {pendingImage && (
          <div className="ai-editing" dir="rtl">
            <span className="truncate">تصویر پیوست‌شده: {pendingImage.name}</span>
            <button type="button" className="ai-link" onClick={() => setPendingImage(null)}>
              حذف تصویر
            </button>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleImagePick}
        />
        <button
          type="button"
          className="ai-icon-btn shrink-0"
          disabled={!configured || busy}
          onClick={() => fileInputRef.current?.click()}
          aria-label="پیوست تصویر رسید یا اسکرین‌شات"
          title="پیوست تصویر رسید یا اسکرین‌شات"
        >
          <Icon name="snapshot" size={18} />
        </button>
        <textarea
          ref={inputRef}
          className="ai-input"
          value={input}
          dir="auto"
          rows={1}
          maxLength={MAX_CHARS}
          placeholder={configured ? "سؤالتان را از دستیار بپرسید…" : "گفتگو فعلاً در دسترس نیست."}
          disabled={!configured}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(input, { editId: editingId });
            }
          }}
        />
        {busy ? (
          <button type="button" className="ai-send is-stop" onClick={() => abortRef.current?.abort()} aria-label="توقف">
            <Icon name="x" size={18} />
          </button>
        ) : (
          <button type="submit" className="ai-send" disabled={(!input.trim() && !pendingImage) || !configured} aria-label="ارسال">
            <Icon name="send" size={18} />
          </button>
        )}
      </form>
      <p className="muted mt-1.5 text-[length:var(--fs-micro)] leading-4">
        پاسخ‌ها با هوش مصنوعی (Gemini) و بر پایه‌ی داده‌های ثبت‌شده‌ی شما ساخته می‌شوند؛ ممکن است خطا داشته باشند و جایگزین مشاور مالی نیستند.
      </p>
    </div>
  );
}
