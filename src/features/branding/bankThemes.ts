/**
 * Central authentic brand theme palette for Iranian banks (Kashi 2.0).
 *
 * Presentation-only: maps bank names (via `getBankLogo` slug) to harmonious,
 * high-contrast brand colors (primary + deep gradient stop, zero purple) for
 * colorful bank tiles, Sayad cheque banners, and liquidity route visuals.
 */
import { getBankLogo, getIranianBrandLogo } from "@/features/branding/persianIcons";

export type BankTheme = {
  slug: string | null;
  logoPath: string | null;
  primary: string;
  deep: string;
};

const SLUG_COLORS: Record<string, { primary: string; deep: string }> = {
  shahr: { primary: "#c81e2b", deep: "#88131d" },
  saman: { primary: "#0066b3", deep: "#00447c" },
  mellat: { primary: "#be123c", deep: "#831833" },
  melli: { primary: "#0f766e", deep: "#0b4f4a" },
  pasargad: { primary: "#b45309", deep: "#78350f" },
  parsian: { primary: "#9a3412", deep: "#6c230c" },
  tejarat: { primary: "#1d4ed8", deep: "#1e3a8a" },
  saderat: { primary: "#0369a1", deep: "#0c4a6e" },
  sepah: { primary: "#b91c1c", deep: "#7f1d1d" },
  blubank: { primary: "#0284c7", deep: "#0369a1" },
  keshavarzi: { primary: "#15803d", deep: "#14532d" },
  "mehr-iran": { primary: "#047857", deep: "#064e3b" },
  resalat: { primary: "#0d9488", deep: "#115e59" },
  maskan: { primary: "#c2410c", deep: "#8a2c0a" },
  refah: { primary: "#0284c7", deep: "#075985" },
  ayandeh: { primary: "#92400e", deep: "#682c0a" },
  "eghtesad-novin": { primary: "#1e40af", deep: "#172554" },
  sina: { primary: "#0f766e", deep: "#134e4a" },
  gardeshgari: { primary: "#b91c1c", deep: "#88131d" },
  karafarin: { primary: "#166534", deep: "#14532d" },
  dey: { primary: "#0284c7", deep: "#075985" },
  postbank: { primary: "#047857", deep: "#064e3b" },
  "iran-zamin": { primary: "#1d4ed8", deep: "#1e3a8a" },
  "khavar-mianeh": { primary: "#0f766e", deep: "#115e59" },
  "tosee-taavon": { primary: "#15803d", deep: "#14532d" },
  "tosee-saderat": { primary: "#0369a1", deep: "#0c4a6e" },
  "sanat-madan": { primary: "#334155", deep: "#1e293b" },
  sarmayeh: { primary: "#0e7490", deep: "#164e63" },
  bankino: { primary: "#0284c7", deep: "#0369a1" },
};

const DEFAULT_THEME = { primary: "#0f766e", deep: "#115e59" };

export function getBankTheme(name: string | null | undefined): BankTheme {
  const logoPath = getBankLogo(name);
  if (!logoPath) {
    return { slug: null, logoPath: null, ...DEFAULT_THEME };
  }
  const match = logoPath.match(/\/banks\/([^/]+)\.svg$/i);
  const slug = match?.[1] ?? null;
  const colors = (slug && SLUG_COLORS[slug]) || DEFAULT_THEME;
  return {
    slug,
    logoPath,
    primary: colors.primary,
    deep: colors.deep,
  };
}

/**
 * Returns a verified local SVG logo path for a matched Iranian exchange/brand
 * (e.g. Nobitex -> /ir-icons/brands/nobitex.svg), or null if unmatched.
 */
export function getVerifiedExchangeLogo(name: string | null | undefined): string | null {
  return getIranianBrandLogo(name);
}
