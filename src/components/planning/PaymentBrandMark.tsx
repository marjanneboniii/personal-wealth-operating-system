"use client";

import Icon from "@/components/ui/Icon";
import { BankLogo } from "@/components/ui/IranLogo";

export type BnplBrandMeta = {
  name: string;
  logoSrc: string | null;
  tone: string;
  hint: string;
};

export const BNPL_BRAND_CATALOG: BnplBrandMeta[] = [
  {
    name: "اسنپ‌پی",
    logoSrc: "/ir-icons/payment-gateways/snap-pay.svg",
    tone: "#0f8a7c",
    hint: "اعتبار اقساطی اسنپ",
  },
  {
    name: "دیجی‌پی",
    logoSrc: "/ir-icons/payment-gateways/digipay.svg",
    tone: "#2d64b3",
    hint: "اعتبار و وام دیجی‌کالا",
  },
  {
    name: "ترب‌پی",
    logoSrc: "/ir-icons/brands/torob.svg",
    tone: "#c94a59",
    hint: "خرید اقساطی ترب",
  },
  {
    name: "ازکی",
    logoSrc: "/ir-icons/brands/azki.svg",
    tone: "#0f889e",
    hint: "اعتبار ازکی‌وام",
  },
  {
    name: "تارا",
    logoSrc: null,
    tone: "#b87a1a",
    hint: "اعتبار خرید تارا",
  },
  {
    name: "لندو",
    logoSrc: null,
    tone: "#3b8f5c",
    hint: "وام خرید کالا لندو",
  },
];

export function resolveBnplBrand(name?: string | null): BnplBrandMeta | null {
  const clean = (name ?? "").trim();
  if (!clean) return null;
  for (const b of BNPL_BRAND_CATALOG) {
    if (clean === b.name || clean.includes(b.name) || b.name.includes(clean)) return b;
  }
  const lower = clean.toLowerCase();
  if (lower.includes("snapp")) return BNPL_BRAND_CATALOG[0]!;
  if (lower.includes("digi")) return BNPL_BRAND_CATALOG[1]!;
  if (lower.includes("torob")) return BNPL_BRAND_CATALOG[2]!;
  if (lower.includes("azki")) return BNPL_BRAND_CATALOG[3]!;
  if (lower.includes("tara")) return BNPL_BRAND_CATALOG[4]!;
  if (lower.includes("lendo")) return BNPL_BRAND_CATALOG[5]!;
  return null;
}

export function BnplLogo({ name, size = 28 }: { name?: string | null; size?: number }) {
  const brand = resolveBnplBrand(name);
  if (brand?.logoSrc) {
    return (
      <span
        className="pf-brand-badge"
        style={{ width: size, height: size, ["--brand-tone" as string]: brand.tone }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={brand.logoSrc}
          alt={brand.name}
          width={Math.round(size * 0.72)}
          height={Math.round(size * 0.72)}
          className="pf-brand-img"
        />
      </span>
    );
  }
  const tone = brand?.tone ?? "#2d64b3";
  const initial = (name ?? "ا").trim().slice(0, 1);
  return (
    <span
      className="pf-brand-badge pf-brand-mono"
      style={{ width: size, height: size, ["--brand-tone" as string]: tone }}
    >
      {initial}
    </span>
  );
}

/**
 * Renders the canonical brand mark for a funding source or calendar obligation:
 * - Sayad cheque / Bank cash → BankLogo (from public/ir-icons/banks)
 * - BNPL provider (SnappPay, DigiPay, TorobPay, Azki, Tara, Lendo) → BnplLogo
 * - Loan / Asset sale / Other → Kashi semantic icon badge
 */
export function PaymentBrandMark({
  kind,
  bankName,
  providerName,
  size = 28,
}: {
  kind: "bank" | "sayad_cheque" | "bnpl" | "loan" | "asset" | "other";
  bankName?: string | null;
  providerName?: string | null;
  size?: number;
}) {
  if (kind === "bank" || kind === "sayad_cheque") {
    return (
      <span className="pf-bank-wrap" style={{ width: size, height: size }}>
        <BankLogo name={bankName || providerName || "بانک"} size={size} />
      </span>
    );
  }
  if (kind === "bnpl") {
    return <BnplLogo name={providerName} size={size} />;
  }
  const tone = kind === "loan" ? "#0f889e" : kind === "asset" ? "#12a594" : "#5b6b82";
  const icon = kind === "loan" ? "landmark" : kind === "asset" ? "swap" : "layers";
  return (
    <span
      className="pf-brand-badge"
      style={{ width: size, height: size, ["--brand-tone" as string]: tone }}
    >
      <Icon name={icon} size={Math.round(size * 0.56)} />
    </span>
  );
}
