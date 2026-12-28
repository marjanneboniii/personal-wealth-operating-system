"use client";

import {
  findPresetIntermediaryBySlug,
  findPresetServiceByName,
  findPresetServiceBySlug,
} from "@/features/subscriptions/catalog";

function safeCustomLogo(url: string | null | undefined): string | null {
  if (!url?.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("/") || trimmed.startsWith("https://") || trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  return null;
}

export function SubscriptionServiceLogo({
  slug,
  name,
  logoUrl,
  size = 28,
}: {
  slug?: string | null;
  name?: string | null;
  logoUrl?: string | null;
  size?: number;
}) {
  const custom = safeCustomLogo(logoUrl);
  if (custom) {
    return (
      <img
        src={custom}
        alt={name ?? ""}
        width={size}
        height={size}
        className="shrink-0 rounded-lg object-cover"
        style={{ width: size, height: size }}
      />
    );
  }

  const preset = findPresetServiceBySlug(slug) ?? findPresetServiceByName(name);
  const bg = preset?.bgColor ?? "#f1f5f9";
  const color = preset?.accentColor ?? "#334155";
  const label = (name?.trim() || preset?.nameFa || "ا").slice(0, 1);
  const iconSize = Math.round(size * 0.56);

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg font-bold"
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        color,
        fontSize: Math.max(10, Math.round(size * 0.4)),
        border: `1px solid ${color}22`,
      }}
      aria-hidden="true"
    >
      {preset?.slug === "chatgpt-plus" ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v5M12 16v5M4.2 7.5l4.3 2.5M15.5 14l4.3 2.5M19.8 7.5l-4.3 2.5M8.5 14l-4.3 2.5" />
        </svg>
      ) : preset?.slug.startsWith("claude-") ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round">
          <path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" />
        </svg>
      ) : preset?.slug.startsWith("google-ai-") ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill={color}>
          <path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10Z" />
        </svg>
      ) : preset?.slug === "grok" || preset?.slug === "x-premium" ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill={color}>
          <path d="M18.2 3h3.3l-7.2 8.2L22.8 21h-6.6l-5.2-6.8L5 21H1.7l7.7-8.8L1.2 3H8l4.7 6.2L18.2 3Z" />
        </svg>
      ) : preset?.slug === "netflix" ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 20V4l12 16V4" />
        </svg>
      ) : preset?.slug === "apple-music" ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18V6l11-2v12" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="17.5" cy="16" r="2.5" />
        </svg>
      ) : preset?.slug === "playstation" ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="8" width="18" height="9" rx="4.5" />
          <path d="M8 12.5h3M9.5 11v3M15.5 11.8h.01M17 13.3h.01" />
        </svg>
      ) : (
        <span>{preset?.monogram ?? label}</span>
      )}
    </span>
  );
}

export function IntermediaryLogo({
  slug,
  name,
  logoUrl,
  size = 24,
}: {
  slug?: string | null;
  name?: string | null;
  logoUrl?: string | null;
  size?: number;
}) {
  const custom = safeCustomLogo(logoUrl);
  if (custom) {
    return (
      <img
        src={custom}
        alt={name ?? ""}
        width={size}
        height={size}
        className="shrink-0 rounded-md object-cover"
        style={{ width: size, height: size }}
      />
    );
  }

  const preset = findPresetIntermediaryBySlug(slug);
  const bg = preset?.bgColor ?? "#eef2f6";
  const color = preset?.accentColor ?? "#334155";
  const iconSize = Math.round(size * 0.56);
  const monogram = preset?.monogram ?? (name?.trim().slice(0, 1) || "و");

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md font-bold"
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        color,
        fontSize: Math.max(10, Math.round(size * 0.44)),
        border: `1px solid ${color}24`,
      }}
      aria-hidden="true"
    >
      {preset?.slug === "gemino-shop" ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 3h12l4 6-10 12L2 9l4-6Z" />
          <path d="M2 9h20M12 21 8.5 9 10 3M12 21l3.5-12L14 3" />
        </svg>
      ) : preset?.slug === "iranicard" ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="5.5" width="19" height="13" rx="2.5" />
          <path d="M2.5 10h19M7 14.5h4" />
        </svg>
      ) : (
        <span>{monogram}</span>
      )}
    </span>
  );
}
