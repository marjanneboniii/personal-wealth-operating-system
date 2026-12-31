import type { CSSProperties } from "react";
import BrandMark from "@/components/layout/BrandMark";
import AssetLogo from "@/components/ui/AssetLogo";
import Icon, { type IconName } from "@/components/ui/Icon";
import ReceiptAccountLogo from "@/components/transactions/ReceiptAccountLogo";
import { TxReviewExpenseLogo, TxReviewIncomeLogo } from "@/components/forms/TransactionReviewLogos";
import { resolveCreditLogo, type CategoryShare, type ReportRow } from "@/features/ledger/monthlyReport";
import type { PeriodFinancialReport } from "@/features/ledger/periodReport";
import { setupBankLogoFor } from "@/features/setup/bankCatalog";
import { D } from "@/domain/decimal";
import {
  faCount,
  formatJalaliIso,
  formatMoney,
  formatMoneyWithSign,
  formatNumber,
  formatPct,
  formatSignedMoney,
  formatSignedPct,
  JALALI_MONTHS,
  toFaDigits,
  toJalali,
} from "@/lib/format";
import { plainAccountName } from "@/lib/tx";

const EXPENSE_PALETTE = ["#e11d48", "#ea580c", "#d97706", "#0284c7", "#7c3aed", "#0d9488", "#475569"];
const INCOME_PALETTE = ["#0f8a7c", "#0284c7", "#059669", "#2563eb"];

function toman(v: string) {
  return formatMoney(v, "IRT");
}

function signedToman(v: string) {
  return formatSignedMoney(v, "IRT");
}

function signedTomanWithSign(sign: number, v: string, approx?: boolean) {
  const s = sign > 0 ? "+" : sign < 0 ? "−" : "";
  return formatMoneyWithSign(s, v, "IRT", approx ? "≈ " : "");
}

function SignedPct({ value, decimals = 0 }: { value: number; decimals?: number }) {
  return <span className="num">{formatSignedPct(value, decimals)}</span>;
}

function compactMonthLabel(monthLabel: string, sameYear: boolean) {
  return sameYear ? monthLabel.replace(/\s+[۰-۹\d]{4}$/, "") : monthLabel;
}

function compactToman(v: string) {
  const n = D(v);
  if (n.lte(0)) return "۰";
  if (n.gte(1_000_000_000)) {
    return `${toFaDigits(n.div(1_000_000_000).toFixed(1).replace(/\.0$/, ""))} م.ت`;
  }
  if (n.gte(1_000_000)) {
    return `${toFaDigits(n.div(1_000_000).toFixed(1).replace(/\.0$/, ""))} م`;
  }
  if (n.gte(1_000)) {
    return `${toFaDigits(n.div(1_000).toFixed(0))} ه`;
  }
  return toFaDigits(n.toFixed(0));
}

function rowTone(row: ReportRow): "income" | "expense" | "planned" | "debt" | "transfer" | "noncash" | "asset" | "opening" {
  if (row.nonCash) return "noncash";
  if (isOpeningRow(row)) return "opening";
  if (row.isPlannedPurchase) return "planned";
  if (row.type === "income") return "income";
  if (row.type === "expense") return "expense";
  if (row.type === "debt_repayment" || row.type === "installment") return "debt";
  if (row.type === "transfer" || row.type === "fx") return "transfer";
  return "asset";
}

function isOpeningRow(row: ReportRow): boolean {
  return row.type === "opening" || row.typeLabel.trim() === "افتتاحیه";
}

function formatReportTxDescription(desc: string): string {
  const clean = desc.trim();
  const acqMatch = /^تملک\s+تاریخی\s*[—–-]\s*([^—–|]+)/.exec(clean);
  if (acqMatch) {
    return `تملک ${acqMatch[1].trim()}`;
  }
  const openMatch = /^افتتاحیه\s*[—–-]\s*(.+)$/.exec(clean);
  if (openMatch) {
    return openMatch[1].trim();
  }
  return clean;
}

function extractAssetNameFromQtyLabel(qtyLabel?: string | null): string | null {
  if (!qtyLabel) return null;
  const rest = qtyLabel
    .trim()
    .replace(/^[+\-−]?\s*[0-9۰-۹٠-٩.,٫٬/]+\s*/, "")
    .trim();
  return rest || null;
}

function ReportTxLogo({
  row,
  bankName,
  size,
}: {
  row: ReportRow;
  bankName: string | null;
  size: number;
}) {
  const desc = row.description.trim();
  const svgSize = Math.round(size * 0.56);
  const cleanBank = bankName?.trim() ?? "";
  const isGenericOpening =
    !cleanBank || /^(موجودی\s*آغازین|افتتاحیه|سرمایه)/.test(cleanBank);

  const isPropertyAccount =
    /^(املاک|ملک)(\s|$|[۰-۹\d])/.test(cleanBank) ||
    ((isGenericOpening || isOpeningRow(row)) && /تملک.*ملک|(^|\s)ملک\s*[۰-۹\d]+/.test(desc));
  if (isPropertyAccount) {
    return (
      <AssetLogo
        userLogoUrl="/icons/property.svg"
        name="ملک"
        size={size}
        title="ملک"
        fill
      />
    );
  }
  const isVehicleAccount =
    /^(خودرو|وسایل\s*نقلیه)(\s|$|[۰-۹\d])/.test(cleanBank) ||
    ((isGenericOpening || isOpeningRow(row)) && /تملک.*خودرو|(^|\s)خودرو\s*[۰-۹\d]+/.test(desc));
  if (isVehicleAccount) {
    return (
      <span
        className="acct-special-mark"
        style={{ width: size, height: size, background: "#f5f3ff", color: "#6d28d9" }}
        role="img"
        aria-label="خودرو"
        title="خودرو"
      >
        <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 11l1.6-4.4A2 2 0 0 1 8.5 5.3h7a2 2 0 0 1 1.9 1.3L19 11" />
          <rect x="3" y="11" width="18" height="6" rx="2" />
          <circle cx="7.5" cy="17.5" r="1.5" />
          <circle cx="16.5" cy="17.5" r="1.5" />
        </svg>
      </span>
    );
  }
  if (isGenericOpening) {
    const descText = formatReportTxDescription(row.description);
    if (setupBankLogoFor(descText)) {
      return <ReceiptAccountLogo accountName={descText} size={size} />;
    }
    const qtyAsset = extractAssetNameFromQtyLabel(row.qtyLabel);
    if (qtyAsset) {
      return <ReceiptAccountLogo accountName={qtyAsset} size={size} />;
    }
  }
  if (!cleanBank) return null;
  return <ReceiptAccountLogo accountName={cleanBank} size={size} />;
}

function SectionTitle({
  icon,
  tone,
  title,
  countLabel,
}: {
  icon: IconName;
  tone: string;
  title: string;
  countLabel?: string;
}) {
  return (
    <h2 style={{ "--sec-tone": tone } as CSSProperties}>
      <span className="mrep-sec-icon" aria-hidden="true">
        <Icon name={icon} size={15} />
      </span>
      <span className="mrep-sec-text">{title}</span>
      {countLabel && <span className="mrep-sec-count num">{countLabel}</span>}
    </h2>
  );
}

function Shares({
  items,
  leaves,
  palette,
  kind = "expense",
}: {
  items: CategoryShare[];
  leaves: boolean;
  palette: string[];
  kind?: "expense" | "income";
}) {
  return (
    <ul className="mrep-shares">
      {items.map((g, idx) => {
        const color = palette[idx % palette.length];
        const pct = Math.round(g.share * 100);
        return (
          <li key={g.name} style={{ "--share-tone": color } as CSSProperties}>
            <div className="mrep-share">
              <span className="mrep-share-name">
                {kind === "expense" ? (
                  <TxReviewExpenseLogo groupCode={g.code} categoryName={g.name} size={24} />
                ) : (
                  <TxReviewIncomeLogo categoryCode={g.code} categoryName={g.name} size={24} />
                )}
                <b className="mrep-share-label">{g.name}</b>
              </span>
              <span className="mrep-share-pct num">{formatPct(pct, 0)}</span>
              <span className="mrep-share-amount money-nowrap">{toman(g.toman)}</span>
              <div className="mrep-bar" aria-hidden="true">
                <span style={{ width: `${Math.min(100, Math.max(2, g.share * 100))}%` }} />
              </div>
            </div>
            {leaves && g.leaves.length > 0 && (
              <div className="mrep-leaves">
                {g.leaves.slice(0, 4).map((l) => (
                  <span key={l.name} className="mrep-leaf-pill">
                    {kind === "expense" && (
                      <TxReviewExpenseLogo
                        categoryCode={g.code ? `${g.code}-SUB` : undefined}
                        groupCode={g.code}
                        categoryName={l.name}
                        size={16}
                      />
                    )}
                    <span>{l.name}</span>
                    <b className="money-nowrap">{toman(l.toman)}</b>
                  </span>
                ))}
                {g.leaves.length > 4 && (
                  <span className="mrep-leaf-more">+{faCount(g.leaves.length - 4)} مورد دیگر</span>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const ROLE_LABELS: Record<"accumulation" | "pass-through" | "spending", { text: string; tone: string }> = {
  accumulation: { text: "حساب پس‌انداز", tone: "pos" },
  "pass-through": { text: "حساب واسط", tone: "info" },
  spending: { text: "حساب هزینه‌کرد", tone: "neg" },
};

const TRAJECTORY_META = {
  decreasing: {
    label: "مسیر کاهشی هزینه‌ها",
    tone: "pos",
    icon: "trend-down" as IconName,
    desc: "روند مخارج جاری در نیمه دوم دوره نسبت به نیمه اول کاهش یافته است.",
  },
  increasing: {
    label: "مسیر افزایشی هزینه‌ها",
    tone: "neg",
    icon: "trend-up" as IconName,
    desc: "روند مخارج جاری در نیمه دوم دوره شتاب افزایشی داشته است.",
  },
  stable: {
    label: "مسیر پایدار هزینه‌ها",
    tone: "info",
    icon: "networth" as IconName,
    desc: "مخارج جاری در این بازه نوسان جهت‌دار محسوسی نداشته است.",
  },
  insufficient: {
    label: "داده تک‌دوره‌ای",
    tone: "info",
    icon: "calendar" as IconName,
    desc: "برای سنجش شیب روند، بازه‌های سه‌ماهه تا یک‌ساله را مقایسه کنید.",
  },
};

function trendBadgeText(dir: "increasing" | "decreasing" | "stable" | "insufficient", shiftPct: number | null) {
  if (dir === "increasing") {
    const pct = shiftPct !== null ? `\u2066+${formatPct(Math.abs(shiftPct), 1)}\u2069` : "";
    return `افزایشی${pct ? ` (${pct})` : ""}`;
  }
  if (dir === "decreasing") {
    const pct = shiftPct !== null ? `\u2066−${formatPct(Math.abs(shiftPct), 1)}\u2069` : "";
    return `کاهشی${pct ? ` (${pct})` : ""}`;
  }
  if (dir === "stable") {
    return "پایدار";
  }
  return "تک‌دوره‌ای";
}

function trendBadgeTone(dir: "increasing" | "decreasing" | "stable" | "insufficient", invertGood = false) {
  if (dir === "increasing") return invertGood ? "pos" : "neg";
  if (dir === "decreasing") return invertGood ? "neg" : "pos";
  return "info";
}

export default function FinancialReportSheet({
  report,
  issuedDateIso,
  sheetId = "monthly-report-sheet",
  allRows,
  viewMode = "full",
}: {
  report: PeriodFinancialReport;
  issuedDateIso: string;
  sheetId?: string;
  allRows?: ReportRow[];
  viewMode?: "summary" | "full";
}) {
  const r = report.aggregate;
  const isMultiMonth = report.periodMonths > 1;
  const sameYear = report.startMonth.y === report.endMonth.y;
  const isBalanced = D(r.net).gte(0);
  const totalInOut = D(r.income).add(r.expense);
  const incomePct = totalInOut.gt(0) ? Math.round(D(r.income).div(totalInOut).mul(100).toNumber()) : 0;
  const expensePct = totalInOut.gt(0) ? 100 - incomePct : 0;

  const titleLabel = isMultiMonth
    ? `${JALALI_MONTHS[report.startMonth.m - 1]} ${toFaDigits(String(report.startMonth.y))} تا ${JALALI_MONTHS[report.endMonth.m - 1]} ${toFaDigits(String(report.endMonth.y))}`
    : `${JALALI_MONTHS[report.endMonth.m - 1]} ${toFaDigits(String(report.endMonth.y))}`;

  const traj = report.expenseTrajectory;
  const trajMeta = TRAJECTORY_META[traj.direction];
  const monthlyMaxExpense = report.monthlySeries.reduce(
    (m, p) => (D(p.expense).gt(m) ? D(p.expense) : m),
    D("0"),
  );

  // Daily trend for 1m
  const peak = r.dailyExpense.reduce((m, v) => (D(v).gt(m) ? D(v) : m), D("0"));
  const peakDayIndex = peak.gt(0) ? r.dailyExpense.findIndex((v) => D(v).cmp(peak) === 0) : -1;
  const activeDays = r.dailyExpense.filter((v) => D(v).gt(0)).length;
  const avgDaily = D(r.dailyExpense.length).gt(0) ? D(r.expense).div(r.dailyExpense.length) : D("0");
  const avgRatio = peak.gt(0) ? Number(avgDaily.div(peak).toFixed(3)) : 0;

  const bankEng = report.bankEngineering;
  const stEng = report.stablecoinEngineering;
  const fxEng = report.fxMacroEngineering;

  const displayRows = allRows ?? r.rows;

  const creditCount =
    r.creditSummary.disbursedItems.length +
    r.creditSummary.bnplItems.length +
    r.creditSummary.repaymentItems.length;

  return (
    <article
      className="mrep"
      id={sheetId}
      aria-label={isMultiMonth ? `${report.periodLabel} ${titleLabel}` : report.periodLabel}
    >
      <header className="mrep-head">
        <div className="mrep-brand">
          <BrandMark size={38} framed />
          <div className="mrep-brand-copy">
            <span>توازن</span>
            <small>گزارش تحلیلی</small>
          </div>
        </div>
        <div className="mrep-heading" data-multi={isMultiMonth ? "true" : undefined}>
          <span className="mrep-kicker">{report.periodLabel}</span>
          {isMultiMonth && <h1>{titleLabel}</h1>}
          <p className="mrep-range">
            <Icon name="calendar" size={13} />
            <span>
              از <bdi className="num">{formatJalaliIso(report.from)}</bdi> تا <bdi className="num">{formatJalaliIso(report.to)}</bdi>
            </span>
          </p>
        </div>
        <div className="mrep-head-meta">
          <div className="mrep-printed">
            <small>تاریخ صدور</small>
            <span className="num">{formatJalaliIso(issuedDateIso)}</span>
          </div>
          <span className="mrep-status-pill" data-tone={isBalanced ? "pos" : "neg"}>
            <i aria-hidden="true" />
            {isBalanced ? "تراز مثبت" : "تراز منفی"}
          </span>
        </div>
      </header>

      {/* Executive Summary & Data Quality */}
      <section className="mrep-exec mrep-keep" data-status={report.executiveSummary.status} aria-label="خلاصه مدیریتی">
        <div className="mrep-exec-head">
          <div className="mrep-exec-title">
            <span className="mrep-exec-icon" aria-hidden="true">
              <Icon
                name={
                  report.executiveSummary.status === "negative"
                    ? "alert"
                    : report.executiveSummary.status === "warning"
                      ? "clock"
                      : "shield"
                }
                size={15}
              />
            </span>
            <div className="mrep-exec-title-copy">
              <b>خلاصه مدیریتی دوره</b>
              <span className="mrep-exec-meta-row">
                <span className="mrep-exec-status-chip" data-status={report.executiveSummary.status}>
                  {report.executiveSummary.status === "negative"
                    ? "نیازمند اقدام فوری"
                    : report.executiveSummary.status === "warning"
                      ? "نیازمند بازبینی"
                      : "پایدار و متوازن"}
                </span>
                <span
                  className="mrep-dq-badge"
                  data-warn={
                    report.dataQuality.mayBeTruncated ||
                    report.dataQuality.missingFxCount > 5 ||
                    report.dataQuality.uncategorizedExpenseCount > 5
                      ? "true"
                      : undefined
                  }
                >
                  {report.dataQuality.scoreLabel} · <span className="num">{faCount(report.dataQuality.inWindowCount)}</span> تراکنش
                  {report.dataQuality.uncategorizedExpenseCount > 0 && (
                    <> · <span className="num">{faCount(report.dataQuality.uncategorizedExpenseCount)}</span> بدون دسته</>
                  )}
                  {report.dataQuality.missingFxCount > 0 && (
                    <> · <span className="num">{faCount(report.dataQuality.missingFxCount)}</span> بدون نرخ ارز</>
                  )}
                </span>
              </span>
            </div>
          </div>
        </div>

        <p className="mrep-exec-headline">{report.executiveSummary.headline}</p>

        {(report.executiveSummary.highlights.length > 0 || report.executiveSummary.alerts.length > 0) && (
          <div className="mrep-exec-lists">
            {report.executiveSummary.highlights.length > 0 && (
              <div className="mrep-exec-panel" data-tone="pos">
                <div className="mrep-exec-panel-head">
                  <span className="mrep-exec-panel-label">
                    <Icon name="check" size={13} />
                    نقاط قوت
                  </span>
                  <span className="mrep-exec-panel-count num">{faCount(report.executiveSummary.highlights.length)}</span>
                </div>
                <ul className="mrep-exec-list" data-tone="pos">
                  {report.executiveSummary.highlights.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {report.executiveSummary.alerts.length > 0 && (
              <div className="mrep-exec-panel" data-tone="neg">
                <div className="mrep-exec-panel-head">
                  <span className="mrep-exec-panel-label">
                    <Icon name="alert" size={13} />
                    موارد نیازمند توجه
                  </span>
                  <span className="mrep-exec-panel-count num">{faCount(report.executiveSummary.alerts.length)}</span>
                </div>
                <ul className="mrep-exec-list" data-tone="neg">
                  {report.executiveSummary.alerts.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Primary KPIs */}
      <section className="mrep-kpis" aria-label="خلاصهٔ اعداد دوره">
        <div className="mrep-kpi" data-tone="pos">
          <div className="mrep-kpi-head">
            <span className="mrep-kpi-icon" aria-hidden="true">
              <Icon name="trend-up" size={14} />
            </span>
            <span>درآمد</span>
          </div>
          <b className="mrep-kpi-val num money-nowrap">{toman(r.income)}</b>
        </div>

        <div className="mrep-kpi" data-tone="neg">
          <div className="mrep-kpi-head">
            <span className="mrep-kpi-icon" aria-hidden="true">
              <Icon name="trend-down" size={14} />
            </span>
            <span>هزینه جاری</span>
          </div>
          <b className="mrep-kpi-val num money-nowrap">{toman(r.expense)}</b>
        </div>

        <div className="mrep-kpi" data-tone={isBalanced ? "pos" : "neg"}>
          <div className="mrep-kpi-head">
            <span className="mrep-kpi-icon" aria-hidden="true">
              <Icon name="scale" size={14} />
            </span>
            <span>مانده جاری</span>
          </div>
          <b className="mrep-kpi-val num money-nowrap">{signedToman(r.net)}</b>
        </div>

        <div className="mrep-kpi" data-tone="info">
          <div className="mrep-kpi-head">
            <span className="mrep-kpi-icon" aria-hidden="true">
              <Icon name="pie" size={14} />
            </span>
            <span>نرخ پس‌انداز</span>
          </div>
          <b className="mrep-kpi-val num">{r.savingsRate == null ? "—" : formatPct(r.savingsRate * 100, 0)}</b>
        </div>
      </section>

      {totalInOut.gt(0) && (
        <section className="mrep-ratio-card mrep-keep" aria-label="نسبت درآمد و هزینه">
          <div className="mrep-ratio-head">
            <b>تناسب جریان نقدی</b>
            <div className="mrep-ratio-legend">
              <span className="mrep-ratio-key" data-kind="save">
                <i aria-hidden="true" /> پوشش با درآمد ({formatPct(incomePct, 0)})
              </span>
              <span className="mrep-ratio-key" data-kind="deficit">
                <i aria-hidden="true" /> کسری دوره ({formatPct(expensePct, 0)})
              </span>
            </div>
          </div>
          <div className="mrep-ratio-bar" aria-hidden="true">
            <span className="mrep-ratio-seg" style={{ width: `${incomePct}%` }} data-kind="save" />
            <span className="mrep-ratio-seg" style={{ width: `${expensePct}%` }} data-kind="deficit" />
          </div>
        </section>
      )}

      {(D(r.plannedPurchase).gt(0) || D(r.debtPaid).gt(0) || D(r.nonCash).gt(0)) && (
        <div className="mrep-aside mrep-keep">
          {D(r.plannedPurchase).gt(0) && (
            <span className="mrep-aside-chip" data-kind="planned">
              <i className="mrep-aside-dot" aria-hidden="true" />
              خریدهای کلان و بودجه‌بندی‌شده:{" "}
              <strong className="money-nowrap">{toman(r.plannedPurchase)}</strong>{" "}
              <em>(جدا از هزینه جاری)</em>
            </span>
          )}
          {D(r.debtPaid).gt(0) && (
            <span className="mrep-aside-chip" data-kind="debt">
              <i className="mrep-aside-dot" aria-hidden="true" />
              بازپرداخت بدهی و اقساط:{" "}
              <strong className="money-nowrap">{toman(r.debtPaid)}</strong>{" "}
              <em>(خروج پول، جزو هزینه نیست)</em>
            </span>
          )}
          {D(r.nonCash).gt(0) && (
            <span className="mrep-aside-chip" data-kind="noncash">
              <i className="mrep-aside-dot" aria-hidden="true" />
              استهلاک و غیرنقدی:{" "}
              <strong className="money-nowrap">{toman(r.nonCash)}</strong>
            </span>
          )}
        </div>
      )}

      {/* ── Expense Trajectory & Decreasing/Increasing Path Analysis (Multi-Month) ── */}
      {isMultiMonth && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon={trajMeta.icon}
            tone={trajMeta.tone === "pos" ? "#0f8a7c" : trajMeta.tone === "neg" ? "#be123c" : "#2d64b3"}
            title="تحلیل مسیر کاهشی یا افزایشی هزینه‌ها"
            countLabel={`${faCount(report.periodMonths)} ماه`}
          />
          <div className="mrep-eng-card" data-tone={trajMeta.tone}>
            <div className="mrep-eng-head">
              <div>
                <span className="mrep-traj-badge" data-tone={trajMeta.tone}>
                  <Icon name={trajMeta.icon} size={13} />
                  {trajMeta.label}
                  {traj.halfShiftPct !== null && (
                    <b>
                      {" "}
                      (<SignedPct value={traj.halfShiftPct} decimals={1} />)
                    </b>
                  )}
                </span>
              </div>
              <div className="mrep-eng-metrics">
                <div>
                  <span>میانگین نیمه اول</span>
                  <b className="num money-nowrap">{toman(traj.firstHalfAvgExpense)}</b>
                </div>
                <div>
                  <span>میانگین نیمه دوم</span>
                  <b className="num money-nowrap">{toman(traj.secondHalfAvgExpense)}</b>
                </div>
                {traj.volatilityPct !== null && (
                  <div>
                    <span>نوسان ماهانه</span>
                    <b className="num">{formatPct(traj.volatilityPct, 1)}</b>
                  </div>
                )}
              </div>
            </div>

            {report.monthlySeries.length > 0 && (
              <div className="mrep-traj-bars" role="img" aria-label="روند ماهانه هزینه‌ها">
                {report.monthlySeries.map((pt) => {
                  const ratio = monthlyMaxExpense.gt(0)
                    ? Math.max(0.04, Number(D(pt.expense).div(monthlyMaxExpense).toFixed(3)))
                    : 0;
                  const deltaUp = pt.expenseDeltaPct !== null && pt.expenseDeltaPct > 0;
                  const deltaDown = pt.expenseDeltaPct !== null && pt.expenseDeltaPct < 0;
                  return (
                    <div key={pt.key} className="mrep-traj-col">
                      <span className="mrep-traj-amt num">{compactToman(pt.expense)}</span>
                      <div className="mrep-traj-track">
                        <i
                          style={{ height: `${Math.round(ratio * 100)}%` }}
                          data-tone={deltaUp ? "neg" : deltaDown ? "pos" : "info"}
                        />
                      </div>
                      <small className="mrep-traj-lbl">{pt.shortLabel}</small>
                      {pt.expenseDeltaPct !== null && (
                        <em className="mrep-traj-delta" data-tone={deltaUp ? "neg" : deltaDown ? "pos" : "flat"}>
                          <SignedPct value={pt.expenseDeltaPct} decimals={0} />
                        </em>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {(traj.peakMonth || traj.troughMonth || traj.increasingCategories.length > 0 || traj.decreasingCategories.length > 0) && (
              <div className="mrep-traj-drivers">
                {(traj.peakMonth || traj.troughMonth) && (
                  <div className="mrep-traj-extremes">
                    {traj.peakMonth && (
                      <span>
                        اوج هزینه: <b>{traj.peakMonth.label}</b> ({toman(traj.peakMonth.expense)})
                      </span>
                    )}
                    {traj.troughMonth && (
                      <span>
                        کم‌ترین هزینه: <b>{traj.troughMonth.label}</b> ({toman(traj.troughMonth.expense)})
                      </span>
                    )}
                  </div>
                )}
                <div className="mrep-driver-cols">
                  {traj.increasingCategories.length > 0 && (
                    <div className="mrep-driver-box" data-tone="neg">
                      <b>دسته‌های با مسیر افزایشی</b>
                      <ul>
                        {traj.increasingCategories.map((c) => (
                          <li key={c.name}>
                            <span>{c.name}</span>
                            <em><SignedPct value={Math.abs(c.deltaPct ?? 0)} decimals={0} /></em>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {traj.decreasingCategories.length > 0 && (
                    <div className="mrep-driver-box" data-tone="pos">
                      <b>دسته‌های با مسیر کاهشی</b>
                      <ul>
                        {traj.decreasingCategories.map((c) => (
                          <li key={c.name}>
                            <span>{c.name}</span>
                            <em><SignedPct value={c.deltaPct ?? 0} decimals={0} /></em>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Macro Tether/FX Impact on Expenses & Real Income Purchasing Power ── */}
      {(D(fxEng.totalExpenseUsd).gt(0) || D(fxEng.totalIncomeUsd).gt(0) || fxEng.endRate !== null || fxEng.runwayMonths !== null) && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon="networth"
            tone="#7c3aed"
            title={
              isMultiMonth
                ? "اثر رشد قیمت تتر بر هزینه‌ها، درآمد و دوام نقدینگی"
                : "وضعیت نرخ تتر، ارزش دلاری مخارج و دوام نقدینگی"
            }
            countLabel={isMultiMonth ? `${faCount(report.periodMonths)} ماه` : undefined}
          />
          <div className="mrep-eng-card">
            <div className="mrep-fx-grid">
              {(fxEng.currentRate || fxEng.endRate) && (() => {
                const toRate = fxEng.currentRate ?? fxEng.endRate!;
                const fromRate = fxEng.startRate;
                const hasRange = Boolean(fromRate && toRate && D(fromRate).cmp(D(toRate)) !== 0);
                const fxTone =
                  fxEng.tetherGrowthPct !== null && fxEng.tetherGrowthPct > 0
                    ? "neg"
                    : fxEng.tetherGrowthPct !== null && fxEng.tetherGrowthPct < 0
                      ? "pos"
                      : undefined;
                return (
                  <div className="mrep-fx-box" data-kind="fx" data-tone={fxTone}>
                    <div className="mrep-fx-head">
                      <span className="mrep-fx-id">
                        <span className="mrep-fx-icon" aria-hidden="true">
                          <Icon name="refresh" size={14} />
                        </span>
                        <span className="mrep-fx-title">{hasRange ? "تغییر نرخ تتر" : "نرخ تتر دوره"}</span>
                      </span>
                      {fxEng.tetherGrowthPct !== null && (
                        <span className="mrep-fx-pct" data-tone={fxTone}>
                          <SignedPct value={fxEng.tetherGrowthPct} decimals={1} />
                        </span>
                      )}
                    </div>
                    <b className="mrep-fx-val num money-nowrap">
                      {hasRange ? (
                        <span className="mrep-fx-range">
                          <span className="num">{formatNumber(fromRate!, { decimals: 0 })}</span>
                          <span className="mrep-fx-arrow" aria-hidden="true">←</span>
                          <span className="num money-nowrap">{toman(toRate)}</span>
                        </span>
                      ) : (
                        toman(toRate)
                      )}
                    </b>
                  </div>
                );
              })()}

              <div className="mrep-fx-box" data-kind="expense">
                <div className="mrep-fx-head">
                  <span className="mrep-fx-id">
                    <span className="mrep-fx-icon" aria-hidden="true">
                      <Icon name="trend-down" size={14} />
                    </span>
                    <span className="mrep-fx-title">جمع هزینه‌های جاری به دلار</span>
                  </span>
                </div>
                <b className="mrep-fx-val num money-nowrap">{formatMoney(fxEng.totalExpenseUsd, "USD")}</b>
              </div>

              {fxEng.hasActiveIncome ? (
                <div
                  className="mrep-fx-box"
                  data-kind="income"
                  data-tone={
                    fxEng.incomePurchasingPowerDeltaToman && D(fxEng.incomePurchasingPowerDeltaToman).lt(0)
                      ? "neg"
                      : "pos"
                  }
                >
                  <div className="mrep-fx-head">
                    <span className="mrep-fx-id">
                      <span className="mrep-fx-icon" aria-hidden="true">
                        <Icon name="trend-up" size={14} />
                      </span>
                      <span className="mrep-fx-title">ارزش دلاری درآمدها</span>
                    </span>
                  </div>
                  <b className="mrep-fx-val num money-nowrap">{formatMoney(fxEng.totalIncomeUsd, "USD")}</b>
                </div>
              ) : (
                <div className="mrep-fx-box" data-kind="income">
                  <div className="mrep-fx-head">
                    <span className="mrep-fx-id">
                      <span className="mrep-fx-icon" aria-hidden="true">
                        <Icon name="coins" size={14} />
                      </span>
                      <span className="mrep-fx-title">وضعیت درآمد دوره</span>
                    </span>
                  </div>
                  <b className="mrep-fx-val">بدون درآمد جدید</b>
                </div>
              )}

              {fxEng.runwayMonths !== null ? (
                <div
                  className="mrep-fx-box"
                  data-kind="runway"
                  data-tone={fxEng.runwayMonths >= 6 ? "pos" : fxEng.runwayMonths < 2 ? "neg" : undefined}
                >
                  <div className="mrep-fx-head">
                    <span className="mrep-fx-id">
                      <span className="mrep-fx-icon" aria-hidden="true">
                        <Icon name="scale" size={14} />
                      </span>
                      <span className="mrep-fx-title">دوام نقدینگی (بدون درآمد جدید)</span>
                    </span>
                  </div>
                  <b className="mrep-fx-val num">{toFaDigits(String(fxEng.runwayMonths))} ماه</b>
                </div>
              ) : (
                fxEng.expenseCoveragePct !== null && (
                  <div
                    className="mrep-fx-box"
                    data-kind="runway"
                    data-tone={fxEng.expenseCoveragePct >= 100 ? "pos" : "neg"}
                  >
                    <div className="mrep-fx-head">
                      <span className="mrep-fx-id">
                        <span className="mrep-fx-icon" aria-hidden="true">
                          <Icon name="pie" size={14} />
                        </span>
                        <span className="mrep-fx-title">پوشش مخارج با درآمد</span>
                      </span>
                    </div>
                    <b className="mrep-fx-val num">{formatPct(fxEng.expenseCoveragePct, 0)}</b>
                  </div>
                )
              )}
            </div>



            {((isMultiMonth && (fxEng.fxPriceEffectToman !== null || fxEng.realVolumeEffectToman !== null || fxEng.fxPassThroughElasticity !== null)) ||
              D(fxEng.avgMonthlyNeedToman).gt(0) ||
              (fxEng.hasActiveIncome && fxEng.incomeCoverageWithDebtPct !== null)) && (
              <div className="mrep-eng-summary">
                {D(fxEng.avgMonthlyNeedToman).gt(0) && (
                  <span>
                    نیاز نقدی ماهانه (هزینه + قسط):{" "}
                    <b className="num money-nowrap">{toman(fxEng.avgMonthlyNeedToman)}</b>
                    {D(fxEng.avgMonthlyBurnUsd).gt(0) && (
                      <> (<span className="num money-nowrap">{formatMoney(fxEng.avgMonthlyBurnUsd, "USD")}</span> هزینه جاری)</>
                    )}
                  </span>
                )}
                {fxEng.hasActiveIncome && fxEng.incomeCoverageWithDebtPct !== null && (
                  <span>
                    پوشش درآمد (هزینه + قسط):{" "}
                    <b className="num" data-tone={fxEng.incomeCoverageWithDebtPct >= 100 ? "pos" : "neg"}>
                      {formatPct(fxEng.incomeCoverageWithDebtPct, 1)}
                    </b>
                  </span>
                )}
                {isMultiMonth && fxEng.fxPriceEffectToman !== null && (
                  <span>
                    اثر گران‌شدن تتر روی هزینه ماهانه:{" "}
                    <b className="num" data-tone={D(fxEng.fxPriceEffectToman).gt(0) ? "neg" : "pos"}>
                      {signedToman(fxEng.fxPriceEffectToman)}
                    </b>
                  </span>
                )}
                {isMultiMonth && fxEng.realVolumeEffectToman !== null && (
                  <span>
                    اثر تغییر حجم واقعی خرید:{" "}
                    <b className="num" data-tone={D(fxEng.realVolumeEffectToman).gt(0) ? "neg" : "pos"}>
                      {signedToman(fxEng.realVolumeEffectToman)}
                    </b>
                  </span>
                )}
                {isMultiMonth && fxEng.fxPassThroughElasticity !== null && (
                  <span>
                    حساسیت هزینه جاری به تغییر نرخ تتر:{" "}
                    <b
                      className="num"
                      data-tone={
                        fxEng.fxPassThroughElasticity > 0
                          ? "neg"
                          : fxEng.fxPassThroughElasticity < 0
                            ? "pos"
                            : undefined
                      }
                    >
                      <bdi dir="ltr">
                        {fxEng.fxPassThroughElasticity < 0 ? "−" : fxEng.fxPassThroughElasticity > 0 ? "+" : ""}
                        {toFaDigits(Math.abs(fxEng.fxPassThroughElasticity).toFixed(2)).replace(".", "٫")}
                      </bdi>
                    </b>
                  </span>
                )}
                {fxEng.dsrPct !== null && (
                  <span>
                    سهم اقساط از درآمد: <b className="num">{formatPct(fxEng.dsrPct, 1)}</b>
                  </span>
                )}
              </div>
            )}

            {(fxEng.stress20ExtraMonthlyToman || fxEng.stress40ExtraMonthlyToman) && (
              <div className="mrep-stress-wrap">
                <b className="mrep-stress-title">پیش‌بینی فشار افزایش قیمت تتر بر مخارج ماهانه</b>
                <div className="mrep-stress-grid">
                  {fxEng.stress20ExtraMonthlyToman && (
                    <div className="mrep-stress-pill">
                      <span>اگر تتر ۲۰٪ گران‌تر شود</span>
                      <b className="num money-nowrap">
                        {formatMoneyWithSign("+", fxEng.stress20ExtraMonthlyToman, "IRT")} در ماه
                      </b>
                      {fxEng.stress20ExtraMonthlyUsd && (
                        <small className="num">معادل {formatMoney(fxEng.stress20ExtraMonthlyUsd, "USD")} فشار بیشتر</small>
                      )}
                    </div>
                  )}
                  {fxEng.stress40ExtraMonthlyToman && (
                    <div className="mrep-stress-pill" data-tone="high">
                      <span>اگر تتر ۴۰٪ گران‌تر شود</span>
                      <b className="num money-nowrap">
                        {formatMoneyWithSign("+", fxEng.stress40ExtraMonthlyToman, "IRT")} در ماه
                      </b>
                      {fxEng.stress40ExtraMonthlyUsd && (
                        <small className="num">معادل {formatMoney(fxEng.stress40ExtraMonthlyUsd, "USD")} فشار بیشتر</small>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {isMultiMonth && fxEng.byMonth.some((m) => D(m.expenseToman).gt(0) || D(m.incomeToman).gt(0)) && (
              <>
                <ul className="mrep-fx-mobile-list">
                  {fxEng.byMonth
                    .filter((m) => D(m.expenseToman).gt(0) || D(m.incomeToman).gt(0) || m.tetherRate !== null)
                    .map((m) => (
                      <li key={m.monthKey} className="mrep-fx-mcard">
                        <div className="mrep-fx-mhead">
                          <b>{compactMonthLabel(m.monthLabel, sameYear)}</b>
                          <span className="mrep-fx-mrate num">
                            {m.tetherRate ? toman(m.tetherRate) : "—"}
                            {m.tetherMoMPct !== null && (
                              <span
                                className="mrep-inline-delta"
                                data-tone={m.tetherMoMPct > 0 ? "neg" : "pos"}
                              >
                                <SignedPct value={m.tetherMoMPct} decimals={1} />
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="mrep-fx-mvals">
                          <span className="num money-nowrap">
                            هزینه: <b>{toman(m.expenseToman)}</b>
                          </span>
                          <small className="num money-nowrap">{formatMoney(m.expenseUsd, "USD")}</small>
                        </div>
                        {(D(m.incomeUsd).gt(0) || m.dsrPct !== null) && (
                          <div className="mrep-fx-mpills">
                            {D(m.incomeUsd).gt(0) && (
                              <span className="mrep-delta-pill" data-tone="pos">
                                درآمد: {formatMoney(m.incomeUsd, "USD")}
                              </span>
                            )}
                            {m.dsrPct !== null && (
                              <span className="mrep-delta-pill" data-tone="info">
                                سهم اقساط: {formatPct(m.dsrPct, 1)}
                              </span>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  <li className="mrep-fx-mcard" data-total="true">
                    <div className="mrep-fx-mhead">
                      <b>جمع دوره</b>
                      {fxEng.tetherGrowthPct !== null && (
                        <span
                          className="mrep-delta-pill"
                          data-tone={fxEng.tetherGrowthPct > 0 ? "neg" : "pos"}
                        >
                          رشد تتر: <SignedPct value={fxEng.tetherGrowthPct} decimals={1} />
                        </span>
                      )}
                    </div>
                    <div className="mrep-fx-mvals">
                      <span className="num money-nowrap">
                        کل هزینه: <b>{toman(r.expense)}</b>
                      </span>
                      <small className="num money-nowrap">{formatMoney(fxEng.totalExpenseUsd, "USD")}</small>
                    </div>
                    {(D(fxEng.totalIncomeUsd).gt(0) || fxEng.dsrPct !== null) && (
                      <div className="mrep-fx-mpills">
                        {D(fxEng.totalIncomeUsd).gt(0) && (
                          <span className="mrep-delta-pill" data-tone="pos">
                            کل درآمد: {formatMoney(fxEng.totalIncomeUsd, "USD")}
                          </span>
                        )}
                        {fxEng.dsrPct !== null && (
                          <span className="mrep-delta-pill" data-tone="info">
                            سهم اقساط: {formatPct(fxEng.dsrPct, 1)}
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                </ul>
                <div className="mrep-st-table-wrap mrep-fx-desktop-table">
                  <table className="mrep-st-table mrep-fx-table">
                    <thead>
                      <tr>
                        <th>ماه</th>
                        <th>نرخ تتر</th>
                        <th>درآمد به دلار</th>
                        <th>هزینه به تومان</th>
                        <th>هزینه به دلار</th>
                        <th>سهم اقساط از درآمد</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fxEng.byMonth
                        .filter((m) => D(m.expenseToman).gt(0) || D(m.incomeToman).gt(0) || m.tetherRate !== null)
                        .map((m) => (
                          <tr key={m.monthKey}>
                            <td className="mrep-col-month">{compactMonthLabel(m.monthLabel, sameYear)}</td>
                            <td className="num">
                              {m.tetherRate ? toman(m.tetherRate) : "—"}
                              {m.tetherMoMPct !== null && (
                                <small className="mrep-tbl-sub">
                                  <SignedPct value={m.tetherMoMPct} decimals={1} />
                                </small>
                              )}
                            </td>
                            <td className="num">{D(m.incomeUsd).gt(0) ? formatMoney(m.incomeUsd, "USD") : "—"}</td>
                            <td className="num money-nowrap">{toman(m.expenseToman)}</td>
                            <td className="num font-bold money-nowrap">{formatMoney(m.expenseUsd, "USD")}</td>
                            <td className="num">{m.dsrPct !== null ? formatPct(m.dsrPct, 1) : "—"}</td>
                          </tr>
                        ))}
                      <tr className="mrep-st-total">
                        <td className="mrep-col-month">جمع دوره</td>
                        <td>
                          {fxEng.tetherGrowthPct !== null ? (
                            <SignedPct value={fxEng.tetherGrowthPct} decimals={1} />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="num money-nowrap">{formatMoney(fxEng.totalIncomeUsd, "USD")}</td>
                        <td className="num money-nowrap">{toman(r.expense)}</td>
                        <td className="num money-nowrap">{formatMoney(fxEng.totalExpenseUsd, "USD")}</td>
                        <td className="num">{fxEng.dsrPct !== null ? formatPct(fxEng.dsrPct, 1) : "—"}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* ── Deep Financial Engineering of Bank Accounts ── */}
      {bankEng.accounts.length > 0 && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon="accounts"
            tone="#0f889e"
            title="گردش و نقش حساب‌های بانکی"
            countLabel={`${faCount(bankEng.accounts.length)} حساب`}
          />
          <div className="mrep-eng-summary">
            <span>
              کل ورودی: <b className="num" data-tone="pos">{toman(bankEng.totalInflow)}</b>
            </span>
            <span>
              کل خروجی: <b className="num" data-tone="neg">{toman(bankEng.totalOutflow)}</b>
            </span>
            <span>
              تمرکز خرج روی یک حساب: <b className="num">{formatPct(bankEng.concentrationPct, 0)}</b>
              {bankEng.topOutflowBank ? ` (${bankEng.topOutflowBank})` : ""}
            </span>
          </div>

          <ul className="mrep-acct-grid">
            {bankEng.accounts.map((acct) => {
              const name = plainAccountName(acct.name);
              const roleMeta = ROLE_LABELS[acct.role];
              const netPos = D(acct.net).gte(0);
              return (
                <li key={acct.name} className="mrep-acct-card">
                  <div className="mrep-acct-head">
                    <ReceiptAccountLogo accountName={name} size={32} />
                    <div className="mrep-acct-title">
                      <b>{name}</b>
                      <small>
                        {faCount(acct.count)} تراکنش · سهم خروجی {formatPct(acct.outflowShare, 0)}
                      </small>
                    </div>
                    <span className="mrep-role-pill" data-tone={roleMeta.tone}>
                      {roleMeta.text}
                    </span>
                  </div>
                  <div className="mrep-acct-flows">
                    {D(acct.inflow).gt(0) && (
                      <span className="mrep-acct-in">
                        <small>ورودی</small>
                        <b className="num money-nowrap">{toman(acct.inflow)}</b>
                      </span>
                    )}
                    {D(acct.outflow).gt(0) && (
                      <span className="mrep-acct-out">
                        <small>خروجی</small>
                        <b className="num money-nowrap">{toman(acct.outflow)}</b>
                      </span>
                    )}
                    <span className="mrep-acct-net" data-tone={netPos ? "pos" : "neg"}>
                      <small>خالص</small>
                      <b className="num money-nowrap">{signedToman(acct.net)}</b>
                    </span>
                  </div>
                  {isMultiMonth && acct.monthly.some((m) => D(m.inflow).gt(0) || D(m.outflow).gt(0)) && (
                    <div className="mrep-acct-monthly">
                      {acct.monthly
                        .filter((m) => D(m.inflow).gt(0) || D(m.outflow).gt(0))
                        .slice(-4)
                        .map((m) => (
                          <span key={m.monthKey} className="mrep-acct-mchip" data-tone={D(m.net).gte(0) ? "pos" : "neg"}>
                            <small>{m.monthLabel}</small>
                            <b className="num">{signedToman(m.net)}</b>
                          </span>
                        ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ── Deep Financial Engineering of Stablecoins (Monthly + Cumulative) ── */}
      {(stEng.items.length > 0 || stEng.paths.length > 0 || D(stEng.totalBoughtCoins).gt(0)) && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon="coins"
            tone="#0f889e"
            title={
              isMultiMonth
                ? "فروش استیبل‌کوین‌ها و محل مصرف پول آن‌ها (ماهانه و تجمیعی)"
                : "تبدیل استیبل‌کوین و محل مصرف نقدینگی"
            }
            countLabel={`${faCount(stEng.items.length || stEng.paths.length)} مورد`}
          />
          <div className="mrep-stable-card">
            <div className="mrep-stable-head">
              <div className="mrep-stable-title-wrap">
                <b>خلاصه تبدیل استیبل‌کوین و دارایی‌های ارزی</b>
                {isMultiMonth && stEng.liquidationTrend !== "insufficient" && (
                  <span className="mrep-traj-badge" data-tone={trendBadgeTone(stEng.liquidationTrend)}>
                    روند فروش: {trendBadgeText(stEng.liquidationTrend, stEng.liquidationHalfShiftPct)}
                  </span>
                )}
              </div>
              <span className="mrep-stable-total">
                خالص واریز به بانک: <b className="money-nowrap">{toman(stEng.totalBankNetToman)}</b>
              </span>
            </div>

            <div className="mrep-eng-summary">
              <span>
                حجم فروش: <b className="num">{toFaDigits(stEng.totalSoldCoins)} واحد</b>
              </span>
              {D(stEng.totalBoughtCoins).gt(0) && (
                <span>
                  خرید مجدد: <b className="num" data-tone="pos">{toFaDigits(stEng.totalBoughtCoins)} واحد</b>
                  {stEng.replacementRatioPct !== null && (
                    <> (جبران با خرید جدید: <b className="num">{formatPct(stEng.replacementRatioPct, 0)}</b>)</>
                  )}
                </span>
              )}
              {stEng.weightedAvgUsdRate && (
                <span>
                  میانگین نرخ فروش: <b className="num">{toman(stEng.weightedAvgUsdRate)}</b>
                </span>
              )}
              {stEng.fundingDependencyPct !== null && (
                <span>
                  سهم استیبل‌کوین از کل مخارج و اقساط: <b className="num">{formatPct(stEng.fundingDependencyPct, 1)}</b>
                </span>
              )}
              {stEng.realizedPnlToman !== null && D(stEng.realizedPnlToman).abs().gt(0) && (
                <span>
                  سود و زیان واقعی فروش استیبل‌کوین:{" "}
                  <b className="num" data-tone={D(stEng.realizedPnlToman).lt(0) ? "neg" : "pos"}>
                    {signedToman(stEng.realizedPnlToman)}
                  </b>
                </span>
              )}
              {stEng.fxOpportunityDeltaToman !== null && D(stEng.fxOpportunityDeltaToman).abs().gt(0) && (
                <span>
                  اختلاف با نرخ روز:{" "}
                  <b className="num" data-tone={D(stEng.fxOpportunityDeltaToman).lt(0) ? "neg" : "pos"}>
                    {signedToman(stEng.fxOpportunityDeltaToman)}
                  </b>
                </span>
              )}
              {D(stEng.totalTransferFeeToman).gt(0) && (
                <span>
                  کارمزد تبدیل و انتقال:{" "}
                  <b className="num money-nowrap" data-tone="neg">{toman(stEng.totalTransferFeeToman)}</b>
                  {stEng.feeRatioPct !== null && stEng.feeRatioPct > 0 && (
                    <> (<span className="num">{formatPct(stEng.feeRatioPct, 2)}</span>)</>
                  )}
                </span>
              )}
            </div>

            {D(stEng.totalBankNetToman).gt(0) && (
              <div className="mrep-purpose-box">
                <div className="mrep-purpose-head">
                  <b>پول فروش استیبل‌کوین صرف چه مواردی شده است؟</b>
                </div>
                <div className="mrep-purpose-grid">
                  <div className="mrep-purpose-pill" data-kind="operating">
                    <span>هزینه‌های جاری</span>
                    <b className="num money-nowrap">{toman(stEng.purposeTotals.operatingToman)}</b>
                    <small className="num">
                      {formatPct(stEng.purposeTotals.operatingPct, 1)}
                      {isMultiMonth && stEng.purposeTrend.operatingDirection !== "insufficient" && (
                        <> · {trendBadgeText(stEng.purposeTrend.operatingDirection, stEng.purposeTrend.operatingHalfShiftPct)}</>
                      )}
                    </small>
                  </div>
                  <div className="mrep-purpose-pill" data-kind="debt">
                    <span>اقساط و بدهی</span>
                    <b className="num money-nowrap">{toman(stEng.purposeTotals.debtToman)}</b>
                    <small className="num">
                      {formatPct(stEng.purposeTotals.debtPct, 1)}
                      {isMultiMonth && stEng.purposeTrend.debtDirection !== "insufficient" && (
                        <> · {trendBadgeText(stEng.purposeTrend.debtDirection, stEng.purposeTrend.debtHalfShiftPct)}</>
                      )}
                    </small>
                  </div>
                  <div className="mrep-purpose-pill" data-kind="budget">
                    <span>خریدهای بودجه‌بندی‌شده</span>
                    <b className="num money-nowrap">{toman(stEng.purposeTotals.budgetToman)}</b>
                    <small className="num">
                      {formatPct(stEng.purposeTotals.budgetPct, 1)}
                      {isMultiMonth && stEng.purposeTrend.budgetDirection !== "insufficient" && (
                        <> · {trendBadgeText(stEng.purposeTrend.budgetDirection, stEng.purposeTrend.budgetHalfShiftPct)}</>
                      )}
                    </small>
                  </div>
                  {D(stEng.purposeTotals.reserveToman).gt(0) && (
                    <div className="mrep-purpose-pill" data-kind="reserve">
                      <span>باقی‌مانده در حساب بانکی</span>
                      <b className="num money-nowrap">{toman(stEng.purposeTotals.reserveToman)}</b>
                      <small className="num">{formatPct(stEng.purposeTotals.reservePct, 1)}</small>
                    </div>
                  )}
                </div>
              </div>
            )}

            {stEng.items.length > 0 && (
              <div className="mrep-stable-chips">
                {stEng.items.map((item) => (
                  <div key={item.symbol} className="mrep-stable-chip">
                    <AssetLogo
                      symbol={item.symbol}
                      name={item.persianName}
                      logoUrl={item.logoUrl}
                      assetType="crypto"
                      size={30}
                    />
                    <div className="mrep-stable-chip-info">
                      <b>
                        <span className="num">{toFaDigits(item.soldQty)}</span> {item.persianName}
                      </b>
                      <small>
                        در صرافی: <span className="money-nowrap">{toman(item.tomanOut)}</span>
                        {D(item.boughtQty).gt(0) && (
                          <> · خرید: <span className="num">{toFaDigits(item.boughtQty)}</span></>
                        )}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isMultiMonth && stEng.byMonth.some((m) => D(m.soldToman).gt(0) || D(m.boughtCoins).gt(0)) && (
              <>
                <p className="mrep-st-note">
                  تفکیک محل مصرف نقدینگی استیبل‌کوین در هر ماه (مانده در حساب هر ماه به ماه بعد منتقل می‌شود؛ در جمع دوره، جمع ۴ ستون مصرف = کل خالص بانکی)
                </p>
                <ul className="mrep-st-mobile-list">
                  {stEng.byMonth
                    .filter((m) => D(m.soldToman).gt(0) || D(m.boughtCoins).gt(0))
                    .map((m) => (
                      <li key={m.monthKey} className="mrep-st-mcard">
                        <div className="mrep-st-mhead">
                          <b>{compactMonthLabel(m.monthLabel, sameYear)}</b>
                          <span className="num money-nowrap mrep-st-mnet">{toman(m.bankNetToman)}</span>
                        </div>
                        <div className="mrep-st-mmeta">
                          <span className="num">
                            فروش: <b>{toFaDigits(m.soldCoins)}</b> واحد
                            {m.sellCoinsDeltaPct !== null && (
                              <span
                                className="mrep-inline-delta"
                                data-tone={m.sellCoinsDeltaPct > 0 ? "neg" : "pos"}
                              >
                                <SignedPct value={m.sellCoinsDeltaPct} decimals={0} />
                              </span>
                            )}
                          </span>
                          {m.impliedRate && (
                            <span className="num">نرخ تتر: <b>{toman(m.impliedRate)}</b></span>
                          )}
                        </div>
                        <div className="mrep-st-mpills">
                          {D(m.purpose.operatingToman).gt(0) && (
                            <span className="mrep-delta-pill" data-tone="neg">
                              سهم هزینه: {toman(m.purpose.operatingToman)}
                            </span>
                          )}
                          {D(m.purpose.debtToman).gt(0) && (
                            <span className="mrep-delta-pill" data-tone="info">
                              سهم اقساط: {toman(m.purpose.debtToman)}
                            </span>
                          )}
                          {D(m.purpose.budgetToman).gt(0) && (
                            <span className="mrep-delta-pill" data-tone="amber">
                              سهم بودجه: {toman(m.purpose.budgetToman)}
                            </span>
                          )}
                          {D(m.purpose.reserveToman).gt(0) && (
                            <span className="mrep-delta-pill" data-tone="pos">
                              مانده در حساب: {toman(m.purpose.reserveToman)}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  <li className="mrep-st-mcard" data-total="true">
                    <div className="mrep-st-mhead">
                      <b>جمع دوره</b>
                      <span className="num money-nowrap mrep-st-mnet">{toman(stEng.totalBankNetToman)}</span>
                    </div>
                    <div className="mrep-st-mmeta">
                      <span className="num">کل فروش: <b>{toFaDigits(stEng.totalSoldCoins)}</b> واحد</span>
                      {stEng.weightedAvgUsdRate && (
                        <span className="num">میانگین نرخ: <b>{toman(stEng.weightedAvgUsdRate)}</b></span>
                      )}
                    </div>
                    <div className="mrep-st-mpills">
                      {D(stEng.purposeTotals.operatingToman).gt(0) && (
                        <span className="mrep-delta-pill" data-tone="neg">
                          سهم هزینه: {toman(stEng.purposeTotals.operatingToman)}
                        </span>
                      )}
                      {D(stEng.purposeTotals.debtToman).gt(0) && (
                        <span className="mrep-delta-pill" data-tone="info">
                          سهم اقساط: {toman(stEng.purposeTotals.debtToman)}
                        </span>
                      )}
                      {D(stEng.purposeTotals.budgetToman).gt(0) && (
                        <span className="mrep-delta-pill" data-tone="amber">
                          سهم بودجه: {toman(stEng.purposeTotals.budgetToman)}
                        </span>
                      )}
                      {D(stEng.purposeTotals.reserveToman).gt(0) && (
                        <span className="mrep-delta-pill" data-tone="pos">
                          مانده در حساب: {toman(stEng.purposeTotals.reserveToman)}
                        </span>
                      )}
                    </div>
                  </li>
                </ul>
                <div className="mrep-st-table-wrap mrep-st-desktop-table">
                  <table className="mrep-st-table">
                    <thead>
                      <tr>
                        <th>ماه</th>
                        <th>فروش (واحد)</th>
                        <th>نرخ تتر</th>
                        <th>خالص بانکی</th>
                        <th>سهم هزینه جاری</th>
                        <th>سهم اقساط/بدهی</th>
                        <th>سهم تأمین بودجه</th>
                        <th>مانده در حساب</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stEng.byMonth
                        .filter((m) => D(m.soldToman).gt(0) || D(m.boughtCoins).gt(0))
                        .map((m) => (
                          <tr key={m.monthKey}>
                            <td className="mrep-col-month">{compactMonthLabel(m.monthLabel, sameYear)}</td>
                            <td className="num">
                              {toFaDigits(m.soldCoins)}
                              {m.sellCoinsDeltaPct !== null && (
                                <span
                                  className="mrep-inline-delta"
                                  data-tone={m.sellCoinsDeltaPct > 0 ? "neg" : "pos"}
                                >
                                  <SignedPct value={m.sellCoinsDeltaPct} decimals={0} />
                                </span>
                              )}
                            </td>
                            <td className="num">{m.impliedRate ? toman(m.impliedRate) : "—"}</td>
                            <td className="num mrep-cell-pos">{toman(m.bankNetToman)}</td>
                            <td className="num">{toman(m.purpose.operatingToman)}</td>
                            <td className="num">{toman(m.purpose.debtToman)}</td>
                            <td className="num">{toman(m.purpose.budgetToman)}</td>
                            <td className="num">{toman(m.purpose.reserveToman)}</td>
                          </tr>
                        ))}
                      <tr className="mrep-st-total">
                        <td className="mrep-col-month">جمع دوره</td>
                        <td className="num">{toFaDigits(stEng.totalSoldCoins)}</td>
                        <td className="num">{stEng.weightedAvgUsdRate ? toman(stEng.weightedAvgUsdRate) : "—"}</td>
                        <td className="num mrep-cell-pos">{toman(stEng.totalBankNetToman)}</td>
                        <td className="num">{toman(stEng.purposeTotals.operatingToman)}</td>
                        <td className="num">{toman(stEng.purposeTotals.debtToman)}</td>
                        <td className="num">{toman(stEng.purposeTotals.budgetToman)}</td>
                        <td className="num">{toman(stEng.purposeTotals.reserveToman)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {stEng.paths.length > 0 && (
              <ul className="mrep-stable-paths">
                {stEng.paths.map((p, idx) => (
                  <li key={`${p.symbol}-${p.sourceAccount}-${idx}`} className="mrep-stable-path">
                    <span className="mrep-stable-route">
                      <span
                        className="mrep-stable-node mrep-stable-node--src"
                        title={`${toFaDigits(p.qty)} ${p.persianName}`}
                      >
                        <AssetLogo
                          symbol={p.symbol}
                          name={p.persianName}
                          logoUrl={p.logoUrl}
                          assetType="crypto"
                          size={24}
                        />
                        <span className="mrep-stable-src-text">
                          <span className="num">{toFaDigits(p.qty)}</span>
                          <span className="mrep-stable-label-full"> {p.persianName}</span>
                        </span>
                      </span>
                      <Icon name="chevronLeft" size={12} className="mrep-stable-arrow mrep-stable-arrow--src" />
                      <span className="mrep-stable-dest">
                        <span
                          className="mrep-stable-node"
                          title={p.intermediateAccount}
                          aria-label={p.intermediateAccount}
                        >
                          <ReceiptAccountLogo accountName={p.intermediateAccount} symbol="IRT" size={24} />
                          <span className="mrep-stable-label-full">{p.intermediateAccount}</span>
                        </span>
                        {p.destinationBank && (
                          <>
                            <Icon name="chevronLeft" size={12} className="mrep-stable-arrow" />
                            <span
                              className="mrep-stable-node"
                              title={p.destinationBank}
                              aria-label={p.destinationBank}
                            >
                              <ReceiptAccountLogo accountName={p.destinationBank} size={24} />
                              <span className="mrep-stable-label-full">{p.destinationBank}</span>
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                    <span className="mrep-stable-path-amt-wrap">
                      <b className="mrep-stable-path-amt money-nowrap">
                        {toman(p.netBankToman ?? p.toman)}
                      </b>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* ── Non-Stablecoin Capital Asset Trades & Realized P&L Summary ── */}
      {report.assetTrades?.hasActivity && (
        <section className="mrep-section mrep-keep" aria-label="معاملات دارایی‌های سرمایه‌ای">
          <SectionTitle
            icon="coins"
            tone="#2d64b3"
            title="معاملات دارایی‌های سرمایه‌ای (خرید، فروش و سود/زیان)"
            countLabel={`${faCount(report.assetTrades.tradeCount)} معامله`}
          />
          <div className="mrep-eng-card">
            <div className="mrep-eng-summary">
              {D(report.assetTrades.totalBuyToman).gt(0) && (
                <span>
                  جمع خرید: <b className="num money-nowrap" data-tone="pos">{toman(report.assetTrades.totalBuyToman)}</b>
                </span>
              )}
              {D(report.assetTrades.totalSellToman).gt(0) && (
                <span>
                  جمع فروش: <b className="num money-nowrap">{toman(report.assetTrades.totalSellToman)}</b>
                </span>
              )}
              {report.assetTrades.totalRealizedPnlToman !== null && D(report.assetTrades.totalRealizedPnlToman).abs().gt(0) && (
                <span>
                  سود و زیان تحقق‌یافته کل:{" "}
                  <b
                    className="num money-nowrap"
                    data-tone={D(report.assetTrades.totalRealizedPnlToman).lt(0) ? "neg" : "pos"}
                  >
                    {signedToman(report.assetTrades.totalRealizedPnlToman)}
                  </b>
                </span>
              )}
            </div>
            <div className="mrep-trade-list">
              {report.assetTrades.items.slice(0, 8).map((item) => {
                const totalItemTrades = item.buyCount + item.sellCount;
                const hasPnl = item.realizedPnlToman !== null && D(item.realizedPnlToman).abs().gt(0);
                const pnlTone = hasPnl && D(item.realizedPnlToman!).lt(0) ? "neg" : "pos";
                return (
                  <div key={item.symbol} className="mrep-trade-card">
                    <div className="mrep-trade-head">
                      <span className="mrep-trade-id">
                        <AssetLogo
                          symbol={item.symbol}
                          name={item.persianName}
                          assetType="crypto"
                          size={30}
                        />
                        <b>{item.persianName}</b>
                      </span>
                      {totalItemTrades > 0 && (
                        <span className="mrep-trade-count num">
                          {faCount(totalItemTrades)} معامله
                        </span>
                      )}
                    </div>
                    <div className="mrep-trade-rows">
                      {item.buyCount > 0 && (
                        <div className="mrep-trade-row" data-kind="buy">
                          <span className="mrep-trade-label">
                            <i className="mrep-trade-dot" aria-hidden="true" />
                            خرید
                          </span>
                          <span className="mrep-trade-val">
                            <b className="mrep-trade-qty num">{toFaDigits(item.buyQty)}</b>
                            {D(item.buyToman).gt(0) && (
                              <small className="mrep-trade-toman num money-nowrap">
                                {toman(item.buyToman)}
                              </small>
                            )}
                          </span>
                        </div>
                      )}
                      {item.sellCount > 0 && (
                        <div className="mrep-trade-row" data-kind="sell">
                          <span className="mrep-trade-label">
                            <i className="mrep-trade-dot" aria-hidden="true" />
                            فروش
                          </span>
                          <span className="mrep-trade-val">
                            <b className="mrep-trade-qty num">{toFaDigits(item.sellQty)}</b>
                            {D(item.sellToman).gt(0) && (
                              <small className="mrep-trade-toman num money-nowrap">
                                {toman(item.sellToman)}
                              </small>
                            )}
                          </span>
                        </div>
                      )}
                      {hasPnl && (
                        <div className="mrep-trade-row mrep-trade-row--pnl" data-tone={pnlTone}>
                          <span className="mrep-trade-label">سود/زیان تحقق‌یافته</span>
                          <strong className="mrep-trade-pnl num money-nowrap">
                            {signedToman(item.realizedPnlToman!)}
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Credit & Installment Repayments */}
      {r.creditSummary.hasActivity && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon="scale"
            tone="#b87a1a"
            title="اقساط، اعتبارها و بازپرداخت بدهی"
            countLabel={`${faCount(creditCount)} مورد`}
          />
          <div className="mrep-credit-grid">
            {[
              {
                key: "disbursed",
                title: "تسهیلات و اعتبارهای دریافت‌شده",
                totalLabel: "دریافت‌شده",
                total: r.creditSummary.totalDisbursed,
                items: r.creditSummary.disbursedItems,
              },
              {
                key: "bnpl",
                title: "خریدهای اعتباری (اقساط پلتفرمی)",
                totalLabel: "خرید اعتباری",
                total: r.creditSummary.totalBnpl,
                items: r.creditSummary.bnplItems,
              },
              {
                key: "repayment",
                title: "اقساط و بدهی پرداخت‌شده از حساب بانکی",
                totalLabel: "اقساط",
                total: r.creditSummary.totalRepayment,
                items: r.creditSummary.repaymentItems,
              },
            ]
              .filter((g) => g.items.length > 0)
              .map((group) => (
                <div key={group.key} className="mrep-credit-card" data-kind={group.key}>
                  <div className="mrep-credit-head">
                    <b>{group.title}</b>
                    <span className="mrep-credit-total money-nowrap">
                      {group.totalLabel}: {toman(group.total)}
                    </span>
                  </div>
                  <div className="mrep-credit-chips">
                    {group.items.map((item) => {
                      const countUnit =
                        group.key === "repayment"
                          ? "پرداخت"
                          : group.key === "bnpl"
                            ? "خرید"
                            : "مورد";
                      return (
                        <div
                          key={`${group.key}-${item.providerName}-${item.sourceAccount ?? ""}`}
                          className="mrep-credit-chip"
                          data-kind={group.key}
                        >
                          <div className="mrep-credit-chip-top">
                            <span className="mrep-credit-chip-id">
                              {item.logoPath ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={item.logoPath} alt="" width={30} height={30} loading="eager" className="mrep-credit-logo" />
                              ) : (
                                <ReceiptAccountLogo accountName={item.providerName} size={30} />
                              )}
                              <b>{item.providerName}</b>
                            </span>
                            {item.count > 1 && (
                              <span className="mrep-credit-count num">
                                {faCount(item.count)} {countUnit}
                              </span>
                            )}
                          </div>
                          <div className="mrep-credit-chip-foot">
                            <strong className="mrep-credit-amt num money-nowrap">{toman(item.toman)}</strong>
                            {item.sourceAccount && (
                              <span className="mrep-credit-source">
                                <ReceiptAccountLogo accountName={item.sourceAccount} size={22} />
                                <span>از {item.sourceAccount}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* ── Group Purchasing Power, Real Consumption & Price Inflation (Separate from Transactions) ── */}
      {report.groupPurchasingPower.items.length > 0 && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon="pie"
            tone="#be123c"
            title="تغییر قدرت خرید، مصرف واقعی و گرانی در گروه‌های هزینه"
            countLabel={`${faCount(report.groupPurchasingPower.items.length)} گروه`}
          />
          <div className="mrep-eng-card">
            {report.groupPurchasingPower.hasComparison && (
              <div className="mrep-gpp-grid">
                <div className="mrep-gpp-card" data-tone="neg">
                  <b>گروه‌هایی که گران‌تر شده‌اند</b>
                  {report.groupPurchasingPower.priceInflationGroups.length > 0 ? (
                    <ul>
                      {report.groupPurchasingPower.priceInflationGroups.slice(0, 4).map((g) => (
                        <li key={g.name}>
                          <span>{g.name}</span>
                          <em>
                            {g.priceInflationPct !== null ? (
                              <SignedPct value={g.priceInflationPct} decimals={0} />
                            ) : g.tomanDeltaPct !== null ? (
                              <SignedPct value={g.tomanDeltaPct} decimals={0} />
                            ) : (
                              "—"
                            )}
                          </em>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <small>موردی ثبت نشده</small>
                  )}
                </div>

                <div className="mrep-gpp-card" data-tone="amber">
                  <b>گروه‌هایی که قدرت خریدشان کم شده</b>
                  {report.groupPurchasingPower.reducedConsumptionGroups.length > 0 ? (
                    <ul>
                      {report.groupPurchasingPower.reducedConsumptionGroups.slice(0, 4).map((g) => (
                        <li key={g.name}>
                          <span>{g.name}</span>
                          <em>
                            {g.usdDeltaPct !== null ? <SignedPct value={g.usdDeltaPct} decimals={0} /> : "—"}
                          </em>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <small>موردی ثبت نشده</small>
                  )}
                </div>

                <div className="mrep-gpp-card" data-tone="info">
                  <b>گروه‌هایی که مصرفشان بیشتر شده</b>
                  {report.groupPurchasingPower.expandedGroups.length > 0 ? (
                    <ul>
                      {report.groupPurchasingPower.expandedGroups.slice(0, 4).map((g) => (
                        <li key={g.name}>
                          <span>{g.name}</span>
                          <em>
                            {g.usdDeltaPct !== null ? <SignedPct value={g.usdDeltaPct} decimals={0} /> : "—"}
                          </em>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <small>موردی ثبت نشده</small>
                  )}
                </div>
              </div>
            )}

            <ul className="mrep-gpp-mobile-list">
              {report.groupPurchasingPower.items.slice(0, 8).map((g) => {
                const statusLabel =
                  g.status === "price_inflation"
                    ? "گران‌تر شده"
                    : g.status === "reduced_consumption"
                      ? "کاهش قدرت خرید"
                      : g.status === "expanded"
                        ? "رشد مصرف"
                        : "پایدار";
                const statusTone =
                  g.status === "price_inflation"
                    ? "neg"
                    : g.status === "reduced_consumption"
                      ? "amber"
                      : g.status === "expanded"
                        ? "info"
                        : "pos";
                return (
                  <li key={g.name} className="mrep-gpp-mcard" data-tone={statusTone}>
                    <div className="mrep-gpp-mhead">
                      <span className="mrep-gpp-name-cell">
                        <TxReviewExpenseLogo groupCode={g.code} categoryName={g.name} size={24} />
                        <b>{g.name}</b>
                      </span>
                      <span className="mrep-gpp-status" data-tone={statusTone}>
                        {statusLabel}
                      </span>
                    </div>
                    <div className="mrep-gpp-mvals">
                      <span className="num money-nowrap">{toman(g.totalToman)}</span>
                      <small className="num money-nowrap">{formatMoney(g.totalUsd, "USD")}</small>
                    </div>
                    {(g.tomanDeltaPct !== null || g.usdDeltaPct !== null || g.priceInflationPct !== null) && (
                      <div className="mrep-gpp-mpills">
                        {g.tomanDeltaPct !== null && (
                          <span className="mrep-delta-pill" data-tone={g.tomanDeltaPct > 0 ? "neg" : "pos"}>
                            تومانی: <SignedPct value={g.tomanDeltaPct} decimals={0} />
                          </span>
                        )}
                        {g.usdDeltaPct !== null && (
                          <span className="mrep-delta-pill" data-tone={g.usdDeltaPct < 0 ? "amber" : "info"}>
                            مصرف: <SignedPct value={g.usdDeltaPct} decimals={0} />
                          </span>
                        )}
                        {g.priceInflationPct !== null && (
                          <span className="mrep-delta-pill" data-tone={g.priceInflationPct > 0 ? "neg" : "pos"}>
                            قیمت: <SignedPct value={g.priceInflationPct} decimals={0} />
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="mrep-st-table-wrap mrep-gpp-desktop-table">
              <table className="mrep-st-table">
                <thead>
                  <tr>
                    <th>گروه هزینه</th>
                    <th>جمع تومانی</th>
                    <th>معادل دلاری</th>
                    <th>تغییر تومانی</th>
                    <th>تغییر مصرف واقعی</th>
                    <th>تغییر قیمت واحد</th>
                    <th>وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {report.groupPurchasingPower.items.slice(0, 8).map((g) => {
                    const statusLabel =
                      g.status === "price_inflation"
                        ? "گران‌تر شده"
                        : g.status === "reduced_consumption"
                          ? "کاهش قدرت خرید"
                          : g.status === "expanded"
                            ? "رشد مصرف"
                            : "پایدار";
                    const statusTone =
                      g.status === "price_inflation"
                        ? "neg"
                        : g.status === "reduced_consumption"
                          ? "amber"
                          : g.status === "expanded"
                            ? "info"
                            : "pos";
                    return (
                      <tr key={g.name}>
                        <td>
                          <span className="mrep-gpp-name-cell">
                            <TxReviewExpenseLogo groupCode={g.code} categoryName={g.name} size={24} />
                            <b>{g.name}</b>
                          </span>
                        </td>
                        <td className="num money-nowrap">{toman(g.totalToman)}</td>
                        <td className="num money-nowrap">{formatMoney(g.totalUsd, "USD")}</td>
                        <td>
                          {g.tomanDeltaPct !== null ? (
                            <span className="mrep-delta-cell" data-tone={g.tomanDeltaPct > 0 ? "neg" : "pos"}>
                              <SignedPct value={g.tomanDeltaPct} decimals={0} />
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          {g.usdDeltaPct !== null ? (
                            <span className="mrep-delta-cell" data-tone={g.usdDeltaPct < 0 ? "amber" : "info"}>
                              <SignedPct value={g.usdDeltaPct} decimals={0} />
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          {g.priceInflationPct !== null ? (
                            <span className="mrep-delta-cell" data-tone={g.priceInflationPct > 0 ? "neg" : "pos"}>
                              <SignedPct value={g.priceInflationPct} decimals={0} />
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          <span className="mrep-gpp-status" data-tone={statusTone}>
                            {statusLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Planned Purchases */}
      {r.plannedPurchases.length > 0 && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon="goals"
            tone="#b87a1a"
            title="خریدهای کلان و بودجه‌بندی‌شده"
            countLabel={`${faCount(r.plannedPurchases.length)} خرید`}
          />
          <ol className="mrep-top mrep-top-planned">
            {r.plannedPurchases.map((row, idx) => (
              <li key={row.id}>
                <span className="mrep-rank num" aria-hidden="true">
                  {toFaDigits(String(idx + 1))}
                </span>
                <TxReviewExpenseLogo
                  categoryCode={row.categoryCode}
                  groupCode={row.categoryParentCode ?? row.categoryCode}
                  categoryName={row.category && row.description ? `${row.category} ${row.description}` : (row.category ?? row.description)}
                  size={28}
                />
                <span className="mrep-top-text">
                  <b>{row.description}</b>
                  <small>
                    <bdi className="num">{formatJalaliIso(row.entryDate)}</bdi>
                    {row.fundingLabel && <span className="mrep-pill-inline">{row.fundingLabel}</span>}
                  </small>
                </span>
                <span className="money-nowrap mrep-top-amt">{toman(row.toman!)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Expense Breakdown by Group */}
      {r.expenseByGroup.length > 0 && (
        <section className="mrep-section">
          <SectionTitle
            icon="pie"
            tone="#2d64b3"
            title="هزینه‌های جاری به تفکیک گروه"
            countLabel={`${faCount(r.expenseByGroup.length)} گروه`}
          />
          <Shares items={r.expenseByGroup} leaves palette={EXPENSE_PALETTE} kind="expense" />
        </section>
      )}

      {/* Daily Trend for 1-Month Report */}
      {!isMultiMonth && peak.gt(0) && (
        <section className="mrep-section mrep-keep">
          <SectionTitle icon="trend-up" tone="#0f889e" title="روند هزینهٔ روزانه" />
          <div className="mrep-days-card">
            <div className="mrep-days-meta">
              <p className="mrep-days-sub">
                در <b className="num">{faCount(activeDays)}</b> روز از <b className="num">{faCount(r.dailyExpense.length)}</b> روز خرج داشته‌اید · اوج هزینه روزانه:{" "}
                <b className="mrep-peak-amt money-nowrap">{toman(peak.toFixed(0))}</b>
              </p>
              <span className="mrep-avg-badge">
                <i aria-hidden="true" /> میانگین روزانه: <b className="money-nowrap">{toman(avgDaily.toFixed(0))}</b>
              </span>
            </div>
            <div className="mrep-days-plot">
              {avgRatio > 0 && (
                <div className="mrep-avg-line" style={{ "--avg": avgRatio } as CSSProperties} aria-hidden="true">
                  <span>میانگین</span>
                </div>
              )}
              <div className="mrep-days" role="img" aria-label="نمودار خرج روزانه">
                {r.dailyExpense.map((v, i) => {
                  const isPeak = i === peakDayIndex;
                  return (
                    <span
                      key={i}
                      className="mrep-day"
                      data-peak={isPeak ? "true" : undefined}
                      style={{ "--h": D(peak).gt(0) ? Number(D(v).div(peak).toFixed(3)) : 0 } as CSSProperties}
                    >
                      {isPeak && <em className="mrep-peak-tag">روز اوج</em>}
                      <i />
                      <small className="num">{(i + 1) % 5 === 0 || i === 0 ? toFaDigits(String(i + 1)) : ""}</small>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="mrep-cols">
        {r.incomeByCategory.length > 0 && (
          <section className="mrep-section mrep-keep">
            <SectionTitle
              icon="trend-up"
              tone="#0f8a7c"
              title="منابع درآمد"
              countLabel={`${faCount(r.incomeByCategory.length)} منبع`}
            />
            <Shares items={r.incomeByCategory} leaves={false} palette={INCOME_PALETTE} kind="income" />
          </section>
        )}
        {r.topExpenses.length > 0 && (
          <section className="mrep-section mrep-keep">
            <SectionTitle
              icon="receipt"
              tone="#be123c"
              title="بزرگ‌ترین هزینه‌های جاری"
              countLabel={`${faCount(r.topExpenses.length)} مورد`}
            />
            <ol className="mrep-top">
              {r.topExpenses.map((row, idx) => (
                <li key={row.id}>
                  <span className="mrep-rank num" aria-hidden="true">
                    {toFaDigits(String(idx + 1))}
                  </span>
                  <TxReviewExpenseLogo
                    categoryCode={row.categoryCode}
                    groupCode={row.categoryParentCode ?? row.categoryCode}
                    categoryName={row.category && row.description ? `${row.category} ${row.description}` : (row.category ?? row.description)}
                    size={24}
                  />
                  <span className="mrep-top-text">
                    <b>{row.description}</b>
                    <small>
                      <bdi className="num">{formatJalaliIso(row.entryDate)}</bdi>
                    </small>
                  </span>
                  <span className="money-nowrap mrep-top-amt">{toman(row.toman!)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      {/* ── Period-over-Period Comparison ── */}
      {report.periodComparison.hasData && (
        <section className="mrep-section mrep-keep" aria-label="مقایسه با دوره قبل">
          <SectionTitle
            icon="scale"
            tone="#2d64b3"
            title="مقایسه با دوره قبل"
            countLabel={isMultiMonth ? `${faCount(report.periodMonths)} ماه قبل` : "ماه قبل"}
          />
          <p className="mrep-sec-sub">
            بازه مقایسه: <bdi className="num">{formatJalaliIso(report.periodComparison.prevFrom)}</bdi> تا{" "}
            <bdi className="num">{formatJalaliIso(report.periodComparison.prevTo)}</bdi>
          </p>
          <div className="mrep-comp-grid">
            <div className="mrep-comp-card">
              <span>درآمد دوره</span>
              <b className="num money-nowrap">{toman(r.income)}</b>
              <small>
                دوره قبل: <span className="num">{toman(report.periodComparison.prevIncome)}</span>
                {report.periodComparison.incomeDeltaPct !== null && (
                  <em data-tone={report.periodComparison.incomeDeltaPct >= 0 ? "pos" : "neg"}>
                    {" "}<SignedPct value={report.periodComparison.incomeDeltaPct} decimals={1} />
                  </em>
                )}
              </small>
            </div>
            <div className="mrep-comp-card">
              <span>هزینه جاری</span>
              <b className="num money-nowrap">{toman(r.expense)}</b>
              <small>
                دوره قبل: <span className="num">{toman(report.periodComparison.prevExpense)}</span>
                {report.periodComparison.expenseDeltaPct !== null && (
                  <em data-tone={report.periodComparison.expenseDeltaPct <= 0 ? "pos" : "neg"}>
                    {" "}<SignedPct value={report.periodComparison.expenseDeltaPct} decimals={1} />
                  </em>
                )}
              </small>
            </div>
            <div className="mrep-comp-card">
              <span>تغییر مانده جاری</span>
              <b className="num money-nowrap" data-tone={D(report.periodComparison.netDeltaToman).gte(0) ? "pos" : "neg"}>
                {signedToman(report.periodComparison.netDeltaToman)}
              </b>
              <small>
                دوره قبل: <span className="num">{signedToman(report.periodComparison.prevNet)}</span>
              </small>
            </div>
            <div className="mrep-comp-card">
              <span>بازپرداخت بدهی و اقساط</span>
              <b className="num money-nowrap">{toman(r.debtPaid)}</b>
              <small>
                دوره قبل: <span className="num">{toman(report.periodComparison.prevDebtPaid)}</span>
              </small>
            </div>
          </div>
        </section>
      )}

      {/* ── Net Worth Bridge & Balance Sheet Snapshot ── */}
      {report.netWorthBridge.hasData && (
        <section className="mrep-section mrep-keep" aria-label="تصویر ترازنامه و پل خالص دارایی">
          <SectionTitle icon="networth" tone="#0f8a7c" title="تصویر ترازنامه و پل تغییر خالص دارایی" />
          <div className="mrep-comp-grid mrep-comp-grid--2col">
            <div className="mrep-comp-card">
              <span>جمع کل دارایی‌ها</span>
              <b className="num money-nowrap">{toman(report.netWorthBridge.totalAssetsToman)}</b>
              <div className="mrep-comp-meta">
                <div className="mrep-comp-meta-row">
                  <span>نقدینگی قابل دسترس</span>
                  <strong className="num money-nowrap">{toman(report.netWorthBridge.liquidToman)}</strong>
                </div>
              </div>
            </div>
            <div className="mrep-comp-card">
              <span>جمع کل بدهی‌ها</span>
              <b className="num money-nowrap" data-tone="neg">{toman(report.netWorthBridge.totalLiabilitiesToman)}</b>
              <div className="mrep-comp-meta">
                <div className="mrep-comp-meta-row">
                  <span>بازپرداخت این دوره</span>
                  <strong className="num money-nowrap">{toman(report.netWorthBridge.debtPaidToman)}</strong>
                </div>
                {report.netWorthBridge.debtToAssetPct != null && (
                  <div className="mrep-comp-meta-row">
                    <span>نسبت بدهی به دارایی</span>
                    <strong className="num">{formatPct(report.netWorthBridge.debtToAssetPct, 1)}</strong>
                  </div>
                )}
              </div>
            </div>
            <div className="mrep-comp-card" data-highlight="true">
              <span>خالص دارایی فعلی</span>
              <b className="num money-nowrap" data-tone={D(report.netWorthBridge.netWorthToman).gte(0) ? "pos" : "neg"}>
                {toman(report.netWorthBridge.netWorthToman)}
              </b>
              <div className="mrep-comp-meta">
                <div className="mrep-comp-meta-row">
                  <span>موجودی آزاد بانکی</span>
                  <strong className="num money-nowrap">{toman(report.netWorthBridge.availableCashToman)}</strong>
                </div>
              </div>
            </div>
            <div className="mrep-comp-card">
              <span>اثر جریان نقدی دوره</span>
              <b className="num money-nowrap" data-tone={D(report.netWorthBridge.periodNetCashflowToman).gte(0) ? "pos" : "neg"}>
                {signedToman(report.netWorthBridge.periodNetCashflowToman)}
              </b>
              <div className="mrep-comp-meta">
                <div className="mrep-comp-meta-row">
                  <span>برآورد خالص شروع دوره</span>
                  <strong className="num money-nowrap">{toman(report.netWorthBridge.impliedStartNetWorthApproxToman)}</strong>
                </div>
              </div>
            </div>
          </div>
          {(report.netWorthBridge.assetClassMix?.length ?? 0) > 0 && (
            <div style={{ marginTop: 10 }}>
              <div className="mrep-split-bar" aria-label="ترکیب کلاس دارایی‌ها">
                {(report.netWorthBridge.assetClassMix ?? []).map((cls) => (
                  <i
                    key={cls.className}
                    style={{ width: `${Math.max(1, cls.sharePct)}%`, background: cls.color }}
                    title={`${cls.className}: ${formatPct(cls.sharePct, 1)}`}
                  />
                ))}
              </div>
              <div className="mrep-leaves" style={{ marginTop: 8 }}>
                {(report.netWorthBridge.assetClassMix ?? []).map((cls) => (
                  <span key={cls.className} className="mrep-leaf-pill">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <i
                        aria-hidden="true"
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: "999px",
                          background: cls.color,
                          display: "inline-block",
                          flexShrink: 0,
                        }}
                      />
                      {cls.className}
                    </span>
                    <b className="num">{formatPct(cls.sharePct, 1)}</b>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Cost Structure: Essential/Discretionary & Fixed/Variable ── */}
      {(D(report.costStructure.essentialToman).gt(0) || D(report.costStructure.discretionaryToman).gt(0)) && (
        <section className="mrep-section mrep-keep" aria-label="ساختار هزینه‌ها">
          <SectionTitle icon="pie" tone="#7c3aed" title="ساختار هزینه‌ها: ضروری / اختیاری و ثابت / متغیر" />
          <div className="mrep-split-grid">
            <div className="mrep-split-card">
              <div className="mrep-split-head">
                <b>ضروری در برابر اختیاری</b>
                <span className="num">{formatPct(report.costStructure.essentialPct, 0)} ضروری</span>
              </div>
              <div className="mrep-split-bar" aria-hidden="true">
                <i style={{ width: `${report.costStructure.essentialPct}%` }} data-tone="primary" />
                <i style={{ width: `${report.costStructure.discretionaryPct}%` }} data-tone="muted" />
              </div>
              <div className="mrep-split-meta">
                <span>ضروری: <b className="num money-nowrap">{toman(report.costStructure.essentialToman)}</b> ({formatPct(report.costStructure.essentialPct, 1)})</span>
                <span>اختیاری: <b className="num money-nowrap">{toman(report.costStructure.discretionaryToman)}</b> ({formatPct(report.costStructure.discretionaryPct, 1)})</span>
              </div>
            </div>
            <div className="mrep-split-card">
              <div className="mrep-split-head">
                <b>ثابت در برابر متغیر</b>
                <span className="num">{formatPct(report.costStructure.fixedPct, 0)} ثابت</span>
              </div>
              <div className="mrep-split-bar" aria-hidden="true">
                <i style={{ width: `${report.costStructure.fixedPct}%` }} data-tone="teal" />
                <i style={{ width: `${report.costStructure.variablePct}%` }} data-tone="amber" />
              </div>
              <div className="mrep-split-meta">
                <span>ثابت: <b className="num money-nowrap">{toman(report.costStructure.fixedToman)}</b> ({formatPct(report.costStructure.fixedPct, 1)})</span>
                <span>متغیر: <b className="num money-nowrap">{toman(report.costStructure.variableToman)}</b> ({formatPct(report.costStructure.variablePct, 1)})</span>
              </div>
            </div>
          </div>
          {(report.expenseByTag?.length ?? 0) > 0 && (
            <div style={{ marginTop: 10 }}>
              <div className="mrep-leaves">
                {(report.expenseByTag ?? []).map((t) => (
                  <span key={t.tag} className="mrep-leaf-pill">
                    <span>
                      #{t.tag} <small className="num">({faCount(t.count)})</small>
                    </span>
                    <b className="money-nowrap">{toman(t.totalToman)}</b>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Budget vs. Actual ── */}
      {report.budgetReport.hasData && (
        <section className="mrep-section mrep-keep" aria-label="بودجه در برابر عملکرد واقعی">
          <SectionTitle
            icon="goals"
            tone="#b87a1a"
            title="بودجه در برابر عملکرد واقعی"
            countLabel={`${faCount(report.budgetReport.items.length)} ردیف`}
          />
          <div className="mrep-eng-summary">
            <span>سقف کل بودجه: <b className="num">{toman(report.budgetReport.totalLimitToman)}</b></span>
            <span>مصرف‌شده: <b className="num">{toman(report.budgetReport.totalSpentToman)}</b> ({formatPct(report.budgetReport.usagePct, 1)})</span>
            {report.budgetReport.overCount > 0 && (
              <span data-tone="neg">تجاوز از سقف: <b className="num">{faCount(report.budgetReport.overCount)} مورد</b></span>
            )}
          </div>
          <ul className="mrep-prog-list">
            {report.budgetReport.items.slice(0, 12).map((b, idx) => (
              <li key={`${b.name}-${idx}`} className="mrep-prog-row" data-over={b.over ? "true" : undefined}>
                <div className="mrep-prog-head">
                  <b>{b.name}</b>
                  <span className="num money-nowrap">
                    {toman(b.spentToman)} <small>از {toman(b.limitToman)} ({formatPct(b.usagePct, 0)})</small>
                  </span>
                </div>
                <div className="mrep-prog-track" aria-hidden="true">
                  <i style={{ width: `${Math.min(100, Math.max(2, b.usagePct))}%` }} data-tone={b.over ? "neg" : b.usagePct >= 85 ? "amber" : "pos"} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Goals Progress ── */}
      {report.goalsReport.hasData && (
        <section className="mrep-section mrep-keep" aria-label="پیشرفت اهداف مالی">
          <SectionTitle
            icon="goals"
            tone="#0f889e"
            title="پیشرفت اهداف مالی"
            countLabel={`${faCount(report.goalsReport.items.length)} هدف`}
          />
          <div className="mrep-eng-summary">
            <span>مجموع هدف‌گذاری: <b className="num">{toman(report.goalsReport.totalTargetToman)}</b></span>
            <span>پس‌اندازشده: <b className="num" data-tone="pos">{toman(report.goalsReport.totalSavedToman)}</b> ({formatPct(report.goalsReport.avgProgressPct, 1)})</span>
          </div>
          <ul className="mrep-prog-list">
            {report.goalsReport.items.slice(0, 10).map((g, idx) => (
              <li key={`${g.name}-${idx}`} className="mrep-prog-row">
                <div className="mrep-prog-head">
                  <b>{g.name}</b>
                  <span className="num money-nowrap">
                    {toman(g.savedToman)} <small>از {toman(g.targetToman)} ({formatPct(g.progressPct, 0)})</small>
                  </span>
                </div>
                <div className="mrep-prog-track" aria-hidden="true">
                  <i style={{ width: `${Math.min(100, Math.max(2, g.progressPct))}%` }} data-tone="teal" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Upcoming 30-Day Commitments & Free Cash ── */}
      {report.upcomingReport && (
        <section className="mrep-section mrep-keep" aria-label="تعهدات ۳۰ روز آینده">
          <SectionTitle
            icon="calendar"
            tone={report.upcomingReport.hasFreeBalanceWarning ? "#be123c" : "#0f8a7c"}
            title="تعهدات ۳۰ روز آینده و موجودی آزاد بانکی"
            countLabel={`${faCount(report.upcomingReport.next30DaysCount)} تعهد`}
          />
          <div className="mrep-comp-grid">
            <div className="mrep-comp-card">
              <span>موجودی واقعی بانک</span>
              <b className="num money-nowrap">{toman(report.upcomingReport.realBankBalanceToman)}</b>
              <small>چک‌های در جریان: <span className="num">{toman(report.upcomingReport.pendingIssuedChequesToman)}</span></small>
            </div>
            <div className="mrep-comp-card">
              <span>موجودی آزاد بانکی</span>
              <b className="num money-nowrap" data-tone={D(report.upcomingReport.freeBankBalanceToman).gte(0) ? "pos" : "neg"}>
                {toman(report.upcomingReport.freeBankBalanceToman)}
              </b>
              <small>پس از کسر چک‌های صادرشده</small>
            </div>
            <div className="mrep-comp-card">
              <span>تعهدات ۳۰ روز آینده</span>
              <b className="num money-nowrap">{toman(report.upcomingReport.next30DaysObligationsToman)}</b>
              <small>{faCount(report.upcomingReport.next30DaysCount)} سررسید نزدیک</small>
            </div>
            {report.upcomingReport.hasFreeBalanceWarning && (
              <div className="mrep-comp-card" data-tone="neg">
                <span>کسری پوشش ۳۰ روز آینده</span>
                <b className="num money-nowrap" data-tone="neg">{toman(report.upcomingReport.freeBalanceShortfallToman)}</b>
                <small>نیاز به تأمین نقدینگی</small>
              </div>
            )}
          </div>
          {report.upcomingReport.items.length > 0 && (
            <ul className="mrep-simple-list">
              {report.upcomingReport.items.slice(0, 8).map((item) => {
                const logoPath = resolveCreditLogo(item.title);
                return (
                  <li key={item.id}>
                    <span className="mrep-simple-id">
                      {logoPath ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={logoPath}
                          alt=""
                          width={26}
                          height={26}
                          loading="eager"
                          className="mrep-credit-logo"
                        />
                      ) : (
                        <ReceiptAccountLogo accountName={item.title} size={26} />
                      )}
                      <span className="mrep-simple-title">{item.title}</span>
                    </span>
                    <span className="mrep-simple-date num">{formatJalaliIso(item.dueDate)}</span>
                    <b className="num money-nowrap">{toman(item.amountToman)}</b>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* ── Active Recurring Payments, Subscriptions & Installments ── */}
      {((report.recurringReport && report.recurringReport.topItems.length > 0) || report.subscriptionReport) && (
        <section className="mrep-section mrep-keep" aria-label="پرداخت‌های دوره‌ای و اشتراک‌ها">
          <SectionTitle
            icon="refresh"
            tone="#2d64b3"
            title="پرداخت‌های دوره‌ای، اشتراک‌ها و اقساط فعال"
            countLabel={
              report.recurringReport
                ? `${faCount(report.recurringReport.subscriptionsCount + report.recurringReport.installmentsCount + report.recurringReport.premiumsCount)} مورد`
                : report.subscriptionReport
                  ? `${faCount(report.subscriptionReport.paymentCount)} پرداخت`
                  : undefined
            }
          />
          {report.recurringReport && (
            <div className="mrep-eng-summary">
              <span>بار ماهانه تقریبی: <b className="num">{toman(report.recurringReport.monthlyTotalToman)}</b></span>
              <span>برآورد ۱۲ ماه آینده: <b className="num">{toman(report.recurringReport.next12Toman)}</b></span>
              <span>اشتراک: <b className="num">{faCount(report.recurringReport.subscriptionsCount)}</b> · قسط: <b className="num">{faCount(report.recurringReport.installmentsCount)}</b> · بیمه: <b className="num">{faCount(report.recurringReport.premiumsCount)}</b></span>
            </div>
          )}
          {report.subscriptionReport && (
            <div className="mrep-eng-summary" style={report.recurringReport ? { marginTop: 8 } : undefined}>
              <span>
                پرداختی اشتراک‌های دوره:{" "}
                <b className="num money-nowrap">{toman(report.subscriptionReport.periodTotalToman)}</b>
                {report.subscriptionReport.paymentCount > 0 && (
                  <> (<span className="num">{faCount(report.subscriptionReport.paymentCount)}</span> پرداخت)</>
                )}
              </span>
              <span>
                جمع ۱۲ ماهه اشتراک‌ها:{" "}
                <b className="num money-nowrap">{toman(report.subscriptionReport.annualTotalToman)}</b>
              </span>
            </div>
          )}
          {report.subscriptionReport && report.subscriptionReport.topServices.length > 0 && (
            <div className="mrep-leaves" style={{ marginTop: 8, marginBottom: report.recurringReport?.topItems.length ? 8 : 0 }}>
              {report.subscriptionReport.topServices.slice(0, 6).map((svc) => (
                <span key={svc.name} className="mrep-leaf-pill">
                  <span>
                    {svc.name} <small className="num">({faCount(svc.count)})</small>
                  </span>
                  <b className="money-nowrap">{toman(svc.totalToman)}</b>
                </span>
              ))}
            </div>
          )}
          {report.recurringReport && report.recurringReport.topItems.length > 0 && (
            <ul className="mrep-simple-list">
              {report.recurringReport.topItems.map((item, idx) => (
                <li key={`${item.label}-${idx}`}>
                  <span className="mrep-simple-title">{item.label}</span>
                  <span className="mrep-simple-cat">{item.category}</span>
                  <b className="num money-nowrap">{toman(item.monthlyToman)}<small> /ماه</small></b>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Transactions Table */}
      {viewMode === "full" && (
      <section className="mrep-section">
        <SectionTitle
          icon="ledger"
          tone="#3b5998"
          title="همهٔ تراکنش‌ها"
          countLabel={`${faCount(displayRows.length)} تراکنش`}
        />
        <ul className="mrep-tx-mobile-list">
          {displayRows.map((row) => {
            const tone = rowTone(row);
            const bankName = row.accountName ? plainAccountName(row.accountName) : null;
            const j = toJalali(row.entryDate);
            const descText = formatReportTxDescription(row.description);
            const typeText = row.nonCash
              ? "غیرنقدی"
              : row.isPlannedPurchase
                ? `خرید بودجه‌ای${row.fundingLabel ? ` · ${row.fundingLabel}` : ""}`
                : row.typeLabel;
            return (
              <li key={row.id} className="mrep-tx-mcard" data-tone={tone}>
                <div className="mrep-tx-mbody">
                  <span className="mrep-tx-mdesc">{descText}</span>
                  <div className="mrep-tx-mmeta">
                    <span className="mrep-tx-mdate num">{toFaDigits(`${row.day} ${JALALI_MONTHS[j.m - 1]}`)}</span>
                    <span className="mrep-type" data-tone={tone} data-type={row.type}>
                      {typeText}
                    </span>
                  </div>
                </div>
                <div className="mrep-tx-mend">
                  <span className="mrep-tx-mbank" title={bankName ?? descText}>
                    <ReportTxLogo row={row} bankName={bankName} size={24} />
                  </span>
                  <div className="mrep-tx-mamt-wrap">
                    <span className="mrep-tx-mamt num money-nowrap" data-sign={row.sign}>
                      {row.toman ? signedTomanWithSign(row.sign, row.toman, row.approx) : (row.qtyLabel ?? <span className="mrep-muted">—</span>)}
                    </span>
                    {row.toman && row.qtyLabel && <small className="mrep-tx-mqty num">{row.qtyLabel}</small>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <table className="mrep-table mrep-tx-desktop-table">
          <thead>
            <tr>
              <th scope="col">تاریخ</th>
              <th scope="col">شرح</th>
              <th scope="col">حساب</th>
              <th scope="col" className="mrep-amount">
                مبلغ
              </th>
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row) => {
              const tone = rowTone(row);
              const bankName = row.accountName ? plainAccountName(row.accountName) : null;
              const j = toJalali(row.entryDate);
                const descText = formatReportTxDescription(row.description);
              const typeText = row.nonCash
                ? "غیرنقدی"
                : row.isPlannedPurchase
                  ? `خرید بودجه‌ای${row.fundingLabel ? ` · ${row.fundingLabel}` : ""}`
                  : row.typeLabel;
              return (
                <tr key={row.id}>
                  <td className="num">{toFaDigits(`${row.day} ${JALALI_MONTHS[j.m - 1]}`)}</td>
                  <td>
                    <div className="mrep-row-main">
                      <span className="mrep-row-desc">{descText}</span>
                    </div>
                    <div className="mrep-row-badges">
                      <span className="mrep-type" data-tone={tone} data-type={row.type}>
                        {typeText}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="mrep-tbl-acct">
                      <span title={bankName ?? descText} className="mrep-tbl-bank-logo">
                        <ReportTxLogo row={row} bankName={bankName} size={25} />
                      </span>
                      <span>{bankName ?? "—"}</span>
                    </span>
                  </td>
                  <td className="mrep-amount num money-nowrap">
                    {row.toman ? (
                      <span data-sign={row.sign}>
                        {signedTomanWithSign(row.sign, row.toman, row.approx)}
                      </span>
                    ) : row.qtyLabel ? (
                      <span>{row.qtyLabel}</span>
                    ) : (
                      <span className="mrep-muted">—</span>
                    )}
                    {row.toman && row.qtyLabel && (
                      <small className="mrep-tbl-sub num">{row.qtyLabel}</small>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      )}

      <footer className="mrep-foot mrep-keep">
        <p>مبلغ‌ها به تومان است و همان رقمی است که هنگام ثبت ذخیره شده؛ تغییر نرخ دلار آن‌ها را عوض نمی‌کند.</p>
        <p>انتقال بین حساب‌ها و خرید و فروش دارایی در فهرست آمده‌اند ولی جزو درآمد یا هزینه نیستند.</p>
      </footer>
    </article>
  );
}
