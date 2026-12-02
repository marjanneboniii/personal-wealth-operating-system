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
    tone: "#c98216",
    hint: "اعتبار خرید تارا",
  },
  {
    id: "lendo",
    name: "لندو",
    logoSrc: null,
    tone: "#1f8a5b",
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
  | "personal";

type CustomPalette = {
  bgFrom: string;
  bgTo: string;
  border: string;
  ink: string;
  soft: string;
};

/**
 * Light, vibrant Kashi 2.0 palettes matching Tavazon's official `--lc-*-soft` / `--lc-*-ink`
 * surface language — bright airy tinted plates with crisp borders and vivid duotone strokes.
 * Zero dark muddy gradients, zero purple; pairs seamlessly beside official white-plate SVGs.
 */
const CUSTOM_PALETTES: CustomPalette[] = [
  { bgFrom: "#f0fdfa", bgTo: "#ccfbf1", border: "#5eead4", ink: "#0f766e", soft: "#99f6e4" }, // Mint-Teal
  { bgFrom: "#eff6ff", bgTo: "#dbeafe", border: "#93c5fd", ink: "#1d4ed8", soft: "#bfdbfe" }, // Sky-Cobalt
  { bgFrom: "#fffbeb", bgTo: "#fef3c7", border: "#fcd34d", ink: "#b45309", soft: "#fde68a" }, // Saffron-Gold
  { bgFrom: "#fff1f2", bgTo: "#ffe4e6", border: "#fda4af", ink: "#be123c", soft: "#fecdd3" }, // Coral-Rose
  { bgFrom: "#ecfeff", bgTo: "#cffafe", border: "#67e8f9", ink: "#0e7490", soft: "#a5f3fc" }, // Cyan-Aqua
  { bgFrom: "#f0fdf4", bgTo: "#dcfce7", border: "#86efac", ink: "#15803d", soft: "#bbf7d0" }, // Emerald-Leaf
];

function hashPalette(seed: string): CustomPalette {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return CUSTOM_PALETTES[h % CUSTOM_PALETTES.length]!;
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
  if (/فرش|مبل|یخچال|لباسشویی|ظرفشویی|تلویزیون|کولر|لوازم خانگی|جهیزیه|اجاق|جاروبرقی/.test(combined)) {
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
  if (/بیمه|ثالث|بدنه/.test(combined)) {
    return "insurance";
  }
  if (kind === "bnpl" || /اعتبار|اقساطی|کیپا|قسطا|بالون|مانیسا|ایزی پی/.test(combined)) {
    return "bnpl";
  }
  if (kind === "receivable") return "receivable";
  if (kind === "asset") return "asset";
  if (kind === "loan" || /وام|تسهیلات|قرض الحسنه|مرابحه|جعاله|بانک/.test(combined)) {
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
 * Bespoke Kashi 2.0 Custom Vector Logo — bright, airy, light-plate 40×40 duotone SVG badge
 * harmonized with Tavazon's official `--lc-*` palette. Zero dark backgrounds, zero purple.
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
  const paletteByKind: Record<CustomEmblemKind, CustomPalette> = {
    tara: { bgFrom: "#fff7ed", bgTo: "#ffedd5", border: "#fdba74", ink: "#c2410c", soft: "#fed7aa" },
    lendo: { bgFrom: "#ecfdf5", bgTo: "#d1fae5", border: "#6ee7b7", ink: "#047857", soft: "#a7f3d0" },
    sayad_cheque: { bgFrom: "#e6fbf6", bgTo: "#ccfbf1", border: "#5eead4", ink: "#0f766e", soft: "#99f6e4" },
    vehicle: { bgFrom: "#eff6ff", bgTo: "#dbeafe", border: "#93c5fd", ink: "#1d4ed8", soft: "#bfdbfe" },
    home: { bgFrom: "#fff7ed", bgTo: "#ffedd5", border: "#fdba74", ink: "#c2410c", soft: "#fed7aa" },
    appliance: { bgFrom: "#fffbeb", bgTo: "#fef3c7", border: "#fcd34d", ink: "#b45309", soft: "#fde68a" },
    tech: { bgFrom: "#ecfeff", bgTo: "#cffafe", border: "#67e8f9", ink: "#0e7490", soft: "#a5f3fc" },
    gold: { bgFrom: "#fefce8", bgTo: "#fef08a", border: "#facc15", ink: "#a16207", soft: "#fde047" },
    medical: { bgFrom: "#fff1f2", bgTo: "#ffe4e6", border: "#fda4af", ink: "#be123c", soft: "#fecdd3" },
    education: { bgFrom: "#f0fdf4", bgTo: "#dcfce7", border: "#86efac", ink: "#15803d", soft: "#bbf7d0" },
    insurance: { bgFrom: "#f0fdfa", bgTo: "#ccfbf1", border: "#5eead4", ink: "#0f766e", soft: "#99f6e4" },
    bnpl: { bgFrom: "#eff6ff", bgTo: "#dbeafe", border: "#93c5fd", ink: "#1d4ed8", soft: "#bfdbfe" },
    loan: { bgFrom: "#ecfeff", bgTo: "#cffafe", border: "#67e8f9", ink: "#0f766e", soft: "#a5f3fc" },
    asset: { bgFrom: "#ecfdf5", bgTo: "#d1fae5", border: "#6ee7b7", ink: "#047857", soft: "#a7f3d0" },
    receivable: { bgFrom: "#f0fdf4", bgTo: "#dcfce7", border: "#86efac", ink: "#15803d", soft: "#bbf7d0" },
    personal: hashPalette(label || "توازن"),
  };

  const p = paletteByKind[emblem];
  const initial = persianInitial(label);

  return (
    <span
      className="pf-custom-logo"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(145deg, ${p.bgFrom}, ${p.bgTo})`,
        border: `1px solid ${p.border}`,
      }}
      title={label}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Subtle luminous highlight sheen */}
        <circle cx="32" cy="8" r="10" fill="#ffffff" fillOpacity="0.55" />

        {emblem === "tara" && (
          <>
            {/* Tara bespoke bright 4-point star */}
            <path
              d="M20 8.5L23.2 16.8L31.5 20L23.2 23.2L20 31.5L16.8 23.2L8.5 20L16.8 16.8L20 8.5Z"
              fill={p.soft}
              stroke={p.ink}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <circle cx="20" cy="20" r="2.8" fill={p.ink} />
          </>
        )}

        {emblem === "lendo" && (
          <>
            {/* Lendo bright ribbon-L + mint spark */}
            <path
              d="M14 11V25.5C14 27.2 15.3 28.5 17 28.5H27"
              stroke={p.ink}
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="26.5" cy="13.5" r="3.4" fill={p.soft} stroke={p.ink} strokeWidth="2" />
          </>
        )}

        {emblem === "sayad_cheque" && (
          <>
            {/* Sayad cheque slip — bright duotone mint-teal */}
            <rect
              x="8.5"
              y="12"
              width="23"
              height="16"
              rx="3"
              fill="#ffffff"
              fillOpacity="0.72"
              stroke={p.ink}
              strokeWidth="2.1"
            />
            <line x1="12.5" y1="16.8" x2="21.5" y2="16.8" stroke={p.ink} strokeWidth="2" strokeLinecap="round" />
            <path
              d="M12.5 22.8C14.2 21 15.8 24.4 17.6 22.6C19.2 21 20.5 23.2 22 22.4"
              stroke={p.ink}
              strokeOpacity="0.75"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <circle cx="26.5" cy="21.5" r="2.5" fill={p.soft} stroke={p.ink} strokeWidth="1.7" />
          </>
        )}

        {emblem === "loan" && (
          <>
            {/* Bank columns + roof — crisp duotone teal */}
            <path
              d="M9.5 15.5L20 9.5L30.5 15.5H9.5Z"
              fill={p.soft}
              stroke={p.ink}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M13 18.5V26.5M20 18.5V26.5M27 18.5V26.5"
              stroke={p.ink}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <line x1="9.5" y1="29.5" x2="30.5" y2="29.5" stroke={p.ink} strokeWidth="2.3" strokeLinecap="round" />
          </>
        )}

        {emblem === "bnpl" && (
          <>
            {/* Split-payment credit card — bright cobalt */}
            <rect
              x="8.5"
              y="11.5"
              width="23"
              height="17"
              rx="3.2"
              fill="#ffffff"
              fillOpacity="0.72"
              stroke={p.ink}
              strokeWidth="2.1"
            />
            <line x1="8.5" y1="16.5" x2="31.5" y2="16.5" stroke={p.ink} strokeWidth="2" />
            <rect x="12" y="20.8" width="3.6" height="3.4" rx="1" fill={p.ink} />
            <rect x="17" y="20.8" width="3.6" height="3.4" rx="1" fill={p.ink} fillOpacity="0.7" />
            <rect x="22" y="20.8" width="3.6" height="3.4" rx="1" fill={p.soft} stroke={p.ink} strokeWidth="1.2" />
          </>
        )}

        {emblem === "vehicle" && (
          <>
            {/* Crisp sky-blue car silhouette */}
            <path
              d="M10.5 22.2L12.6 15.6C13.1 14.2 14.3 13.3 15.8 13.3H24.2C25.7 13.3 26.9 14.2 27.4 15.6L29.5 22.2"
              fill={p.soft}
              stroke={p.ink}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect
              x="9"
              y="21.2"
              width="22"
              height="5.8"
              rx="2.4"
              fill="#ffffff"
              fillOpacity="0.82"
              stroke={p.ink}
              strokeWidth="2"
            />
            <circle cx="14" cy="27.2" r="2.2" fill={p.ink} />
            <circle cx="26" cy="27.2" r="2.2" fill={p.ink} />
          </>
        )}

        {emblem === "home" && (
          <>
            {/* Bright warm terracotta house */}
            <path
              d="M9.5 19.5L20 10.5L30.5 19.5"
              stroke={p.ink}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M13 18.5V28.5H27V18.5"
              fill="#ffffff"
              fillOpacity="0.75"
              stroke={p.ink}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M17.5 28.5V23.2C17.5 21.8 18.6 20.8 20 20.8C21.4 20.8 22.5 21.8 22.5 23.2V28.5"
              fill={p.soft}
              stroke={p.ink}
              strokeWidth="1.8"
            />
          </>
        )}

        {emblem === "appliance" && (
          <>
            {/* Bright saffron home-appliance / diamond rug motif */}
            <rect
              x="11"
              y="9.5"
              width="18"
              height="21"
              rx="3.2"
              fill="#ffffff"
              fillOpacity="0.72"
              stroke={p.ink}
              strokeWidth="2.1"
            />
            <path
              d="M20 14L25 20L20 26L15 20L20 14Z"
              fill={p.soft}
              stroke={p.ink}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="20" cy="20" r="1.9" fill={p.ink} />
          </>
        )}

        {emblem === "tech" && (
          <>
            {/* Fresh cyan smartphone emblem */}
            <rect
              x="13"
              y="9"
              width="14"
              height="22"
              rx="3"
              fill="#ffffff"
              fillOpacity="0.78"
              stroke={p.ink}
              strokeWidth="2.1"
            />
            <line x1="17.5" y1="12.6" x2="22.5" y2="12.6" stroke={p.ink} strokeWidth="1.9" strokeLinecap="round" />
            <circle cx="20" cy="27" r="1.5" fill={p.ink} />
          </>
        )}

        {emblem === "gold" && (
          <>
            {/* Sunlit gold bullion bar */}
            <path
              d="M12.5 16H27.5L30.5 26.5H9.5L12.5 16Z"
              fill={p.soft}
              stroke={p.ink}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M15.5 16L17.5 11.8H22.5L24.5 16"
              fill="#ffffff"
              fillOpacity="0.7"
              stroke={p.ink}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
          </>
        )}

        {emblem === "medical" && (
          <>
            {/* Fresh coral-rose medical shield + cross */}
            <path
              d="M20 9.5L29 13.2V20.4C29 25.4 25.2 29.2 20 30.8C14.8 29.2 11 25.4 11 20.4V13.2L20 9.5Z"
              fill="#ffffff"
              fillOpacity="0.78"
              stroke={p.ink}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M20 15.5V24.5M15.5 20H24.5" stroke={p.ink} strokeWidth="2.6" strokeLinecap="round" />
          </>
        )}

        {emblem === "education" && (
          <>
            {/* Bright emerald graduation cap */}
            <path
              d="M9 17.5L20 12L31 17.5L20 23L9 17.5Z"
              fill={p.soft}
              stroke={p.ink}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M14 20.5V25.5C14 26.8 16.7 28 20 28C23.3 28 26 26.8 26 25.5V20.5"
              stroke={p.ink}
              strokeWidth="2"
              strokeLinecap="round"
            />
          </>
        )}

        {emblem === "insurance" && (
          <>
            {/* Bright turquoise-teal protective shield */}
            <path
              d="M20 9.5L29 13V20.5C29 25.6 25.1 29.3 20 31C14.9 29.3 11 25.6 11 20.5V13L20 9.5Z"
              fill="#ffffff"
              fillOpacity="0.78"
              stroke={p.ink}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M15.8 20.2L18.8 23.2L24.6 17.2"
              stroke={p.ink}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {emblem === "asset" && (
          <>
            {/* Bright mint liquidity conversion arrows */}
            <path
              d="M13 16H26.5M26.5 16L22.5 12M27 24H13.5M13.5 24L17.5 28"
              stroke={p.ink}
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="20" cy="20" r="2.4" fill={p.soft} stroke={p.ink} strokeWidth="1.6" />
          </>
        )}

        {emblem === "receivable" && (
          <>
            {/* Fresh green inbound receivable crest */}
            <circle cx="20" cy="20" r="10.5" fill="#ffffff" fillOpacity="0.72" stroke={p.ink} strokeWidth="1.9" />
            <path
              d="M20 13.5V25.5M20 25.5L15.2 20.7M20 25.5L24.8 20.7"
              stroke={p.ink}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {emblem === "personal" && (
          <>
            {/* Bright airy Kashi monogram crest for personal debts & merchants */}
            <circle
              cx="20"
              cy="20"
              r="12.2"
              fill="#ffffff"
              fillOpacity="0.72"
              stroke={p.ink}
              strokeOpacity="0.32"
              strokeWidth="1.5"
            />
            <text
              x="20"
              y="25.5"
              textAnchor="middle"
              fill={p.ink}
              fontSize="16"
              fontWeight="800"
              fontFamily="var(--font-sans), Vazirmatn, Tahoma, sans-serif"
            >
              {initial}
            </text>
          </>
        )}
      </svg>
    </span>
  );
}

export function BnplLogo({ name, size = 28 }: { name?: string | null; size?: number }) {
  const brand = resolveBnplBrand(name);
  if (brand?.logoSrc) {
    return (
      <span
        className="pf-brand-badge pf-brand-plate"
        style={{ width: size, height: size, ["--brand-tone" as string]: brand.tone }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={brand.logoSrc}
          alt={brand.name}
          width={Math.round(size * 0.74)}
          height={Math.round(size * 0.74)}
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
 * 2. When no official SVG file exists, renders a bespoke custom Kashi 2.0 vector logo
 *    tailored to the exact brand (Tara, Lendo), instrument (Sayad cheque, bank loan, BNPL),
 *    purchase domain (vehicle, home, appliance, tech, gold, medical, education), or a
 *    personalized Persian monogram crest — so 100% of debts & installments have a crisp logo.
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
          width={Math.round(size * 0.74)}
          height={Math.round(size * 0.74)}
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
