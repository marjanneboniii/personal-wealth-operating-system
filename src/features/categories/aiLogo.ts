import { getAssistantConfig, getGeminiClient, thinkingConfigFor, usableModels } from "@/features/assistant/gemini";
import type { IconName } from "@/components/ui/Icon";

/**
 * Allowed icons for AI-generated custom expense groups.
 * All are geometric, non-duplicate SVGs in `Icon.tsx`.
 */
export const CUSTOM_GROUP_ICONS: ReadonlyArray<IconName> = [
  "cat-pet",
  "cat-sport",
  "cat-coffee",
  "cat-baby",
  "cat-garden",
  "cat-music",
  "cat-travel",
  "cat-jewelry",
  "cat-camera",
  "cat-tools",
  "cat-bills",
  "cat-kitchen",
  "cat-electric",
  "cat-digital",
  "cat-hygiene",
  "cat-beauty",
  "cat-health",
  "cat-telecom",
  "cat-finance",
  "cat-education",
  "cat-misc",
  "food",
  "home",
  "car",
  "shirt",
  "plane",
  "users",
  "shield",
  "briefcase",
  "receipt",
  "gift",
  "bag",
  "book",
  "heart",
  "hammer",
  "ring",
];

/** Varied minimal colors — excludes orange, pink, and dark purple (soft lavender allowed). */
export const CUSTOM_GROUP_COLORS: ReadonlyArray<string> = [
  "#059669",
  "#2563eb",
  "#0891b2",
  "#52796f",
  "#a16207",
  "#5b6ee1",
  "#0369a1",
  "#0d9488",
  "#8b80d6",
  "#64748b",
  "#dc2626",
  "#0284c7",
  "#65a30d",
  "#475569",
  "#78716c",
  "#15803d",
  "#854d0e",
  "#10b981",
];

export type GuessedCategoryAppearance = {
  icon: IconName;
  color: string;
  suggestions: string[];
  byAi: boolean;
};

const RULES: Array<{
  keywords: string[];
  icon: IconName;
  color: string;
  suggestions: string[];
}> = [
  {
    keywords: ["حیوان", "سگ", "گربه", "پت", "پرنده", "دامپزشک", "pet", "dog", "cat"],
    icon: "cat-pet",
    color: "#0d9488",
    suggestions: ["غذای حیوان خانگی", "دامپزشکی و واکسن", "لوازم و اسباب‌بازی"],
  },
  {
    keywords: ["ورزش", "باشگاه", "بدنسازی", "فوتبال", "شنا", "یوگا", "پیلاتس", "دوچرخه", "gym", "sport", "fitness"],
    icon: "cat-sport",
    color: "#059669",
    suggestions: ["شهریه باشگاه", "مکمل و تغذیه ورزشی", "تجهیزات ورزشی"],
  },
  {
    keywords: ["کافه", "قهوه", "چای", "بستنی", "شیرینی", "کیک", "نانوایی", "coffee", "cafe"],
    icon: "cat-coffee",
    color: "#854d0e",
    suggestions: ["قهوه و نوشیدنی", "کیک و شیرینی", "دورهمی کافه"],
  },
  {
    keywords: ["کودک", "نوزاد", "بچه", "مهد", "سیسمونی", "پوشک", "اسباب‌بازی", "baby", "kid"],
    icon: "cat-baby",
    color: "#0284c7",
    suggestions: ["پوشک و بهداشتی کودک", "لباس کودک", "مهد و نگهداری"],
  },
  {
    keywords: ["گل", "گیاه", "باغ", "باغچه", "کشاورزی", "نهال", "plant", "garden"],
    icon: "cat-garden",
    color: "#15803d",
    suggestions: ["گل و گیاه آپارتمانی", "خاک و کود", "ابزار باغبانی"],
  },
  {
    keywords: ["موسیقی", "ساز", "گیتار", "پیانو", "کنسرت", "آهنگ", "ویولن", "music", "instrument"],
    icon: "cat-music",
    color: "#1d4ed8",
    suggestions: ["خرید و تعمیر ساز", "کلاس موسیقی", "بلیت کنسرت"],
  },
  {
    keywords: ["سفر", "مسافرت", "تور", "هتل", "بلیت", "پرواز", "چمدان", "اقامت", "travel", "trip"],
    icon: "cat-travel",
    color: "#0e7490",
    suggestions: ["بلیت و حمل‌ونقل", "اقامت و هتل", "هزینه‌های طول سفر"],
  },
  {
    keywords: ["طلا", "جواهر", "ساعت", "نقره", "انگشتر", "اکسسوری", "زیور", "jewelry", "gold"],
    icon: "cat-jewelry",
    color: "#0f766e",
    suggestions: ["طلا و جواهرات", "ساعت و اکسسوری", "تعمیر و جلا"],
  },
  {
    keywords: ["عکاسی", "دوربین", "فیلم", "تدوین", "آتلیه", "لنز", "camera", "photo"],
    icon: "cat-camera",
    color: "#334155",
    suggestions: ["تجهیزات عکاسی", "چاپ و آتلیه", "تعمیر و نگهداری"],
  },
  {
    keywords: ["ابزار", "تعمیر", "ساخت", "آچار", "فنی", "نجاری", "جوشکاری", "tool", "repair"],
    icon: "cat-tools",
    color: "#1e3a8a",
    suggestions: ["ابزار دستی و برقی", "تعمیرات و خدمات", "قطعات مصرفی"],
  },
  {
    keywords: ["قبض", "برق", "آب", "گاز", "تلفن", "عوارض", "شارژ", "bill", "utility"],
    icon: "cat-bills",
    color: "#0891b2",
    suggestions: ["قبض دوره‌ای", "شارژ و خدمات", "عوارض"],
  },
  {
    keywords: ["آشپزخانه", "ظرف", "قابلمه", "پخت", "kitchen"],
    icon: "cat-kitchen",
    color: "#0d9488",
    suggestions: ["ظروف و ابزار پخت", "لوازم برقی کوچک"],
  },
  {
    keywords: ["برق", "روشنایی", "لامپ", "سیم", "electric", "light"],
    icon: "cat-electric",
    color: "#0284c7",
    suggestions: ["لامپ و روشنایی", "تجهیزات برقی"],
  },
  {
    keywords: ["دیجیتال", "موبایل", "لپ‌تاپ", "کامپیوتر", "گجت", "کنسول", "بازی", "digital", "gaming"],
    icon: "cat-digital",
    color: "#1d4ed8",
    suggestions: ["خرید تجهیزات", "لوازم جانبی", "تعمیر و ارتقا"],
  },
  {
    keywords: ["بهداشت", "داروخانه", "شوینده", "نظافت", "hygiene"],
    icon: "cat-hygiene",
    color: "#0891b2",
    suggestions: ["اقلام مصرفی", "شوینده و نظافت"],
  },
  {
    keywords: ["زیبایی", "آرایش", "پوست", "مو", "ناخن", "اسپا", "ماساژ", "beauty"],
    icon: "cat-beauty",
    color: "#0f766e",
    suggestions: ["خدمات زیبایی", "مراقبت پوست و مو"],
  },
  {
    keywords: ["پزشک", "درمان", "دندان", "دارو", "بیمارستان", "سلامت", "health", "medical"],
    icon: "cat-health",
    color: "#dc2626",
    suggestions: ["ویزیت و معاینه", "دارو و آزمایش"],
  },
  {
    keywords: ["اینترنت", "موبایل", "اشتراک", "سیم‌کارت", "telecom", "internet"],
    icon: "cat-telecom",
    color: "#0284c7",
    suggestions: ["بسته اینترنت", "اشتراک سرویس"],
  },
  {
    keywords: ["کتاب", "آموزش", "دوره", "کلاس", "دانشگاه", "مدرسه", "تحریر", "study", "edu"],
    icon: "cat-education",
    color: "#047857",
    suggestions: ["کتاب و منابع", "دوره و شهریه"],
  },
  {
    keywords: ["کار", "شغل", "اداری", "دفتر", "تجارت", "پروژه", "work", "office"],
    icon: "briefcase",
    color: "#1e3a8a",
    suggestions: ["تجهیزات کار", "خدمات و اشتراک‌ها"],
  },
  {
    keywords: ["خودرو", "ماشین", "موتور", "تعمیرگاه", "بنزین", "car", "auto"],
    icon: "car",
    color: "#0369a1",
    suggestions: ["سرویس و نگهداری", "لوازم یدکی"],
  },
  {
    keywords: ["پوشاک", "لباس", "کفش", "کیف", "cloth", "fashion"],
    icon: "shirt",
    color: "#1e40af",
    suggestions: ["پوشاک روزمره", "کفش و اکسسوری"],
  },
  {
    keywords: ["هدیه", "کادو", "خیریه", "نذر", "gift", "charity"],
    icon: "gift",
    color: "#10b981",
    suggestions: ["هدیه مناسبتی", "کمک و خیریه"],
  },
  {
    keywords: ["بیمه", "حمایت", "insurance"],
    icon: "shield",
    color: "#1d4ed8",
    suggestions: ["حق بیمه دوره‌ای", "پوشش تکمیلی"],
  },
  {
    keywords: ["مالی", "بانک", "کارمزد", "مالیات", "finance", "tax"],
    icon: "cat-finance",
    color: "#334155",
    suggestions: ["کارمزد خدمات", "هزینه‌های قانونی"],
  },
  {
    keywords: ["خانه", "مسکن", "دکور", "ساختمان", "home", "house"],
    icon: "home",
    color: "#2563eb",
    suggestions: ["نگهداری و تعمیرات", "تجهیزات خانه"],
  },
];

export function heuristicCategoryAppearance(groupName: string): GuessedCategoryAppearance {
  const normalized = groupName.trim().toLowerCase();
  for (const rule of RULES) {
    if (rule.keywords.some((k) => normalized.includes(k))) {
      return {
        icon: rule.icon,
        color: rule.color,
        suggestions: rule.suggestions,
        byAi: false,
      };
    }
  }
  // Deterministic non-duplicate fallback based on string hash
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  const icon = CUSTOM_GROUP_ICONS[hash % CUSTOM_GROUP_ICONS.length] ?? "cat-misc";
  const color = CUSTOM_GROUP_COLORS[hash % CUSTOM_GROUP_COLORS.length] ?? "#0d9488";
  return {
    icon,
    color,
    suggestions: [groupName.trim() || "هزینه اصلی", `سایر هزینه‌های ${groupName.trim() || "این گروه"}`],
    byAi: false,
  };
}

/**
 * Uses the configured Gemini AI Agent to choose the best custom SVG icon,
 * non-orange/purple/pink hex color, and 2–3 starter subcategories for a new
 * expense group. Falls back cleanly to `heuristicCategoryAppearance` when
 * Gemini is unavailable or times out.
 */
export async function guessCategoryAppearanceWithAI(groupName: string): Promise<GuessedCategoryAppearance> {
  const clean = groupName.trim().slice(0, 60);
  const fallback = heuristicCategoryAppearance(clean);
  if (!clean) return fallback;

  const cfg = getAssistantConfig();
  if (!cfg.configured) return fallback;

  const chain = usableModels(cfg.models);
  const safeName = clean.replace(/["\\\r\n]/g, " ");
  const prompt = `You are a Persian personal-finance taxonomy assistant.
Given the new expense group name: "${safeName}"
Pick the single best matching icon from this exact list:
${CUSTOM_GROUP_ICONS.join(", ")}

Pick the single best matching hex color from this exact list (minimal palette; never orange, pink, or dark purple):
${CUSTOM_GROUP_COLORS.join(", ")}

Also provide 2 or 3 short natural Persian subcategory names for this group.
Respond ONLY with valid JSON matching:
{"icon":"<icon>","color":"<hex>","suggestions":["...","..."]}`;

  const client = getGeminiClient();
  for (const model of chain) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const thinkingConfig = thinkingConfigFor(model);
      const res = await client.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.2,
          maxOutputTokens: 512,
          ...(thinkingConfig ? { thinkingConfig } : {}),
          abortSignal: controller.signal,
        },
      });
      const raw = (res.text?.trim() ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
      const parsed = JSON.parse(raw) as { icon?: string; color?: string; suggestions?: unknown };
      const icon = CUSTOM_GROUP_ICONS.includes(parsed.icon as IconName)
        ? (parsed.icon as IconName)
        : fallback.icon;
      const color = CUSTOM_GROUP_COLORS.includes(parsed.color ?? "")
        ? (parsed.color as string)
        : fallback.color;
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
            .filter((x): x is string => typeof x === "string" && x.trim().length > 0 && x.trim().length <= 60)
            .map((x) => x.trim())
            .slice(0, 3)
        : fallback.suggestions;
      return {
        icon,
        color,
        suggestions: suggestions.length > 0 ? suggestions : fallback.suggestions,
        byAi: true,
      };
    } catch {
      // Try next full-flash fallback model
    } finally {
      clearTimeout(timer);
    }
  }
  return fallback;
}

/**
 * Encodes an icon name and hex color inside a unique user group code:
 * `USRGRP__<icon>__<hex6>__<base36ts>`
 */
export function buildCustomGroupCode(icon: IconName, color: string): string {
  const safeIcon = CUSTOM_GROUP_ICONS.includes(icon) ? icon : "cat-misc";
  const safeHex = CUSTOM_GROUP_COLORS.includes(color) ? color.replace("#", "") : "0d9488";
  const rand = Math.random().toString(36).slice(2, 5);
  return `USRGRP__${safeIcon}__${safeHex}__${Date.now().toString(36)}${rand}`;
}
