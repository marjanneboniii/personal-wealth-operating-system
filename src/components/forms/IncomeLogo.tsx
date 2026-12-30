"use client";

import type { CSSProperties } from "react";

/**
 * Unique, non-repeating Kashi 2.0 SVG logos & green-family palette
 * (سبز سدری، سبز پسته‌ای، سبز زیتونی کم‌رنگ، سبز نعنایی، سبز زمردی، سبز مریم‌گلی)
 * for every income group and every income sub-category.
 */

export type IncomeVisualSpec = {
  key: string;
  color: string;
};

const INCOME_BY_CODE: Record<string, IncomeVisualSpec> = {
  // ── Groups ──
  "INC-SAL": { key: "grp_sal", color: "#2e7d5b" }, // سبز سدری
  "INC-BIZ": { key: "grp_biz", color: "#15803d" }, // سبز جنگلی
  "INC-INV": { key: "grp_inv", color: "#0f8a7c" }, // سبز توازن / یشمی
  "INC-PEN": { key: "grp_pen", color: "#6c8c4c" }, // سبز زیتونی
  "INC-SUP": { key: "grp_sup", color: "#26a67a" }, // سبز نعنایی
  "INC-OTH": { key: "grp_oth", color: "#739e46" }, // سبز پسته‌ای

  // ── INC-SAL: حقوق و دستمزد ──
  "INC-SAL-NET": { key: "sal_net", color: "#059669" }, // سبز زمردی
  "INC-SAL-BONUS": { key: "sal_bonus", color: "#65a30d" }, // سبز پسته‌ای پررنگ
  "INC-SAL-OVERTIME": { key: "sal_overtime", color: "#0d9488" }, // سبز یشمی
  "INC-SAL-ALLOW": { key: "sal_allow", color: "#7cb342" }, // سبز پسته‌ای
  "INC-SAL-ARREARS": { key: "sal_arrears", color: "#4b8b6b" }, // سبز سدری ملایم
  "INC-SAL-PARTTIME": { key: "sal_parttime", color: "#849b4a" }, // سبز زیتونی کم‌رنگ
  "INC-SAL-OTHER": { key: "sal_other", color: "#10b981" }, // سبز نعنایی

  // ── INC-BIZ: کسب‌وکار و کار آزاد ──
  "INC-BIZ-FREELANCE": { key: "biz_freelance", color: "#0f766e" }, // سبز کاج تیره
  "INC-BIZ-SALES": { key: "biz_sales", color: "#16a34a" }, // سبز چمنی
  "INC-BIZ-PROFIT": { key: "biz_profit", color: "#4d8b55" }, // سبز برگ‌بو
  "INC-BIZ-COMMISSION": { key: "biz_commission", color: "#689f38" }, // سبز پسته‌ای زیتونی
  "INC-BIZ-TEACH": { key: "biz_teach", color: "#2d6a4f" }, // سبز جنگلی
  "INC-BIZ-GIG": { key: "biz_gig", color: "#14b8a6" }, // سبز فیروزه‌ای-نعنایی (رانندگی و پیک)
  "INC-BIZ-OTHER": { key: "biz_other", color: "#789048" }, // سبز زیتونی ملایم

  // ── INC-INV: درآمد سرمایه‌گذاری ──
  "INC-INV-INTEREST": { key: "inv_interest", color: "#0f8a7c" }, // سبز سدری-فیروزه‌ای
  "INC-INV-DIVIDEND": { key: "inv_dividend", color: "#2e8b57" }, // سبز دریایی
  "INC-INV-FUND": { key: "inv_fund", color: "#558b2f" }, // سبز زیتونی شاداب
  "INC-INV-BOND": { key: "inv_bond", color: "#3d7a5a" }, // سبز سدری
  "INC-INV-RENT": { key: "inv_rent", color: "#6b8e23" }, // سبز زیتونی
  "INC-INV-CRYPTO": { key: "inv_crypto", color: "#0d9488" }, // سبز یشمی
  "INC-INV-LEASE": { key: "inv_lease", color: "#388e3c" }, // سبز برگ
  "INC-INV-OTHER": { key: "inv_other", color: "#43a047" }, // سبز زمردی روشن

  // ── INC-PEN: بازنشستگی و مستمری ──
  "INC-PEN-PENSION": { key: "pen_pension", color: "#52796f" }, // سبز سدری دودی
  "INC-PEN-SUPPLEMENT": { key: "pen_supplement", color: "#689f38" }, // سبز پسته‌ای
  "INC-PEN-OTHER": { key: "pen_other", color: "#8a9a5b" }, // سبز زیتونی کم‌رنگ

  // ── INC-SUP: یارانه، کمک و حمایت ──
  "INC-SUP-SUBSIDY": { key: "sup_subsidy", color: "#10b981" }, // سبز نعنایی
  "INC-SUP-FAMILY": { key: "sup_family", color: "#55a630" }, // سبز پسته‌ای تازه
  "INC-SUP-SCHOLAR": { key: "sup_scholar", color: "#2d6a4f" }, // سبز جنگلی
  "INC-SUP-INSURANCE": { key: "sup_insurance", color: "#3a8670" }, // سبز سدری
  "INC-SUP-UNEMPLOYMENT": { key: "sup_unemployment", color: "#74a57f" }, // سبز مریم‌گلی روشن
  "INC-SUP-OTHER": { key: "sup_other", color: "#80b918" }, // سبز پسته‌ای روشن

  // ── INC-OTH: سایر درآمدها ──
  "INC-OTH-GIFT": { key: "oth_gift", color: "#4caf50" }, // سبز بهاری
  "INC-OTH-PRIZE": { key: "oth_prize", color: "#8bc34a" }, // سبز پسته‌ای روشن
  "INC-OTH-PERSONAL-SALE": { key: "oth_personal_sale", color: "#6b9080" }, // سبز سدری کم‌رنگ
  "INC-OTH-INHERIT": { key: "oth_inherit", color: "#4a7c59" }, // سبز خزه‌ای
  "INC-OTH-MISC": { key: "oth_misc", color: "#7c9a6d" }, // سبز زیتونی کم‌رنگ
};

export function resolveIncomeVisual(
  categoryCode?: string | null,
  categoryName?: string | null,
  groupCode?: string | null,
): IncomeVisualSpec {
  const c = (categoryCode ?? "").trim().toUpperCase();
  if (c && INCOME_BY_CODE[c]) return INCOME_BY_CODE[c];

  const n = (categoryName ?? "").toLowerCase();
  if (/اسنپ|تپسی|پیک|رانند|موتور|تاکسی|حمل/.test(n)) return INCOME_BY_CODE["INC-BIZ-GIG"];
  if (/فریلنس|پروژه|طراحی|برنامه/.test(n)) return INCOME_BY_CODE["INC-BIZ-FREELANCE"];
  if (/فروش آنلاین|فروش کالا|مغازه|فروشگاه/.test(n)) return INCOME_BY_CODE["INC-BIZ-SALES"];
  if (/شراکت|سود کسب/.test(n)) return INCOME_BY_CODE["INC-BIZ-PROFIT"];
  if (/کمیسیون|پورسانت|حق‌الزحمه|حق الزحمه/.test(n)) return INCOME_BY_CODE["INC-BIZ-COMMISSION"];
  if (/تدریس|مشاوره|محتوا|آموزش|تبلیغات/.test(n)) return INCOME_BY_CODE["INC-BIZ-TEACH"];
  if (/پاداش|عیدی|سنوات/.test(n)) return INCOME_BY_CODE["INC-SAL-BONUS"];
  if (/اضافه‌کار|اضافه کار|کارانه|شیفت/.test(n)) return INCOME_BY_CODE["INC-SAL-OVERTIME"];
  if (/کمک‌هزینه|کمک هزینه|بن |مأموریت|ماموریت/.test(n)) return INCOME_BY_CODE["INC-SAL-ALLOW"];
  if (/معوقات|علی‌الحساب|علی الحساب/.test(n)) return INCOME_BY_CODE["INC-SAL-ARREARS"];
  if (/پاره‌وقت|پاره وقت|شغل دوم/.test(n)) return INCOME_BY_CODE["INC-SAL-PARTTIME"];
  if (/حقوق ماهانه|حقوق پایه|دستمزد/.test(n)) return INCOME_BY_CODE["INC-SAL-NET"];
  if (/سپرده|بانک/.test(n)) return INCOME_BY_CODE["INC-INV-INTEREST"];
  if (/سهام|بورس|نقدی/.test(n)) return INCOME_BY_CODE["INC-INV-DIVIDEND"];
  if (/صندوق/.test(n)) return INCOME_BY_CODE["INC-INV-FUND"];
  if (/اوراق/.test(n)) return INCOME_BY_CODE["INC-INV-BOND"];
  if (/اجاره.*خودرو|تجهیزات|ماشین/.test(n)) return INCOME_BY_CODE["INC-INV-LEASE"];
  if (/اجاره|رهن|ملک|خانه/.test(n)) return INCOME_BY_CODE["INC-INV-RENT"];
  if (/رمزارز|استیک|کریپتو|تتر/.test(n)) return INCOME_BY_CODE["INC-INV-CRYPTO"];
  if (/بازنشست/.test(n)) return INCOME_BY_CODE["INC-PEN-PENSION"];
  if (/مستمری/.test(n)) return INCOME_BY_CODE["INC-PEN-SUPPLEMENT"];
  if (/یارانه/.test(n)) return INCOME_BY_CODE["INC-SUP-SUBSIDY"];
  if (/خانواده|فامیلی/.test(n)) return INCOME_BY_CODE["INC-SUP-FAMILY"];
  if (/بورسیه|تحصیل/.test(n)) return INCOME_BY_CODE["INC-SUP-SCHOLAR"];
  if (/بیکاری/.test(n)) return INCOME_BY_CODE["INC-SUP-UNEMPLOYMENT"];
  if (/بیمه|خسارت/.test(n)) return INCOME_BY_CODE["INC-SUP-INSURANCE"];
  if (/هدیه|کادو|عیدی|تولد/.test(n)) return INCOME_BY_CODE["INC-OTH-GIFT"];
  if (/جایزه|قرعه‌کشی|قرعه کشی/.test(n)) return INCOME_BY_CODE["INC-OTH-PRIZE"];
  if (/وسایل شخصی/.test(n)) return INCOME_BY_CODE["INC-OTH-PERSONAL-SALE"];
  if (/ارث/.test(n)) return INCOME_BY_CODE["INC-OTH-INHERIT"];

  const g = (groupCode ?? "").trim().toUpperCase();
  if (g && INCOME_BY_CODE[g]) return INCOME_BY_CODE[g];
  return INCOME_BY_CODE["INC-OTH-MISC"];
}

function IncomeGlyph({ visualKey, size }: { visualKey: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {/* ── Groups ── */}
      {visualKey === "grp_sal" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="6.5" width="17" height="12" rx="2.6" fill="currentColor" fillOpacity="0.14" />
          <path d="M3.5 10.5h17" />
          <path d="M14.5 14h6" />
          <circle cx="8" cy="14.5" r="1.4" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "grp_biz" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.8 7.5V5.5A1.5 1.5 0 0 1 10.3 4h3.4a1.5 1.5 0 0 1 1.5 1.5v2" />
          <path d="M3.5 12.2h17" />
          <path d="M10.5 12.2v1.8h3v-1.8" />
        </g>
      )}
      {visualKey === "grp_inv" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.8" y="4.5" width="16.4" height="15" rx="3" fill="currentColor" fillOpacity="0.12" />
          <path d="m6.5 15 3.8-3.8 2.8 2.3 4.4-4.8" />
          <path d="M14.5 8.7h3v3" />
        </g>
      )}
      {visualKey === "grp_pen" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 4.5h10M7 19.5h10" />
          <path
            d="M8.2 4.5v3.4c0 1.9 3.8 4.1 3.8 4.1s3.8-2.2 3.8-4.1V4.5M8.2 19.5v-3.4c0-1.9 3.8-4.1 3.8-4.1s3.8 2.2 3.8 4.1v3.4"
            fill="currentColor"
            fillOpacity="0.14"
          />
        </g>
      )}
      {visualKey === "grp_sup" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M12 16.8s-6-3.7-6-8A3.4 3.4 0 0 1 12 6.6a3.4 3.4 0 0 1 6 2.2c0 4.3-6 8-6 8Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M4.5 19.5h15" />
        </g>
      )}
      {visualKey === "grp_oth" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="m12 4 2 4.6 4.8.7-3.5 3.4.8 4.8-4.1-2.2-4.1 2.2.8-4.8L5.2 9.3l4.8-.7L12 4Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
        </g>
      )}

      {/* ── INC-SAL Leaves ── */}
      {visualKey === "sal_net" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="6" width="17" height="12" rx="2.4" fill="currentColor" fillOpacity="0.14" />
          <circle cx="12" cy="12" r="2.6" fill="currentColor" fillOpacity="0.22" />
          <path d="M6.5 9.2v5.6M17.5 9.2v5.6" />
        </g>
      )}
      {visualKey === "sal_bonus" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 5h9v5.2a4.5 4.5 0 0 1-9 0V5Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M7.5 6.8H5.2a1.6 1.6 0 0 0 0 3.2h2.3M16.5 6.8h2.3a1.6 1.6 0 0 1 0 3.2h-2.3" />
          <path d="M12 14.7v4.3M8.5 19h7" />
        </g>
      )}
      {visualKey === "sal_overtime" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11.5" cy="12.5" r="7.2" fill="currentColor" fillOpacity="0.13" />
          <path d="M11.5 8.8v3.9l2.6 1.5" />
          <path d="m18.8 3.8-1.4 2.5h2l-1.4 2.5" />
        </g>
      )}
      {visualKey === "sal_allow" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M4 7.5h16v3a1.8 1.8 0 0 0 0 3.6v3H4v-3a1.8 1.8 0 0 0 0-3.6v-3Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M10 7.5v9.6M14 10.8h2.8M14 13.8h2.8" />
        </g>
      )}
      {visualKey === "sal_arrears" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.2" y="5.5" width="15.6" height="14" rx="2.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M4.2 9.5h15.6M8.5 3.8v2.8M15.5 3.8v2.8" />
          <path d="M12 12.2v4.6m0 0-2-2m2 2 2-2" />
        </g>
      )}
      {visualKey === "sal_parttime" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M12 4.5v15a7.5 7.5 0 0 0 0-15Z" fill="currentColor" fillOpacity="0.22" />
          <path d="M8.5 12h3.5" />
        </g>
      )}
      {visualKey === "sal_other" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="4.5" width="14" height="15" rx="2.6" fill="currentColor" fillOpacity="0.13" />
          <circle cx="12" cy="10" r="2.2" />
          <path d="M8.5 16a3.8 3.8 0 0 1 7 0" />
        </g>
      )}

      {/* ── INC-BIZ Leaves ── */}
      {visualKey === "biz_freelance" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="5.5" width="15" height="10.2" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M2.8 18.5h18.4" />
          <path d="m9.5 9.2-2 1.6 2 1.6M14.5 9.2l2 1.6-2 1.6" />
        </g>
      )}
      {visualKey === "biz_sales" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 9h13l-1.1 10.5H6.6L5.5 9Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 9V6.8a3 3 0 0 1 6 0V9" />
          <path d="m10 14.2 1.6 1.6 3-3" />
        </g>
      )}
      {visualKey === "biz_profit" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9.2" cy="12" r="4.6" fill="currentColor" fillOpacity="0.14" />
          <circle cx="14.8" cy="12" r="4.6" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 9.2v5.6" />
        </g>
      )}
      {visualKey === "biz_commission" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.14" />
          <path d="m9.2 14.8 5.6-5.6" />
          <circle cx="9.4" cy="9.4" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="14.6" cy="14.6" r="1.1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "biz_teach" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9.2" y="4.2" width="5.6" height="9" rx="2.8" fill="currentColor" fillOpacity="0.16" />
          <path d="M6.5 11.2a5.5 5.5 0 0 0 11 0M12 16.7v3.1M9 19.8h6" />
        </g>
      )}
      {visualKey === "biz_gig" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          {/* Car + GPS pin for ride-hailing (Snapp/Tapsi) & courier */}
          <path
            d="M4.2 13.2 6.2 8h11.6l2 5.2v4.6H4.2v-4.6Z"
            fill="currentColor"
            fillOpacity="0.15"
          />
          <path d="M5.6 13.2h12.8" />
          <circle cx="7.8" cy="17.8" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="16.2" cy="17.8" r="1.5" fill="currentColor" stroke="none" />
          <path
            d="M12 3.4a2.3 2.3 0 0 1 2.3 2.3c0 1.4-2.3 3.4-2.3 3.4S9.7 7.1 9.7 5.7A2.3 2.3 0 0 1 12 3.4Z"
            fill="currentColor"
            fillOpacity="0.25"
          />
        </g>
      )}
      {visualKey === "biz_other" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M6.5 4.2h11v15.6l-1.8-1-1.9 1-1.8-1-1.8 1-1.9-1-1.8 1V4.2Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M9.2 8.8h5.6M9.2 12h5.6M9.2 15.2h3.4" />
        </g>
      )}

      {/* ── INC-INV Leaves ── */}
      {visualKey === "inv_interest" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 9 12 4.8 19.5 9h-15Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M6.8 11.5v5.5M10.3 11.5v5.5M13.7 11.5v5.5M17.2 11.5v5.5M4.5 19.2h15" />
        </g>
      )}
      {visualKey === "inv_dividend" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 19.2h15" />
          <rect x="6.2" y="12.5" width="2.6" height="4.5" rx="0.8" fill="currentColor" fillOpacity="0.2" />
          <rect x="10.7" y="9.2" width="2.6" height="7.8" rx="0.8" fill="currentColor" fillOpacity="0.2" />
          <rect x="15.2" y="6.2" width="2.6" height="10.8" rx="0.8" fill="currentColor" fillOpacity="0.2" />
        </g>
      )}
      {visualKey === "inv_fund" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M12 4.5V12l5.3 5.3" />
          <path d="M12 12h7.5" />
        </g>
      )}
      {visualKey === "inv_bond" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="4.5" width="13" height="15" rx="2.2" fill="currentColor" fillOpacity="0.13" />
          <path d="M8.8 8.8h6.4M8.8 12h4.2" />
          <circle cx="14.5" cy="15.5" r="1.8" fill="currentColor" fillOpacity="0.25" />
        </g>
      )}
      {visualKey === "inv_rent" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m4.2 11 7.8-6.2 7.8 6.2" />
          <path d="M6.4 9.8v9.2h11.2V9.8" fill="currentColor" fillOpacity="0.14" />
          <circle cx="12" cy="14" r="1.6" />
          <path d="M12 15.6V18" />
        </g>
      )}
      {visualKey === "inv_crypto" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M12 4.2 18.8 8v8L12 19.8 5.2 16V8L12 4.2Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <circle cx="12" cy="12" r="2.6" />
          <path d="M12 4.2v5.2M12 14.6v5.2" />
        </g>
      )}
      {visualKey === "inv_lease" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="8" cy="12" r="3.4" fill="currentColor" fillOpacity="0.16" />
          <path d="M11.4 12h8.2M16 12v3M19 12v2.2" />
        </g>
      )}
      {visualKey === "inv_other" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m7.5 6 4.5-1.5L16.5 6l2.8 4.2L12 19.5 4.7 10.2 7.5 6Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M4.7 10.2h14.6" />
        </g>
      )}

      {/* ── INC-PEN Leaves ── */}
      {visualKey === "pen_pension" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M12 4.2 5.5 7v5c0 4 2.8 7 6.5 8 3.7-1 6.5-4 6.5-8V7L12 4.2Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="m9.4 12.2 1.8 1.8 3.6-3.6" />
        </g>
      )}
      {visualKey === "pen_supplement" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="4.5" width="15" height="15" rx="3.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 8.2v7.6M8.2 12h7.6" />
        </g>
      )}
      {visualKey === "pen_other" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.2" y="6.2" width="15.6" height="11.6" rx="2.4" fill="currentColor" fillOpacity="0.14" />
          <path d="m4.8 7 7.2 5.4L19.2 7" />
        </g>
      )}

      {/* ── INC-SUP Leaves ── */}
      {visualKey === "sup_subsidy" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="9.5" r="4.8" fill="currentColor" fillOpacity="0.15" />
          <path d="M12 7.4v4.2M9.9 9.5h4.2" />
          <path d="M5 18.2h14" />
        </g>
      )}
      {visualKey === "sup_family" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="8.5" r="2.3" fill="currentColor" fillOpacity="0.15" />
          <circle cx="15.6" cy="9.5" r="1.9" fill="currentColor" fillOpacity="0.15" />
          <path d="M4.5 18.5a4.5 4.5 0 0 1 9 0M14 18.5a3.6 3.6 0 0 1 5.8-2.4" />
        </g>
      )}
      {visualKey === "sup_scholar" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3.5 9.8 8.5-3.8 8.5 3.8-8.5 3.8-8.5-3.8Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M7 11.6v4c0 1.4 2.2 2.4 5 2.4s5-1 5-2.4v-4M19.5 10.5v4.5" />
        </g>
      )}
      {visualKey === "sup_insurance" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5a7.8 7.8 0 0 0-7.8 7.5h15.6A7.8 7.8 0 0 0 12 4.5Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M12 12v5.5a1.8 1.8 0 0 1-3.6 0" />
        </g>
      )}
      {visualKey === "sup_unemployment" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.4" fill="currentColor" fillOpacity="0.12" />
          <circle cx="12" cy="12" r="3" />
          <path d="m6.8 6.8 3 3M17.2 6.8l-3 3M6.8 17.2l3-3M17.2 17.2l-3-3" />
        </g>
      )}
      {visualKey === "sup_other" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 19.2V10" />
          <path d="M12 13.5c-3.5 0-5.5-2-5.5-5 3 0 5.5 2 5.5 5Z" fill="currentColor" fillOpacity="0.18" />
          <path d="M12 11.2c3.5 0 5.5-2 5.5-5-3 0-5.5 2-5.5 5Z" fill="currentColor" fillOpacity="0.18" />
        </g>
      )}

      {/* ── INC-OTH Leaves ── */}
      {visualKey === "oth_gift" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="10.2" width="14" height="9.2" rx="2" fill="currentColor" fillOpacity="0.15" />
          <path d="M4 10.2h16V7.4H4v2.8ZM12 7.4v12" />
          <path d="M12 7.4c-1.8 0-3-1-3-2.1a1.3 1.3 0 0 1 2.4-.6L12 7.4Zm0 0c1.8 0 3-1 3-2.1a1.3 1.3 0 0 0-2.4-.6L12 7.4Z" />
        </g>
      )}
      {visualKey === "oth_prize" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="9.5" r="5.2" fill="currentColor" fillOpacity="0.15" />
          <path d="m9.5 14-1.2 5.5 3.7-2 3.7 2-1.2-5.5" />
        </g>
      )}
      {visualKey === "oth_personal_sale" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M4.5 11.8V5.5h6.3l8.2 8.2-6.3 6.3-8.2-8.2Z"
            fill="currentColor"
            fillOpacity="0.15"
          />
          <circle cx="8.2" cy="9.2" r="1.1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "oth_inherit" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 18.5h13M7.5 18.5V9.8M12 18.5V9.8M16.5 18.5V9.8M5 9.8l7-4.8 7 4.8H5Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "oth_misc" && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.8" y="4.8" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.15" />
          <rect x="13.2" y="4.8" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.15" />
          <rect x="4.8" y="13.2" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.15" />
          <circle cx="16.2" cy="16.2" r="3" fill="currentColor" fillOpacity="0.2" />
        </g>
      )}
    </svg>
  );
}

export function IncomeLogo({
  categoryCode,
  categoryName,
  groupCode,
  size = 42,
  variant = "tile",
}: {
  categoryCode?: string | null;
  categoryName?: string | null;
  groupCode?: string | null;
  size?: number;
  variant?: "tile" | "review";
}) {
  const spec = resolveIncomeVisual(categoryCode, categoryName, groupCode);
  const iconSize = Math.round(size * (variant === "review" ? 0.58 : 0.56));

  if (variant === "review") {
    return (
      <span
        className="txr-rv-node-logo txr-rv-kashi txr-rv-income-logo"
        style={{ width: size, height: size, "--rv-c": spec.color } as CSSProperties}
        aria-hidden="true"
      >
        <IncomeGlyph visualKey={spec.key} size={iconSize} />
      </span>
    );
  }

  return (
    <span
      className="txr-tile-icon txr-inc-icon"
      style={{ width: size, height: size, "--tile": spec.color } as CSSProperties}
      aria-hidden="true"
    >
      <IncomeGlyph visualKey={spec.key} size={iconSize} />
    </span>
  );
}
