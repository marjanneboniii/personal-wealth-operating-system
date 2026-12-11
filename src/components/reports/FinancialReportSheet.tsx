import type { CSSProperties } from "react";
import BrandMark from "@/components/layout/BrandMark";
import AssetLogo from "@/components/ui/AssetLogo";
import Icon, { type IconName } from "@/components/ui/Icon";
import ReceiptAccountLogo from "@/components/transactions/ReceiptAccountLogo";
import { TxReviewExpenseLogo, TxReviewIncomeLogo } from "@/components/forms/TransactionReviewLogos";
import type { CategoryShare, ReportRow } from "@/features/ledger/monthlyReport";
import type { PeriodFinancialReport } from "@/features/ledger/periodReport";
import { D } from "@/domain/decimal";
import {
  faCount,
  formatJalaliIso,
  formatMoney,
  formatPct,
  formatSignedMoney,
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

function rowTone(row: ReportRow): "income" | "expense" | "planned" | "debt" | "transfer" | "noncash" | "asset" {
  if (row.nonCash) return "noncash";
  if (row.isPlannedPurchase) return "planned";
  if (row.type === "income") return "income";
  if (row.type === "expense") return "expense";
  if (row.type === "debt_repayment" || row.type === "installment") return "debt";
  if (row.type === "transfer" || row.type === "fx") return "transfer";
  return "asset";
}

function SectionTitle({ icon, tone, title, count }: { icon: IconName; tone: string; title: string; count?: number }) {
  return (
    <h2 style={{ "--sec-tone": tone } as CSSProperties}>
      <span className="mrep-sec-icon" aria-hidden="true">
        <Icon name={icon} size={15} />
      </span>
      <span className="mrep-sec-text">{title}</span>
      {count != null && <span className="mrep-sec-count num">{faCount(count)}</span>}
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
          <li key={g.name} style={{ "--c": color } as CSSProperties}>
            <div className="mrep-share-row">
              <span className="mrep-share-name">
                {kind === "expense" ? (
                  <TxReviewExpenseLogo groupCode={g.code} categoryName={g.name} size={24} />
                ) : (
                  <TxReviewIncomeLogo categoryCode={g.code} categoryName={g.name} size={24} />
                )}
                <b>{g.name}</b>
              </span>
              <span className="mrep-share-right">
                <span className="mrep-pct num">{formatPct(pct, 0)}</span>
                <span className="money-nowrap">{toman(g.toman)}</span>
              </span>
            </div>
            <div className="mrep-bar" aria-hidden="true">
              <i style={{ width: `${Math.min(100, Math.max(2, g.share * 100))}%` }} />
            </div>
            {leaves && g.leaves.length > 0 && (
              <div className="mrep-leaves">
                {g.leaves.slice(0, 4).map((l) => (
                  <span key={l.name} className="mrep-leaf">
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
  accumulation: { text: "انباشت خالص", tone: "pos" },
  "pass-through": { text: "عبوری / واسط", tone: "info" },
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
    icon: "activity" as IconName,
    desc: "مخارج جاری در این بازه نوسان جهت‌دار محسوسی نداشته است.",
  },
  insufficient: {
    label: "داده تک‌دوره‌ای",
    tone: "info",
    icon: "calendar" as IconName,
    desc: "برای سنجش شیب روند، بازه‌های سه‌ماهه تا یک‌ساله را مقایسه کنید.",
  },
};

export default function FinancialReportSheet({
  report,
  issuedDateIso,
  sheetId = "monthly-report-sheet",
}: {
  report: PeriodFinancialReport;
  issuedDateIso: string;
  sheetId?: string;
}) {
  const r = report.aggregate;
  const isMultiMonth = report.periodMonths > 1;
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

  // For multi-month reports, list up to 35 most impactful transactions to keep PDF crisp & fast
  const displayRows = isMultiMonth ? r.rows.slice(0, 35) : r.rows;

  return (
    <article className="mrep" id={sheetId} aria-label={`${report.periodLabel} ${titleLabel}`}>
      <header className="mrep-head">
        <div className="mrep-brand">
          <BrandMark size={38} framed />
          <div className="mrep-brand-copy">
            <span>توازن</span>
            <small>گزارش رسمی و مهندسی مالی</small>
          </div>
        </div>
        <div className="mrep-heading">
          <span className="mrep-kicker">{report.periodLabel}</span>
          <h1>{titleLabel}</h1>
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

      {/* Primary KPIs */}
      <section className="mrep-kpis" aria-label="خلاصهٔ اعداد دوره">
        <div className="mrep-kpi" data-tone="pos">
          <div className="mrep-kpi-top">
            <span className="mrep-kpi-icon" aria-hidden="true">
              <Icon name="trend-up" size={14} />
            </span>
            <span>درآمد</span>
          </div>
          <b className="mrep-kpi-val num money-nowrap">{toman(r.income)}</b>
          <small>{faCount(r.incomeCount)} تراکنش</small>
        </div>

        <div className="mrep-kpi" data-tone="neg">
          <div className="mrep-kpi-top">
            <span className="mrep-kpi-icon" aria-hidden="true">
              <Icon name="trend-down" size={14} />
            </span>
            <span>هزینه جاری</span>
          </div>
          <b className="mrep-kpi-val num money-nowrap">{toman(r.expense)}</b>
          <small>
            {faCount(r.expenseCount)} تراکنش
            {isMultiMonth ? ` · میانگین ماهانه ${toman(traj.avgMonthlyExpense)}` : ""}
          </small>
        </div>

        <div className="mrep-kpi" data-tone={isBalanced ? "pos" : "neg"}>
          <div className="mrep-kpi-top">
            <span className="mrep-kpi-icon" aria-hidden="true">
              <Icon name="scale" size={14} />
            </span>
            <span>مانده جاری</span>
          </div>
          <b className="mrep-kpi-val num money-nowrap">{signedToman(r.net)}</b>
          <small>{isBalanced ? "مازاد بر هزینه" : "بیش از درآمد خرج شده"}</small>
        </div>

        <div className="mrep-kpi" data-tone="info">
          <div className="mrep-kpi-top">
            <span className="mrep-kpi-icon" aria-hidden="true">
              <Icon name="pie" size={14} />
            </span>
            <span>نرخ پس‌انداز</span>
          </div>
          <b className="mrep-kpi-val num">{r.savingsRate == null ? "—" : formatPct(r.savingsRate * 100, 0)}</b>
          <small>میانگین روزانه: {toman(traj.avgDailyExpense)}</small>
        </div>
      </section>

      {totalInOut.gt(0) && (
        <section className="mrep-ratio mrep-keep" aria-label="نسبت درآمد و هزینه">
          <div className="mrep-ratio-head">
            <span>تناسب جریان نقدی</span>
            <div className="mrep-ratio-legend">
              <span data-tone="pos">
                <i /> پوشش با درآمد ({formatPct(incomePct, 0)})
              </span>
              <span data-tone="neg">
                <i /> کسری دوره ({formatPct(expensePct, 0)})
              </span>
            </div>
          </div>
          <div className="mrep-ratio-track" aria-hidden="true">
            <i style={{ width: `${incomePct}%` }} data-tone="pos" />
            <i style={{ width: `${expensePct}%` }} data-tone="neg" />
          </div>
        </section>
      )}

      {(D(r.plannedPurchase).gt(0) || D(r.debtPaid).gt(0) || D(r.nonCash).gt(0)) && (
        <div className="mrep-context mrep-keep">
          {D(r.plannedPurchase).gt(0) && (
            <span className="mrep-context-pill" data-tone="planned">
              <i /> خریدهای کلان و بودجه‌بندی‌شده: <b className="money-nowrap">{toman(r.plannedPurchase)}</b> (جدا از هزینه جاری)
            </span>
          )}
          {D(r.debtPaid).gt(0) && (
            <span className="mrep-context-pill" data-tone="debt">
              <i /> بازپرداخت بدهی و اقساط: <b className="money-nowrap">{toman(r.debtPaid)}</b> (خروج پول، جزو هزینه نیست)
            </span>
          )}
          {D(r.nonCash).gt(0) && (
            <span className="mrep-context-pill" data-tone="noncash">
              <i /> استهلاک و غیرنقدی: <b className="money-nowrap">{toman(r.nonCash)}</b>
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
            count={report.periodMonths}
          />
          <div className="mrep-eng-card" data-tone={trajMeta.tone}>
            <div className="mrep-eng-head">
              <div>
                <span className="mrep-traj-badge" data-tone={trajMeta.tone}>
                  <Icon name={trajMeta.icon} size={13} />
                  {trajMeta.label}
                  {traj.halfShiftPct !== null && (
                    <b className="num">
                      {" "}
                      ({traj.halfShiftPct > 0 ? "+" : ""}
                      {formatPct(traj.halfShiftPct, 1)})
                    </b>
                  )}
                </span>
                <p className="mrep-eng-desc">{trajMeta.desc}</p>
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

            {/* Monthly Expense Trajectory Bars */}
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
                      <span className="mrep-traj-amt num">
                        {D(pt.expense).gt(0) ? toman(pt.expense).replace(" تومان", "") : "۰"}
                      </span>
                      <div className="mrep-traj-track">
                        <i
                          style={{ height: `${Math.round(ratio * 100)}%` }}
                          data-tone={deltaUp ? "neg" : deltaDown ? "pos" : "info"}
                        />
                      </div>
                      <small className="mrep-traj-lbl">{pt.shortLabel}</small>
                      {pt.expenseDeltaPct !== null && (
                        <em className="mrep-traj-delta num" data-tone={deltaUp ? "neg" : deltaDown ? "pos" : "flat"}>
                          {pt.expenseDeltaPct > 0 ? "+" : ""}
                          {formatPct(pt.expenseDeltaPct, 0)}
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
                            <em className="num">+{formatPct(c.deltaPct ?? 0, 0)}</em>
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
                            <em className="num">{formatPct(c.deltaPct ?? 0, 0)}</em>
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

      {/* ── Deep Financial Engineering of Bank Accounts ── */}
      {bankEng.accounts.length > 0 && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon="bank"
            tone="#0f889e"
            title="مهندسی مالی و گردش حساب‌های بانکی"
            count={bankEng.accounts.length}
          />
          <div className="mrep-eng-summary">
            <span>
              کل ورودی: <b className="num text-[#0f8a7c]">{toman(bankEng.totalInflow)}</b>
            </span>
            <span>
              کل خروجی: <b className="num text-[#be123c]">{toman(bankEng.totalOutflow)}</b>
            </span>
            <span>
              تمرکز خروجی (HHI): <b className="num">{formatPct(bankEng.concentrationPct, 0)}</b>
              {bankEng.topOutflowBank ? ` (${bankEng.topOutflowBank})` : ""}
            </span>
          </div>

          <ul className="mrep-acct-grid">
            {bankEng.accounts.map((acct) => {
              const name = plainAccountName(acct.name);
              const roleMeta = ROLE_LABELS[acct.role];
              return (
                <li key={acct.name} className="mrep-acct-card">
                  <div className="mrep-acct-head">
                    <ReceiptAccountLogo accountName={name} size={28} />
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
                      <span data-tone="pos">
                        ورودی <b className="money-nowrap">{toman(acct.inflow)}</b>
                      </span>
                    )}
                    {D(acct.outflow).gt(0) && (
                      <span data-tone="neg">
                        خروجی <b className="money-nowrap">{toman(acct.outflow)}</b>
                      </span>
                    )}
                    <span data-tone={D(acct.net).gte(0) ? "pos" : "neg"}>
                      خالص <b className="money-nowrap">{signedToman(acct.net)}</b>
                    </span>
                  </div>
                  {isMultiMonth && acct.monthly.some((m) => D(m.inflow).gt(0) || D(m.outflow).gt(0)) && (
                    <div className="mrep-acct-monthly">
                      {acct.monthly
                        .filter((m) => D(m.inflow).gt(0) || D(m.outflow).gt(0))
                        .slice(-4)
                        .map((m) => (
                          <span key={m.monthKey} className="mrep-acct-mchip">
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
      {(stEng.items.length > 0 || stEng.paths.length > 0) && (
        <section className="mrep-section mrep-keep">
          <SectionTitle
            icon="coins"
            tone="#0f889e"
            title={isMultiMonth ? "مهندسی مالی استیبل‌کوین‌ها (ماهانه و تجمیعی)" : "تأمین نقدینگی و تبدیل دارایی‌ها به تومان"}
            count={stEng.items.length || stEng.paths.length}
          />
          <div className="mrep-stable-card">
            <div className="mrep-stable-head">
              <b>خلاصه تبدیل استیبل‌کوین و دارایی‌های ارزی</b>
              <span className="mrep-stable-total">
                خالص واریز به بانک: <b className="money-nowrap">{toman(stEng.totalBankNetToman)}</b>
              </span>
            </div>

            <div className="mrep-eng-summary">
              {stEng.weightedAvgUsdRate && (
                <span>
                  نرخ میانگین موزون فروش: <b className="num">{toman(stEng.weightedAvgUsdRate)}</b>
                </span>
              )}
              {stEng.fundingDependencyPct !== null && (
                <span>
                  سهم تأمین نقدینگی از استیبل‌کوین: <b className="num">{formatPct(stEng.fundingDependencyPct, 1)}</b>
                </span>
              )}
              {stEng.feeRatioPct !== null && (
                <span>
                  کارمزد انتقال ({toman(stEng.totalTransferFeeToman)}):{" "}
                  <b className="num">{formatPct(stEng.feeRatioPct, 2)}</b>
                </span>
              )}
            </div>

            {stEng.items.length > 0 && (
              <div className="mrep-stable-chips">
                {stEng.items.map((item) => (
                  <div key={item.symbol} className="mrep-stable-chip">
                    <AssetLogo
                      symbol={item.symbol}
                      name={item.persianName}
                      logoUrl={item.logoUrl}
                      assetType="crypto"
                      size={26}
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

            {isMultiMonth && stEng.byMonth.some((m) => D(m.soldToman).gt(0)) && (
              <div className="mrep-st-table-wrap">
                <table className="mrep-st-table">
                  <thead>
                    <tr>
                      <th>ماه</th>
                      <th>فروش در صرافی</th>
                      <th>کارمزد انتقال</th>
                      <th>خالص واریز بانکی</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stEng.byMonth
                      .filter((m) => D(m.soldToman).gt(0))
                      .map((m) => (
                        <tr key={m.monthKey}>
                          <td>{m.monthLabel}</td>
                          <td className="num">{toman(m.soldToman)}</td>
                          <td className="num">{toman(m.transferFeeToman)}</td>
                          <td className="num text-[#0f8a7c] font-bold">{toman(m.bankNetToman)}</td>
                        </tr>
                      ))}
                    <tr className="mrep-st-total">
                      <td>تجمیع {report.periodLabel}</td>
                      <td className="num">{toman(stEng.totalTomanOut)}</td>
                      <td className="num">{toman(stEng.totalTransferFeeToman)}</td>
                      <td className="num text-[#0f8a7c]">{toman(stEng.totalBankNetToman)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {stEng.paths.length > 0 && (
              <ul className="mrep-stable-paths">
                {stEng.paths.map((p, idx) => (
                  <li key={`${p.symbol}-${p.sourceAccount}-${idx}`} className="mrep-stable-path">
                    <span className="mrep-stable-route">
                      <span className="mrep-stable-node">
                        <AssetLogo
                          symbol={p.symbol}
                          name={p.persianName}
                          logoUrl={p.logoUrl}
                          assetType="crypto"
                          size={18}
                        />
                        <span>
                          <span className="num">{toFaDigits(p.qty)}</span> {p.persianName}
                        </span>
                      </span>
                      <Icon name="chevron-left" size={12} className="mrep-stable-arrow" />
                      <span className="mrep-stable-node">
                        <ReceiptAccountLogo accountName={p.intermediateAccount} symbol="IRT" size={18} />
                        <span>{p.intermediateAccount}</span>
                      </span>
                      {p.destinationBank && (
                        <>
                          <Icon name="chevron-left" size={12} className="mrep-stable-arrow" />
                          <span className="mrep-stable-node">
                            <ReceiptAccountLogo accountName={p.destinationBank} size={18} />
                            <span>{p.destinationBank}</span>
                          </span>
                        </>
                      )}
                    </span>
                    <span className="mrep-stable-path-amt-wrap">
                      <b className="mrep-stable-path-amt money-nowrap">
                        {toman(p.netBankToman ?? p.toman)}
                      </b>
                      {p.netBankToman && D(p.transferFeeToman).gt(0) && (
                        <small className="mrep-stable-path-sub">
                          در صرافی {toman(p.toman)} · کارمزد انتقال {toman(p.transferFeeToman)}
                        </small>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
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
            count={
              r.creditSummary.disbursedItems.length +
              r.creditSummary.bnplItems.length +
              r.creditSummary.repaymentItems.length
            }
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
                    {group.items.map((item) => (
                      <div
                        key={`${group.key}-${item.providerName}-${item.sourceAccount ?? ""}`}
                        className="mrep-credit-chip"
                        data-kind={group.key}
                      >
                        {item.logoPath ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.logoPath} alt="" width={22} height={22} className="mrep-credit-logo" />
                        ) : (
                          <ReceiptAccountLogo accountName={item.providerName} size={22} />
                        )}
                        <div className="mrep-credit-chip-info">
                          <b>{item.providerName}</b>
                          <small className="money-nowrap">
                            {toman(item.toman)}
                            {item.count > 1 ? ` · ${faCount(item.count)}` : ""}
                          </small>
                          {item.sourceAccount && (
                            <span className="mrep-credit-source">
                              <ReceiptAccountLogo accountName={item.sourceAccount} size={14} />
                              <span>از {item.sourceAccount}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Planned Purchases */}
      {r.plannedPurchases.length > 0 && (
        <section className="mrep-section mrep-keep">
          <SectionTitle icon="target" tone="#b87a1a" title="خریدهای کلان و بودجه‌بندی‌شده" count={r.plannedPurchases.length} />
          <ol className="mrep-top">
            {r.plannedPurchases.map((row, idx) => (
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
                    {row.fundingLabel && <span className="mrep-planned-badge">{row.fundingLabel}</span>}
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
          <SectionTitle icon="pie" tone="#2d64b3" title="هزینه‌های جاری به تفکیک گروه" count={r.expenseByGroup.length} />
          <Shares items={r.expenseByGroup} leaves palette={EXPENSE_PALETTE} kind="expense" />
        </section>
      )}

      {/* Daily Trend for 1-Month Report */}
      {!isMultiMonth && peak.gt(0) && (
        <section className="mrep-section mrep-keep">
          <SectionTitle icon="trend-up" tone="#0f889e" title="روند هزینهٔ روزانه" />
          <div className="mrep-days-card">
            <div className="mrep-days-summary">
              <span>
                در <b className="num">{faCount(activeDays)}</b> روز از <b className="num">{faCount(r.dailyExpense.length)}</b> روز خرج داشته‌اید · اوج هزینه روزانه:{" "}
                <b className="money-nowrap text-[#be123c]">{toman(peak.toFixed(0))}</b>
              </span>
              <span className="mrep-avg-pill">
                <i /> میانگین روزانه: <b className="money-nowrap">{toman(avgDaily.toFixed(0))}</b>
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
            <SectionTitle icon="trend-up" tone="#0f8a7c" title="منابع درآمد" count={r.incomeByCategory.length} />
            <Shares items={r.incomeByCategory} leaves={false} palette={INCOME_PALETTE} kind="income" />
          </section>
        )}
        {r.topExpenses.length > 0 && (
          <section className="mrep-section mrep-keep">
            <SectionTitle icon="receipt" tone="#be123c" title="بزرگ‌ترین هزینه‌های جاری" count={r.topExpenses.length} />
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
                      {row.category && ` · ${row.category}`}
                    </small>
                  </span>
                  <span className="money-nowrap mrep-top-amt">{toman(row.toman!)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      {/* Transactions Table */}
      <section className="mrep-section">
        <SectionTitle
          icon="ledger"
          tone="#3b5998"
          title={isMultiMonth ? `تراکنش‌های اخیر دوره (${faCount(displayRows.length)} از ${faCount(r.rows.length)})` : "همهٔ تراکنش‌ها"}
          count={r.rows.length}
        />
        <table className="mrep-table">
          <thead>
            <tr>
              <th scope="col">تاریخ</th>
              <th scope="col">شرح</th>
              <th scope="col">دسته / مسیر</th>
              <th scope="col" className="mrep-amount">
                مبلغ
              </th>
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row) => {
              const tone = rowTone(row);
              const categoryOrFlow = row.category ?? row.flow ?? "—";
              const j = toJalali(row.entryDate);
              return (
                <tr key={row.id}>
                  <td className="num">{toFaDigits(`${row.day} ${JALALI_MONTHS[j.m - 1]}`)}</td>
                  <td>
                    <span className="mrep-row-desc">{row.description}</span>
                    <div className="mrep-row-badges">
                      <span className="mrep-type" data-tone={tone} data-type={row.type}>
                        {row.nonCash
                          ? "غیرنقدی"
                          : row.isPlannedPurchase
                            ? `خرید بودجه‌ای${row.fundingLabel ? ` · ${row.fundingLabel}` : ""}`
                            : row.typeLabel}
                      </span>
                      {row.creditProvider && (
                        <span className="mrep-type" data-tone="credit">
                          اعتباری · {row.creditProvider}
                        </span>
                      )}
                      {categoryOrFlow !== "—" && <span className="mrep-cat-mobile">{categoryOrFlow}</span>}
                    </div>
                  </td>
                  <td>{categoryOrFlow}</td>
                  <td className="mrep-amount num money-nowrap">
                    {row.toman ? (
                      <span data-sign={row.sign}>
                        {row.approx ? "≈ " : ""}
                        {row.sign > 0 ? "+" : row.sign < 0 ? "−" : ""}
                        {toman(row.toman)}
                      </span>
                    ) : (
                      <span className="mrep-muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <footer className="mrep-foot mrep-keep">
        <p>مبلغ‌ها به تومان است و همان رقمی است که هنگام ثبت ذخیره شده؛ تغییر نرخ دلار آن‌ها را عوض نمی‌کند.</p>
        <p>انتقال بین حساب‌ها و خرید و فروش دارایی در فهرست آمده‌اند ولی جزو درآمد یا هزینه نیستند.</p>
      </footer>
    </article>
  );
}
