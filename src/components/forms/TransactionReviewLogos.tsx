"use client";

import AssetLogo from "@/components/ui/AssetLogo";
import { AccountMark, type PickerAccount } from "@/components/ui/AccountPicker";
import Icon, { type IconName } from "@/components/ui/Icon";
import { getBankLogo } from "@/features/branding/persianIcons";
import { faCount } from "@/lib/format";

export type ReviewTxType = "expense" | "income" | "transfer" | "buy" | "sell" | "debt_repayment";

/**
 * Custom multi-layered gradient SVG logos for each of the 6 transaction types
 * in «بررسی قبل از ثبت».
 */
export function TxReviewTypeLogo({ type, size = 52 }: { type: ReviewTxType; size?: number }) {
  const id = `txrv-${type}`;
  return (
    <span className="txr-rv-logo-wrap" data-kind={type} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 56 56" fill="none">
        <defs>
          <linearGradient id={`${id}-bg`} x1="6" y1="4" x2="50" y2="52" gradientUnits="userSpaceOnUse">
            {type === "expense" && (
              <>
                <stop offset="0%" stopColor="#ff6b6b" />
                <stop offset="100%" stopColor="#c92a2a" />
              </>
            )}
            {type === "income" && (
              <>
                <stop offset="0%" stopColor="#20c997" />
                <stop offset="100%" stopColor="#099268" />
              </>
            )}
            {type === "transfer" && (
              <>
                <stop offset="0%" stopColor="#4c6ef5" />
                <stop offset="100%" stopColor="#364fc7" />
              </>
            )}
            {type === "buy" && (
              <>
                <stop offset="0%" stopColor="#9775fa" />
                <stop offset="100%" stopColor="#6741d9" />
              </>
            )}
            {type === "sell" && (
              <>
                <stop offset="0%" stopColor="#f59f00" />
                <stop offset="100%" stopColor="#d9480f" />
              </>
            )}
            {type === "debt_repayment" && (
              <>
                <stop offset="0%" stopColor="#f06595" />
                <stop offset="100%" stopColor="#a61e4d" />
              </>
            )}
          </linearGradient>
          <linearGradient id={`${id}-shine`} x1="10" y1="6" x2="46" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect x="3" y="3" width="50" height="50" rx="16" fill={`url(#${id}-bg)`} />
        <rect x="4" y="4" width="48" height="48" rx="15" stroke={`url(#${id}-shine)`} strokeWidth="1.5" />
        <circle cx="43" cy="13" r="8" fill="#ffffff" fillOpacity="0.12" />

        {type === "expense" && (
          <g stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 15h20a2 2 0 0 1 2 2v23l-3.5-2.4-3.5 2.4-3.5-2.4-3.5 2.4-3.5-2.4L16 40V17a2 2 0 0 1 2-2Z" fill="#ffffff" fillOpacity="0.14" />
            <path d="M22 23h12" />
            <path d="M22 29h7" />
            <path d="M35 28v7m0 0-3-3m3 3 3-3" />
          </g>
        )}

        {type === "income" && (
          <g stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <rect x="14" y="21" width="28" height="19" rx="4" fill="#ffffff" fillOpacity="0.14" />
            <path d="M14 27h28" />
            <path d="M28 14v12m0 0-4-4m4 4 4-4" />
            <circle cx="35" cy="33.5" r="2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {type === "transfer" && (
          <g stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <rect x="13" y="15" width="30" height="26" rx="7" fill="#ffffff" fillOpacity="0.14" stroke="none" />
            <path d="M18 23h18m0 0-4.5-4.5M36 23l-4.5 4.5" />
            <path d="M38 33H20m0 0 4.5-4.5M20 33l4.5 4.5" />
          </g>
        )}

        {type === "buy" && (
          <g stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <rect x="14" y="15" width="28" height="26" rx="6" fill="#ffffff" fillOpacity="0.14" stroke="none" />
            <path d="M17 34l7-7 5 4 9-10" />
            <path d="M31 21h7v7" />
            <circle cx="20" cy="21" r="2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {type === "sell" && (
          <g stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="24" cy="25" r="9" fill="#ffffff" fillOpacity="0.16" />
            <path d="M24 20.5v9m-3-6.5h4.5a2 2 0 0 1 0 4H22.5a2 2 0 0 0 0 4H27" />
            <path d="M32 34l8-8m0 0h-5m5 0v5" />
          </g>
        )}

        {type === "debt_repayment" && (
          <g stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M28 14l11 4.5v8.5c0 7.2-4.7 12.6-11 15-6.3-2.4-11-7.8-11-15v-8.5L28 14Z" fill="#ffffff" fillOpacity="0.15" />
            <path d="m23 28 3.4 3.4L33.5 24" />
          </g>
        )}
      </svg>
    </span>
  );
}

/**
 * Custom dedicated SVG logo for each income category group
 * (حقوق، کسب‌وکار، سرمایه‌گذاری/اجاره، مستمری، حمایت، سایر).
 */
export function TxReviewIncomeLogo({
  groupCode,
  size = 38,
}: {
  groupCode?: string | null;
  size?: number;
}) {
  const code = groupCode ?? "INC-OTH";
  const id = `txinc-${code}`;
  const palette: Record<string, [string, string]> = {
    "INC-SAL": ["#12b886", "#087f5b"],
    "INC-BIZ": ["#4c6ef5", "#364fc7"],
    "INC-INV": ["#9775fa", "#5f3dc4"],
    "INC-PEN": ["#f59f00", "#d9480f"],
    "INC-SUP": ["#f06595", "#c2255c"],
    "INC-OTH": ["#15aabf", "#0b7285"],
  };
  const [c1, c2] = palette[code] ?? palette["INC-OTH"];

  return (
    <span className="txr-rv-node-logo" aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <defs>
          <linearGradient id={id} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="12" fill={`url(#${id})`} />
        <circle cx="31" cy="9" r="5" fill="#ffffff" fillOpacity="0.14" />

        {code === "INC-SAL" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="10" y="14" width="20" height="15" rx="3" fill="#ffffff" fillOpacity="0.15" />
            <path d="M16 14v-2a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <path d="M10 20h20" />
            <circle cx="20" cy="20" r="2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {code === "INC-BIZ" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 16.5 13.5 11h13L29 16.5" fill="#ffffff" fillOpacity="0.15" />
            <path d="M11 16.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
            <path d="M13 20v9h14v-9" />
            <path d="M18 29v-5h4v5" />
          </g>
        )}

        {code === "INC-INV" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 26l6-6 4 3.5L29 14" />
            <path d="M23.5 14H29v5.5" />
            <path d="M11 29.5h18" />
          </g>
        )}

        {code === "INC-PEN" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="11" y="12" width="18" height="17" rx="3" fill="#ffffff" fillOpacity="0.14" />
            <path d="M11 17.5h18" />
            <path d="M16 10v4M24 10v4" />
            <path d="m17 23 2.2 2.2L23.5 21" />
          </g>
        )}

        {code === "INC-SUP" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M20 29s-8.5-5.2-8.5-11.2a4.8 4.8 0 0 1 8.5-3 4.8 4.8 0 0 1 8.5 3C28.5 23.8 20 29 20 29Z"
              fill="#ffffff"
              fillOpacity="0.18"
            />
          </g>
        )}

        {code !== "INC-SAL" && code !== "INC-BIZ" && code !== "INC-INV" && code !== "INC-PEN" && code !== "INC-SUP" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="11" y="17" width="18" height="12" rx="2.5" fill="#ffffff" fillOpacity="0.14" />
            <path d="M10 17h20v-3.5H10V17Z" />
            <path d="M20 13.5V29" />
            <path d="M20 13.5c-2.5 0-4-1.3-4-2.8a1.7 1.7 0 0 1 3.2-.8L20 13.5Zm0 0c2.5 0 4-1.3 4-2.8a1.7 1.7 0 0 0-3.2-.8L20 13.5Z" />
          </g>
        )}
      </svg>
    </span>
  );
}

type DebtLogoKind = "bnpl" | "cheque" | "loan" | "receivable" | "personal";

function detectDebtKind(title: string, creditor: string, direction?: string | null): DebtLogoKind {
  if (direction === "receivable") return "receivable";
  const text = `${title} ${creditor}`.toLowerCase();
  if (/اسنپ|دیجی|تارا|ازکی|لندو|ترب|اعتباری|bnpl|snapp|digipay|tara|lendo|azki/.test(text)) return "bnpl";
  if (/چک|صیاد|سفته/.test(text)) return "cheque";
  if (/وام|تسهیلات|بانک|مسکن|رسالت|مهر|ملی|ملت|سامان|صادرات|پاسارگاد|سپه|تجارت|کشاورزی/.test(text)) return "loan";
  return "personal";
}

/**
 * Custom dedicated logo for each debt repayment / receivable type:
 * - Real bank logo (if creditor/title matches an Iranian bank) with a tiny shield badge
 * - Otherwise bespoke gradient SVG emblem for BNPL, Cheque, Bank Loan, Receivable, or Personal Debt
 */
export function TxReviewDebtLogo({
  title,
  creditor,
  direction,
  instSeq,
  size = 38,
}: {
  title: string;
  creditor?: string | null;
  direction?: string | null;
  instSeq?: number | null;
  size?: number;
}) {
  const bankMatch = (creditor && getBankLogo(creditor)) || getBankLogo(title);
  if (bankMatch) {
    const bankName = creditor && getBankLogo(creditor) ? creditor : title;
    return (
      <span className="txr-rv-node-logo txr-rv-debt-composed" style={{ width: size, height: size }}>
        <AssetLogo assetType="bank" brandName={bankName} name={bankName} size={size} />
        {instSeq != null && (
          <span className="txr-rv-seq-pill num" title={`قسط ${faCount(instSeq)}`}>
            {faCount(instSeq)}
          </span>
        )}
      </span>
    );
  }

  const kind = detectDebtKind(title, creditor ?? "", direction);
  const id = `txdebt-${kind}`;
  const palette: Record<DebtLogoKind, [string, string]> = {
    bnpl: ["#7950f2", "#5f3dc4"],
    cheque: ["#f59f00", "#e67700"],
    loan: ["#e64980", "#a61e4d"],
    receivable: ["#12b886", "#087f5b"],
    personal: ["#f06595", "#c2255c"],
  };
  const [c1, c2] = palette[kind];

  return (
    <span className="txr-rv-node-logo txr-rv-debt-composed" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <defs>
          <linearGradient id={id} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="12" fill={`url(#${id})`} />
        <circle cx="31" cy="9" r="5" fill="#ffffff" fillOpacity="0.14" />

        {kind === "bnpl" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9.5" y="13" width="21" height="14" rx="3" fill="#ffffff" fillOpacity="0.15" />
            <path d="M9.5 18h21" />
            <path d="M14 23h5" />
            <circle cx="25.5" cy="23" r="1.5" fill="#ffffff" stroke="none" />
          </g>
        )}

        {kind === "cheque" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9.5" y="12.5" width="21" height="15" rx="2.5" fill="#ffffff" fillOpacity="0.15" />
            <path d="M13.5 17.5h13" />
            <path d="M13.5 22h7" />
            <circle cx="25.5" cy="22.5" r="2.2" fill="#ffffff" fillOpacity="0.3" />
          </g>
        )}

        {kind === "loan" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.5 16 20 10.5 29.5 16H10.5Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M13 19v7.5M17.5 19v7.5M22.5 19v7.5M27 19v7.5" />
            <path d="M10.5 29h19" />
          </g>
        )}

        {kind === "receivable" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="20" cy="20" r="9.5" fill="#ffffff" fillOpacity="0.14" />
            <path d="M20 15.5v9m0 0-3.5-3.5M20 24.5l3.5-3.5" />
          </g>
        )}

        {kind === "personal" && (
          <g stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 10.5 28 14v6c0 5.2-3.4 9.1-8 10.8-4.6-1.7-8-5.6-8-10.8v-6l8-3.5Z" fill="#ffffff" fillOpacity="0.16" />
            <path d="m16.5 20.5 2.4 2.4 4.8-4.8" />
          </g>
        )}
      </svg>
      {instSeq != null && (
        <span className="txr-rv-seq-pill num" title={`قسط ${faCount(instSeq)}`}>
          {faCount(instSeq)}
        </span>
      )}
    </span>
  );
}

/** Unified node emblem for the flow bridge inside «بررسی قبل از ثبت». */
export function TxReviewEntityLogo({
  kind,
  icon,
  color,
  account,
  assetSymbol,
  assetName,
  assetLogoUrl,
  assetCoingeckoId,
  assetClassName,
  incomeGroupCode,
  debtTitle,
  debtCreditor,
  debtDirection,
  debtInstSeq,
  size = 38,
}: {
  kind: "account" | "asset" | "category" | "income" | "property" | "vehicle" | "debt";
  icon?: IconName;
  color?: string;
  account?: PickerAccount | null;
  assetSymbol?: string | null;
  assetName?: string;
  assetLogoUrl?: string | null;
  assetCoingeckoId?: string | null;
  assetClassName?: string | null;
  incomeGroupCode?: string | null;
  debtTitle?: string;
  debtCreditor?: string | null;
  debtDirection?: string | null;
  debtInstSeq?: number | null;
  size?: number;
}) {
  if (kind === "account" && account) {
    return (
      <span className="txr-rv-node-logo">
        <AccountMark account={account} size={size} />
      </span>
    );
  }
  if (kind === "asset") {
    return (
      <span className="txr-rv-node-logo">
        <AssetLogo
          symbol={assetSymbol}
          name={assetName || "دارایی"}
          logoUrl={assetLogoUrl}
          coingeckoId={assetCoingeckoId}
          assetClassName={assetClassName}
          size={size}
        />
      </span>
    );
  }
  if (kind === "income") {
    return <TxReviewIncomeLogo groupCode={incomeGroupCode} size={size} />;
  }
  if (kind === "debt") {
    return (
      <TxReviewDebtLogo
        title={debtTitle || "بدهی"}
        creditor={debtCreditor}
        direction={debtDirection}
        instSeq={debtInstSeq}
        size={size}
      />
    );
  }
  const tone = color ?? (kind === "property" ? "#2563eb" : kind === "vehicle" ? "#0369a1" : "#0f8a7c");
  const resolvedIcon: IconName = icon ?? (kind === "property" ? "home" : kind === "vehicle" ? "car" : "layers");
  return (
    <span
      className="txr-rv-entity-badge"
      style={{ width: size, height: size, "--entity-tone": tone } as React.CSSProperties}
      aria-hidden="true"
    >
      <Icon name={resolvedIcon} size={Math.round(size * 0.5)} />
    </span>
  );
}
