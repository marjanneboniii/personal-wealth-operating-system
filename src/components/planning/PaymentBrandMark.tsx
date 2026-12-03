import {
  getAutomobileLogo,
  getBankLogo,
  getInsuranceLogo,
  getIranianBrandLogo,
  getPaymentGatewayLogo,
} from "@/features/branding/persianIcons";

export type BnplBrandMeta = {
  id: string;
  name: string;
  logoSrc: string | null;
  tone: string;
  hint: string;
};

export const BNPL_BRAND_CATALOG: BnplBrandMeta[] = [
  {
    id: "snapppay",
    name: "اسنپ‌پی",
    logoSrc: "/ir-icons/payment-gateways/snap-pay.svg",
    tone: "#0f8a7c",
    hint: "اعتبار اقساطی اسنپ",
  },
  {
    id: "digipay",
    name: "دیجی‌پی",
    logoSrc: "/ir-icons/payment-gateways/digipay.svg",
    tone: "#2d64b3",
    hint: "اعتبار و وام دیجی‌کالا",
  },
  {
    id: "torobpay",
    name: "ترب‌پی",
    logoSrc: "/ir-icons/brands/torob.svg",
    tone: "#c94a59",
    hint: "خرید اقساطی ترب",
  },
  {
    id: "azki",
    name: "ازکی",
    logoSrc: "/ir-icons/brands/azki.svg",
    tone: "#0f889e",
    hint: "اعتبار ازکی‌وام",
  },
  {
    id: "tara",
    name: "تارا",
    logoSrc: null,
    tone: "#8b4c24",
    hint: "اعتبار خرید تارا",
  },
  {
    id: "lendo",
    name: "لندو",
    logoSrc: null,
    tone: "#2c6b4f",
    hint: "وام خرید کالا لندو",
  },
];

function normText(raw?: string | null): string {
  return (raw ?? "")
    .replace(/[\u064A\u0649]/g, "\u06CC")
    .replace(/\u0643/g, "\u06A9")
    .replace(/[\u200c\u200f\u200e\u200b]/g, "")
    .trim()
    .toLowerCase();
}

export function resolveBnplBrand(name?: string | null): BnplBrandMeta | null {
  const clean = normText(name);
  if (!clean) return null;
  if (clean.includes("اسنپ") || clean.includes("snapp")) return BNPL_BRAND_CATALOG[0]!;
  if (clean.includes("دیجیپی") || clean.includes("دیجی پی") || clean.includes("digipay")) {
    return BNPL_BRAND_CATALOG[1]!;
  }
  if (clean.includes("ترب") || clean.includes("torob")) return BNPL_BRAND_CATALOG[2]!;
  if (clean.includes("ازکی") || clean.includes("azki")) return BNPL_BRAND_CATALOG[3]!;
  if (clean.includes("تارا") || clean.includes("tara")) return BNPL_BRAND_CATALOG[4]!;
  if (clean.includes("لندو") || clean.includes("lendo")) return BNPL_BRAND_CATALOG[5]!;
  return null;
}

/** Extra Iranian banking/fintech aliases that map cleanly to official local SVGs. */
function resolveExtendedOfficialLogo(candidates: Array<string | null | undefined>): {
  src: string;
  label: string;
  tone: string;
} | null {
  const joined = candidates.map(normText).filter(Boolean).join(" ");
  if (!joined) return null;

  // 1. Official BNPL brands with dedicated SVG files
  const bnpl = resolveBnplBrand(joined);
  if (bnpl?.logoSrc) {
    return { src: bnpl.logoSrc, label: bnpl.name, tone: bnpl.tone };
  }

  // 2. Popular Iranian digital loan products / neobanks → parent official SVG
  if (joined.includes("ویپاد") || joined.includes("wepod")) {
    return { src: "/ir-icons/banks/pasargad.svg", label: "ویپاد (بانک پاسارگاد)", tone: "#b87a1a" };
  }
  if (joined.includes("بلوبانک") || joined.includes("بلو بانک") || joined.includes("blubank")) {
    return { src: "/ir-icons/banks/blubank.svg", label: "بلوبانک", tone: "#1d6fe2" };
  }
  if (joined.includes("باجت") || joined.includes("bajet")) {
    return { src: "/ir-icons/banks/tejarat.svg", label: "باجت (بانک تجارت)", tone: "#1e5fa8" };
  }
  if (joined.includes("مهربانی") || joined.includes("بام ملی")) {
    return { src: "/ir-icons/banks/melli.svg", label: "بانک ملی", tone: "#0f6d82" };
  }
  if (joined.includes("امید بانک") || joined.includes("بانک امید")) {
    return { src: "/ir-icons/banks/sepah.svg", label: "بانک سپه", tone: "#c27c1a" };
  }
  if (joined.includes("تکنوپی") || joined.includes("تکنولایف") || joined.includes("technopay")) {
    return { src: "/ir-icons/brands/tec-nolife.svg", label: "تکنوپی", tone: "#1e5fa8" };
  }

  // 3. Official Iranian banks, automakers, brands, insurers, payment gateways
  for (const raw of candidates) {
    if (!raw?.trim()) continue;
    const bank = getBankLogo(raw);
    if (bank) return { src: bank, label: raw.trim(), tone: "#0f8a7c" };
  }
  for (const raw of candidates) {
    if (!raw?.trim()) continue;
    const auto = getAutomobileLogo(raw);
    if (auto) return { src: auto, label: raw.trim(), tone: "#2b5b84" };
  }
  for (const raw of candidates) {
    if (!raw?.trim()) continue;
    const brand = getIranianBrandLogo(raw);
    if (brand) return { src: brand, label: raw.trim(), tone: "#0f889e" };
  }
  for (const raw of candidates) {
    if (!raw?.trim()) continue;
    const ins = getInsuranceLogo(raw);
    if (ins) return { src: ins, label: raw.trim(), tone: "#156578" };
  }
  for (const raw of candidates) {
    if (!raw?.trim()) continue;
    const pg = getPaymentGatewayLogo(raw);
    if (pg) return { src: pg, label: raw.trim(), tone: "#2d64b3" };
  }

  return null;
}

type CustomEmblemKind =
  | "tara"
  | "lendo"
  | "sayad_cheque"
  | "vehicle"
  | "home"
  | "carpet"
  | "appliance"
  | "tech"
  | "gold"
  | "medical"
  | "education"
  | "insurance"
  | "bnpl"
  | "loan"
  | "asset"
  | "receivable"
  | "event"
  | "shopping"
  | "travel"
  | "personal";

type PastelCirclePalette = {
  bg: string;
  ink: string;
};

/**
 * Tavazon Signature Circular Pastel Palette (matching the Cheque Purpose / Expense Tiles):
 * Soft airy pastel circle + clean single-color 1.75px line icon.
 * Zero heavy borders, zero dark boxes, zero purple.
 */
const PERSONAL_PASTELS: PastelCirclePalette[] = [
  { bg: "#e7f2ec", ink: "#2c6b4f" }, // Sage Mint
  { bg: "#eaf2fb", ink: "#26598f" }, // Soft Sky
  { bg: "#f5ebe4", ink: "#8b4c24" }, // Warm Sand
  { bg: "#eef1f4", ink: "#2b3a4a" }, // Cool Slate
  { bg: "#f7e8e8", ink: "#9e2a2b" }, // Soft Rose
  { bg: "#f8f1df", ink: "#8c6216" }, // Soft Amber
];

function hashPalette(seed: string): PastelCirclePalette {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PERSONAL_PASTELS[h % PERSONAL_PASTELS.length]!;
}

function detectCustomEmblem(
  kind: "bank" | "sayad_cheque" | "bnpl" | "loan" | "asset" | "receivable" | "other",
  combined: string,
): CustomEmblemKind {
  if (combined.includes("تارا") || combined.includes("tara")) return "tara";
  if (combined.includes("لندو") || combined.includes("lendo")) return "lendo";
  if (kind === "sayad_cheque" || combined.includes("صیاد") || combined.includes("چک")) {
    return "sayad_cheque";
  }
  if (
    /خودرو|ماشین|موتور|پژو|دنا|کوییک|سمند|پراید|سورن|رانا|تویوتا|هیوندای|کیا|بنز|بی ام و|لیفان|هایما|جک|ام وی ام|چری|فونیکس|تیگو|تعمیر خودرو/.test(
      combined,
    )
  ) {
    return "vehicle";
  }
  if (/مسکن|خانه|اجاره|رهن|آپارتمان|ملک|ساختمان|ودیعه|تعمیرات منزل/.test(combined)) {
    return "home";
  }
  if (/فرش|قالی|قالیچه|موکت|گلیم/.test(combined)) {
    return "carpet";
  }
  if (/مبل|یخچال|لباسشویی|ظرفشویی|تلویزیون|کولر|لوازم خانگی|جهیزیه|اجاق|جاروبرقی|لوستر|پرده|اتو|بخاری/.test(combined)) {
    return "appliance";
  }
  if (/موبایل|گوشی|آیفون|سامسونگ|شیائومی|لپتاپ|لپ تاپ|تبلت|کامپیوتر|کنسول|پلی استیشن|اپل|ساعت هوشمند/.test(combined)) {
    return "tech";
  }
  if (/طلا|سکه|جواهر|آبشده|ربع سکه|نیم سکه/.test(combined)) {
    return "gold";
  }
  if (/پزشک|دندان|درمان|بیمارستان|عمل|دارو|عینک|کلینیک/.test(combined)) {
    return "medical";
  }
  if (/شهریه|دانشگاه|مدرسه|دوره|آموزش|کلاس|کتاب/.test(combined)) {
    return "education";
  }
  if (/بیمه|ثالث|بدنه|ضمانت/.test(combined)) {
    return "insurance";
  }
  if (/سفر|مسافرت|بلیت|هتل|پرواز/.test(combined)) {
    return "travel";
  }
  if (/رویداد|عقد|عروسی|جشن|مراسم|تولد/.test(combined)) {
    return "event";
  }
  if (/خرید|فروشگاه|سفارش|کالا/.test(combined)) {
    return "shopping";
  }
  if (kind === "bnpl" || /اعتبار|اقساطی|کیپا|قسطا|بالون|مانیسا|ایزی پی/.test(combined)) {
    return "bnpl";
  }
  if (kind === "receivable") return "receivable";
  if (kind === "asset") return "asset";
  if (kind === "loan" || /وام|تسهیلات|قرض الحسنه|قرض|مرابحه|جعاله|بانک/.test(combined)) {
    return "loan";
  }
  return "personal";
}

function persianInitial(name?: string | null): string {
  const clean = (name ?? "")
    .replace(/^(آقای|خانم|فروشگاه|شرکت|آقا|وام|قسط|اقساط|بدهی|طلب|چک)\s+/g, "")
    .trim();
  if (!clean) return "ت";
  return clean.slice(0, 1);
}

/**
 * Tavazon Circular Pastel Minimal Vector Mark:
 * Soft pastel circle + crisp 1.75px single-color line icon (exact visual grammar as cheque/expense tiles).
 */
function BespokeVectorLogo({
  emblem,
  label,
  size,
}: {
  emblem: CustomEmblemKind;
  label: string;
  size: number;
}) {
  const paletteByKind: Record<CustomEmblemKind, PastelCirclePalette> = {
    tara: { bg: "#f5ebe4", ink: "#8b4c24" },
    lendo: { bg: "#e7f2ec", ink: "#2c6b4f" },
    sayad_cheque: { bg: "#eef1f4", ink: "#2b3a4a" },
    vehicle: { bg: "#eaf2fb", ink: "#26598f" },
    home: { bg: "#e0f4ff", ink: "#0e7490" },
    carpet: { bg: "#f7e8e8", ink: "#9e2a2b" },
    appliance: { bg: "#f5ebe4", ink: "#8b4c24" },
    tech: { bg: "#eaf2fb", ink: "#26598f" },
    gold: { bg: "#f8f1df", ink: "#8c6216" },
    medical: { bg: "#f7e8e8", ink: "#9e2a2b" },
    education: { bg: "#e7f2ec", ink: "#2c6b4f" },
    insurance: { bg: "#f7e8e8", ink: "#9e2a2b" },
    bnpl: { bg: "#eaf2fb", ink: "#26598f" },
    loan: { bg: "#e7f2ec", ink: "#2c6b4f" },
    asset: { bg: "#e7f2ec", ink: "#2c6b4f" },
    receivable: { bg: "#e7f2ec", ink: "#2c6b4f" },
    event: { bg: "#f5ebe4", ink: "#8b4c24" },
    shopping: { bg: "#f5ebe4", ink: "#8b4c24" },
    travel: { bg: "#eaf2fb", ink: "#26598f" },
    personal: hashPalette(label || "توازن"),
  };

  const p = paletteByKind[emblem];
  const initial = persianInitial(label);
  const iconPx = Math.round(size * 0.5);

  return (
    <span
      className="pf-custom-logo"
      style={{
        width: size,
        height: size,
        backgroundColor: p.bg,
        color: p.ink,
      }}
      title={label}
      aria-hidden="true"
    >
      {emblem === "personal" ? (
        <span
          style={{
            fontSize: Math.max(12, Math.round(size * 0.42)),
            fontWeight: 800,
            lineHeight: 1,
            fontFamily: "var(--font-sans), Vazirmatn, Tahoma, sans-serif",
          }}
        >
          {initial}
        </span>
      ) : (
        <svg
          width={iconPx}
          height={iconPx}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          xmlns="http://www.w3.org/2000/svg"
        >
          {emblem === "tara" && (
            <>
              <rect x="4" y="6" width="16" height="12" rx="2.5" />
              <path d="M4 10h16M8 14.5h4" />
            </>
          )}

          {emblem === "lendo" && (
            <>
              <path d="M7.5 5.5V16a2 2 0 0 0 2 2h7" />
              <circle cx="16.5" cy="7.5" r="2" />
            </>
          )}

          {emblem === "sayad_cheque" && (
            <>
              <rect x="3.5" y="6" width="17" height="12" rx="2.2" />
              <path d="M7 10h6M7 14h4M15.5 13.5h1.5" />
            </>
          )}

          {emblem === "loan" && (
            <>
              <ellipse cx="10.5" cy="9" rx="4.5" ry="2" />
              <path d="M6 9v6c0 1.1 2 2 4.5 2s4.5-.9 4.5-2V9" />
              <path d="M15 11.5c1.8.3 3 .9 3 1.8v2.7c0 .9-1.3 1.6-3 1.9" />
            </>
          )}

          {emblem === "bnpl" && (
            <>
              <rect x="3.5" y="6" width="17" height="12" rx="2.5" />
              <path d="M3.5 10.5h17M7.5 14.5h3M13 14.5h2" />
            </>
          )}

          {emblem === "vehicle" && (
            <>
              <path d="M4.5 14l1.6-4.5A2 2 0 0 1 8 8h8a2 2 0 0 1 1.9 1.5L19.5 14v3.5h-15V14Z" />
              <circle cx="7.8" cy="17.5" r="1.5" />
              <circle cx="16.2" cy="17.5" r="1.5" />
            </>
          )}

          {emblem === "home" && (
            <>
              <path d="M5 11.5h14v8H5z" fill="#0ea5e9" stroke="none" />
              <path d="M12 11.5h7v8h-7z" fill="#14b8a6" stroke="none" opacity="0.88" />
              <path d="M3.2 12 12 4.5 20.8 12H3.2Z" fill="#ea580c" stroke="none" />
              <path d="M10.2 19.5V14.5a1.8 1.8 0 0 1 3.6 0v5h-3.6Z" fill="#f59e0b" stroke="none" />
              <rect x="6.6" y="13.5" width="2.5" height="2.5" rx="0.6" fill="#fef08a" stroke="none" />
              <rect x="14.9" y="13.5" width="2.5" height="2.5" rx="0.6" fill="#fef08a" stroke="none" />
              <rect x="15.8" y="5.6" width="2.2" height="3.2" rx="0.5" fill="#0f766e" stroke="none" />
              <path d="M3.5 19.5h17" stroke="#0e7490" strokeWidth="1.6" />
            </>
          )}

          {emblem === "carpet" && (
            <>
              <path d="M7.5 3v2M10.5 3v2M13.5 3v2M16.5 3v2" />
              <path d="M7.5 19v2M10.5 19v2M13.5 19v2M16.5 19v2" />
              <rect x="6" y="5" width="12" height="14" rx="0.8" />
              <rect x="8.2" y="7.2" width="7.6" height="9.6" rx="0.4" strokeWidth="1.2" />
              <path d="M12 9.4 14.2 12 12 14.6 9.8 12 12 9.4Z" strokeWidth="1.35" />
            </>
          )}

          {emblem === "appliance" && (
            <>
              <rect x="5" y="4.5" width="14" height="15" rx="2.2" />
              <path d="M5 8.5h14" />
              <circle cx="12" cy="14" r="3" />
            </>
          )}

          {emblem === "tech" && (
            <>
              <rect x="7" y="3.5" width="10" height="17" rx="2.2" />
              <path d="M11 17.5h2" />
            </>
          )}

          {emblem === "gold" && (
            <>
              <path d="M6.5 10h11l2 7.5h-15l2-7.5Z" />
              <path d="M9 10 10.2 6.5h3.6L15 10" />
            </>
          )}

          {emblem === "medical" && (
            <>
              <path d="M12 4 19 7v5c0 4.2-2.9 7.5-7 8.8-4.1-1.3-7-4.6-7-8.8V7l7-3Z" />
              <path d="M12 9v6M9 12h6" />
            </>
          )}

          {emblem === "education" && (
            <>
              <path d="M3.5 10 12 6l8.5 4L12 14 3.5 10Z" />
              <path d="M7.5 12v4c0 1.2 2 2.2 4.5 2.2s4.5-1 4.5-2.2v-4" />
            </>
          )}

          {emblem === "insurance" && (
            <path d="M12 4 19 7v5c0 4.2-2.9 7.5-7 8.8-4.1-1.3-7-4.6-7-8.8V7l7-3Z" />
          )}

          {emblem === "asset" && (
            <>
              <path d="M6 9h12m0 0-3-3m3 3-3 3" />
              <path d="M18 15H6m0 0 3-3m-3 3 3 3" />
            </>
          )}

          {emblem === "receivable" && (
            <>
              <circle cx="12" cy="12" r="8" />
              <path d="M12 8.5v7m0 0-3-3m3 3 3-3" />
            </>
          )}

          {emblem === "event" && (
            <>
              <rect x="4" y="6" width="16" height="14" rx="2.5" />
              <path d="M4 10.5h16M8.5 4v3M15.5 4v3" />
            </>
          )}

          {emblem === "shopping" && (
            <>
              <path d="M6.5 9h11l-1 10.5h-9L6.5 9Z" />
              <path d="M9.5 9V7.5a2.5 2.5 0 0 1 5 0V9" />
            </>
          )}

          {emblem === "travel" && (
            <>
              <rect x="5" y="8" width="14" height="11" rx="2" />
              <path d="M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2" />
            </>
          )}
        </svg>
      )}
    </span>
  );
}

export function BnplLogo({ name, size = 28 }: { name?: string | null; size?: number }) {
  const brand = resolveBnplBrand(name);
  if (brand?.logoSrc) {
    const imgPx = Math.round(size * (brand.id === "azki" ? 0.54 : 0.74));
    return (
      <span
        className="pf-brand-badge pf-brand-plate"
        style={{ width: size, height: size, ["--brand-tone" as string]: brand.tone }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={brand.logoSrc}
          alt={brand.name}
          width={imgPx}
          height={imgPx}
          className="pf-brand-img"
        />
      </span>
    );
  }
  const emblem: CustomEmblemKind =
    brand?.id === "tara" ? "tara" : brand?.id === "lendo" ? "lendo" : "bnpl";
  return <BespokeVectorLogo emblem={emblem} label={brand?.name || name || "اعتبار"} size={size} />;
}

/**
 * Unified Obligation & Payment Brand Mark:
 * 1. Matches official local SVGs (Iranian banks, BNPL providers, automakers, brands, insurers)
 *    across `bankName`, `providerName`, AND `title`.
 * 2. When no official SVG file exists, renders a clean Tavazon circular pastel vector emblem
 *    tailored to the exact subject/obligation (car, home, appliance, tech, gold, medical,
 *    education, insurance, event, shopping, travel, cheque, loan, BNPL, or Persian monogram).
 */
export function PaymentBrandMark({
  kind,
  bankName,
  providerName,
  title,
  size = 28,
}: {
  kind: "bank" | "sayad_cheque" | "bnpl" | "loan" | "asset" | "receivable" | "other";
  bankName?: string | null;
  providerName?: string | null;
  title?: string | null;
  size?: number;
}) {
  const official = resolveExtendedOfficialLogo([bankName, providerName, title]);
  if (official) {
    const imgPx = Math.round(size * (official.src.includes("azki.svg") ? 0.54 : 0.74));
    return (
      <span
        className="pf-brand-badge pf-brand-plate"
        style={{ width: size, height: size, ["--brand-tone" as string]: official.tone }}
        title={official.label}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={official.src}
          alt={official.label}
          width={imgPx}
          height={imgPx}
          className="pf-brand-img"
        />
      </span>
    );
  }

  const combined = normText([bankName, providerName, title].filter(Boolean).join(" "));
  const emblem = detectCustomEmblem(kind, combined);
  const label = (providerName || bankName || title || "تعهد مالی").trim();

  return <BespokeVectorLogo emblem={emblem} label={label} size={size} />;
}
