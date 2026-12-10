import Link from "next/link";
import type { CSSProperties } from "react";
import { ensureAuth } from "@/lib/authGuard";
import { getTransactions } from "@/features/ledger/queries";
import {
  buildMonthlyReport,
  parseReportMonth,
  reportMonthKey,
  reportMonthRange,
  shiftReportMonth,
  type CategoryShare,
  type ReportMonth,
  type ReportRow,
} from "@/features/ledger/monthlyReport";
import BrandMark from "@/components/layout/BrandMark";
import Icon, { type IconName } from "@/components/ui/Icon";
import AssetLogo from "@/components/ui/AssetLogo";
import FormattedMoney from "@/components/ui/FormattedMoney";
import ReportPrint from "@/components/transactions/ReportPrint";
import ReceiptAccountLogo from "@/components/transactions/ReceiptAccountLogo";
import { TxReviewExpenseLogo, TxReviewIncomeLogo } from "@/components/forms/TransactionReviewLogos";
import { D } from "@/domain/decimal";
import { JALALI_MONTHS, faCount, formatJalaliIso, formatMoney, formatMoneyWithSign, formatPct, formatQty, toFaDigits, toJalali, todayIso } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** getTransactions caps a page at 500 — far above a household month; hitting it is said out loud. */
const ROW_CAP = 500;
/** Sub-categories shown under each expense group. */
const LEAVES_PER_GROUP = 3;

/** Kashi 2.0 vibrant print-friendly palette (no purple). */
const EXPENSE_PALETTE = [
  "#2d64b3", // cobalt
  "#0f8a7c", // emerald-teal
  "#b87a1a", // amber-gold
  "#be123c", // rose-crimson
  "#0f889e", // cyan-teal
  "#0284c7", // sky-blue
  "#059669", // emerald
  "#3b5998", // slate-blue
];

const INCOME_PALETTE = [
  "#0f8a7c", // emerald-teal
  "#059669", // emerald
  "#0f889e", // cyan-teal
  "#2d64b3", // cobalt
  "#0284c7", // sky-blue
];

function monthOf(sp: Record<string, string | string[] | undefined>): ReportMonth {
  const parsed = parseReportMonth(typeof sp.month === "string" ? sp.month : null);
  if (parsed) return parsed;
  const { y, m } = toJalali(todayIso());
  return { y, m };
}

const monthName = ({ y, m }: ReportMonth) => toFaDigits(`${JALALI_MONTHS[m - 1]} ${y}`);

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }) {
  // The title is the PDF's file name in «Save as PDF».
  return { title: `گزارش ماهانه ${monthName(monthOf(await searchParams))}` };
}

const toman = (value: string) => <FormattedMoney value={formatMoney(value, "IRT")} />;

function SectionTitle({ icon, tone, title, count }: { icon: IconName; tone: string; title: string; count?: number }) {
  return (
    <h2 style={{ "--sec-tone": tone } as CSSProperties}>
      <span className="mrep-sec-icon" aria-hidden="true">
        <Icon name={icon} size={15} />
      </span>
      <span className="mrep-sec-text">{title}</span>
      {count != null && <span className="mrep-sec-count num">{toFaDigits(String(count))}</span>}
    </h2>
  );
}

function Shares({
  items,
  leaves,
  palette,
  kind,
}: {
  items: CategoryShare[];
  leaves: boolean;
  palette: string[];
  kind: "expense" | "income";
}) {
  return (
    <ol className="mrep-shares">
      {items.map((g, idx) => {
        const tone = palette[idx % palette.length];
        return (
          <li key={g.name} style={{ "--share-tone": tone } as CSSProperties}>
            <div className="mrep-share">
              <span className="mrep-share-name">
                {kind === "expense" ? (
                  <TxReviewExpenseLogo groupCode={g.code} categoryName={g.name} size={24} />
                ) : (
                  <TxReviewIncomeLogo categoryCode={g.code} categoryName={g.name} size={24} />
                )}
                <span className="mrep-share-label">{g.name}</span>
              </span>
              <span className="mrep-share-pct num" dir="ltr">
                {formatPct(g.share * 100, 0)}
              </span>
              <span className="mrep-share-amount money-nowrap">{toman(g.toman)}</span>
              <span className="mrep-bar" aria-hidden="true">
                <span style={{ inlineSize: `${Math.max(g.share * 100, 1.5)}%` }} />
              </span>
            </div>
            {leaves && g.leaves.length > 0 && (
              <div className="mrep-leaves">
                {g.leaves.slice(0, LEAVES_PER_GROUP).map((l) => (
                  <span key={l.name} className="mrep-leaf-pill">
                    <span>{l.name}</span>
                    <b className="money-nowrap">{toman(l.toman)}</b>
                  </span>
                ))}
                {g.leaves.length > LEAVES_PER_GROUP && (
                  <span className="mrep-leaf-more">+{faCount(g.leaves.length - LEAVES_PER_GROUP)} مورد دیگر</span>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}


function Amount({ row }: { row: ReportRow }) {
  if (!row.toman) return <span className="mrep-muted">—</span>;
  const sign = row.sign > 0 ? "+" : row.sign < 0 ? "−" : "";
  const prefix = row.approx ? "≈ " : "";
  return (
    <span className="money-nowrap" data-sign={row.sign}>
      <FormattedMoney value={formatMoneyWithSign(sign, row.toman, "IRT", prefix)} />
    </span>
  );
}

function rowTone(row: ReportRow): string {
  if (row.nonCash) return "noncash";
  if (row.isPlannedPurchase) return "planned";
  if (row.type === "income") return "income";
  if (row.type === "expense") return "expense";
  if (row.type === "debt_payment" || row.type === "debt_repayment") return "debt";
  if (row.type === "transfer" || row.type === "fx_convert") return "transfer";
  return "asset";
}

/**
 * «گزارش ماهانه» — one Jalali month of transactions as an A4 sheet: the
 * month's income, spending and what was left, where the money went by group,
 * the daily rhythm of spending, the largest costs, and every transaction.
 * «دانلود PDF» prints the sheet alone; on screen it is the same sheet.
 */
export default async function MonthlyReportPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id ?? undefined;
  const month = monthOf(await searchParams);
  const { from, to, days } = reportMonthRange(month);
  const current = toJalali(todayIso());
  const atLatest = month.y * 12 + month.m >= current.y * 12 + current.m;

  const [txs, fx] = await Promise.all([
    getTransactions({ from, to, sort: "old", limit: ROW_CAP, userId }),
    getLatestUsdIrtRate(),
  ]);
  const rate = fx.rate && D(fx.rate).gt(0) ? String(fx.rate) : null;
  const r = buildMonthlyReport(txs, month, rate);

  const prev = shiftReportMonth(month, -1);
  const next = shiftReportMonth(month, 1);
  const peak = r.dailyExpense.reduce((max, v) => (D(v).gt(max) ? v : max), "0");
  const peakDayIndex = D(peak).gt(0) ? r.dailyExpense.findIndex((v) => D(v).gte(peak)) : -1;
  const activeDays = r.dailyExpense.filter((v) => D(v).gt(0)).length;
  const avgDaily = D(r.expense).div(days).toFixed(0);
  const avgRatio = D(peak).gt(0) ? Math.min(1, Number(D(avgDaily).div(peak).toFixed(3))) : 0;

  const netDec = D(r.net);
  const netTone = netDec.isNegative() ? "neg" : "pos";
  const balanceStatus =
    D(r.income).isZero() && D(r.expense).isZero()
      ? { label: "بدون گردش", tone: "neutral" }
      : netDec.gt(0)
        ? {
            label: r.savingsRate != null ? `تراز مثبت · ${formatPct(r.savingsRate * 100, 0)} پس‌انداز` : "تراز مثبت",
            tone: "pos",
          }
        : netDec.lt(0)
          ? { label: "تراز منفی", tone: "neg" }
          : { label: "متعادل", tone: "neutral" };

  const hasFlowRatio = D(r.income).gt(0) || D(r.expense).gt(0);
  const ratioTotal = D(r.income).gte(r.expense) ? D(r.income) : D(r.expense);
  const expenseRatioPct = ratioTotal.gt(0)
    ? Math.min(100, Number(D(r.expense).div(ratioTotal).mul(100).toFixed(1)))
    : 0;
  const surplusRatioPct =
    D(r.income).gt(0) && netDec.gt(0)
      ? Math.max(0, Number(netDec.div(D(r.income)).mul(100).toFixed(1)))
      : 0;
  const deficitRatioPct =
    D(r.expense).gt(0) && netDec.lt(0)
      ? Math.max(0, Number(netDec.abs().div(D(r.expense)).mul(100).toFixed(1)))
      : 0;
  const coveredRatioPct = Math.max(0, 100 - deficitRatioPct);

  return (
    <div className="mrep-page">
      <div className="mrep-toolbar no-print">
        <Link href="/transactions" className="btn btn-ghost">
          <Icon name="chevronRight" size={16} />
          تراکنش‌ها
        </Link>
        <nav className="mrep-months" aria-label="انتخاب ماه">
          <Link href={`/transactions/report?month=${reportMonthKey(prev)}`} className="icon-btn" aria-label={`ماه قبل، ${monthName(prev)}`}>
            <Icon name="chevronRight" size={18} />
          </Link>
          <b>{monthName(month)}</b>
          {atLatest ? (
            <span className="icon-btn" aria-hidden="true" data-disabled>
              <Icon name="chevronLeft" size={18} />
            </span>
          ) : (
            <Link href={`/transactions/report?month=${reportMonthKey(next)}`} className="icon-btn" aria-label={`ماه بعد، ${monthName(next)}`}>
              <Icon name="chevronLeft" size={18} />
            </Link>
          )}
        </nav>
        <ReportPrint targetId="mrep-sheet" fileName={`گزارش ماهانه ${monthName(month)}`} />
      </div>

      <article id="mrep-sheet" className="mrep" aria-labelledby="mrep-title">
        <header className="mrep-head">
          <div className="mrep-brand">
            <BrandMark size={36} framed />
            <div className="mrep-brand-copy">
              <span>توازن</span>
              <small>گزارش رسمی ماهانه</small>
            </div>
          </div>
          <div className="mrep-heading">
            <span className="mrep-kicker">گزارش ماهانهٔ تراکنش‌ها</span>
            <h1 id="mrep-title">{monthName(month)}</h1>
            <p className="mrep-range">
              <Icon name="calendar" size={12} />
              <span>
                از <bdi className="num">{formatJalaliIso(from)}</bdi> تا <bdi className="num">{formatJalaliIso(to)}</bdi>
              </span>
            </p>
          </div>
          <div className="mrep-head-meta">
            <div className="mrep-printed">
              <small>تاریخ صدور</small>
              <bdi className="num">{formatJalaliIso(todayIso())}</bdi>
            </div>
            <span className="mrep-status-pill" data-tone={balanceStatus.tone}>
              <i aria-hidden="true" />
              {balanceStatus.label}
            </span>
          </div>
        </header>

        <section className="mrep-kpis" aria-label="خلاصهٔ ماه">
          <div className="mrep-kpi" data-tone="pos">
            <div className="mrep-kpi-head">
              <span className="mrep-kpi-icon" aria-hidden="true">
                <Icon name="trend-up" size={15} />
              </span>
              <span>درآمد</span>
            </div>
            <b className="mrep-kpi-val">{toman(r.income)}</b>
            <small>{faCount(r.incomeCount)} تراکنش</small>
          </div>
          <div className="mrep-kpi" data-tone="neg">
            <div className="mrep-kpi-head">
              <span className="mrep-kpi-icon" aria-hidden="true">
                <Icon name="trend-down" size={15} />
              </span>
              <span>هزینه جاری</span>
            </div>
            <b className="mrep-kpi-val">{toman(r.expense)}</b>
            <small>{faCount(r.expenseCount)} تراکنش</small>
          </div>
          <div className="mrep-kpi" data-tone={netTone}>
            <div className="mrep-kpi-head">
              <span className="mrep-kpi-icon" aria-hidden="true">
                <Icon name="scale" size={15} />
              </span>
              <span>مانده جاری</span>
            </div>
            <b className="mrep-kpi-val">
              <FormattedMoney value={formatMoneyWithSign(netDec.isNegative() ? "−" : "", netDec.abs().toFixed(0), "IRT")} />
            </b>
            <small>{netDec.isNegative() ? "بیش از درآمد خرج شده" : "پس‌انداز جاری این ماه"}</small>
          </div>
          <div className="mrep-kpi" data-tone="info">
            <div className="mrep-kpi-head">
              <span className="mrep-kpi-icon" aria-hidden="true">
                <Icon name="pie" size={15} />
              </span>
              <span>نرخ پس‌انداز</span>
            </div>
            <b className="num mrep-kpi-val" dir="ltr">
              {r.savingsRate == null ? "—" : formatPct(r.savingsRate * 100, 0)}
            </b>
            <small>
              میانگین روزانه: <span className="money-nowrap">{toman(avgDaily)}</span>
            </small>
          </div>
        </section>

        {hasFlowRatio && (
          <section className="mrep-ratio-card" aria-label="تناسب جریان نقدی">
            <div className="mrep-ratio-head">
              <b>تناسب جریان نقدی</b>
              <div className="mrep-ratio-legend">
                {netDec.gte(0) ? (
                  <>
                    <span className="mrep-ratio-key" data-kind="expense">
                      <i aria-hidden="true" />
                      هزینه جاری ({formatPct(expenseRatioPct, 0)})
                    </span>
                    <span className="mrep-ratio-key" data-kind="save">
                      <i aria-hidden="true" />
                      پس‌انداز ({formatPct(surplusRatioPct, 0)})
                    </span>
                  </>
                ) : (
                  <>
                    <span className="mrep-ratio-key" data-kind="save">
                      <i aria-hidden="true" />
                      پوشش با درآمد ({formatPct(coveredRatioPct, 0)})
                    </span>
                    <span className="mrep-ratio-key" data-kind="deficit">
                      <i aria-hidden="true" />
                      کسری ماه ({formatPct(deficitRatioPct, 0)})
                    </span>
                  </>
                )}
              </div>
            </div>
            <div className="mrep-ratio-bar" role="img" aria-label="نوار تناسب جریان نقدی">
              {netDec.gte(0) ? (
                <>
                  {expenseRatioPct > 0 && <span className="mrep-ratio-seg" data-kind="expense" style={{ width: `${expenseRatioPct}%` }} />}
                  {surplusRatioPct > 0 && <span className="mrep-ratio-seg" data-kind="save" style={{ width: `${surplusRatioPct}%` }} />}
                </>
              ) : (
                <>
                  {coveredRatioPct > 0 && <span className="mrep-ratio-seg" data-kind="save" style={{ width: `${coveredRatioPct}%` }} />}
                  {deficitRatioPct > 0 && <span className="mrep-ratio-seg" data-kind="deficit" style={{ width: `${deficitRatioPct}%` }} />}
                </>
              )}
            </div>
          </section>
        )}

        {(D(r.debtPaid).gt(0) || D(r.nonCash).gt(0) || D(r.plannedPurchase).gt(0)) && (
          <div className="mrep-aside">
            {D(r.plannedPurchase).gt(0) && (
              <span className="mrep-aside-chip" data-kind="planned">
                <i className="mrep-aside-dot" aria-hidden="true" />
                خریدهای کلان و بودجه‌بندی‌شده: <strong className="money-nowrap">{toman(r.plannedPurchase)}</strong>
                <em>(جدا از هزینه جاری)</em>
              </span>
            )}
            {D(r.debtPaid).gt(0) && (
              <span className="mrep-aside-chip" data-kind="debt">
                <i className="mrep-aside-dot" aria-hidden="true" />
                بازپرداخت بدهی و اقساط: <strong className="money-nowrap">{toman(r.debtPaid)}</strong>
                <em>(خروج پول، جزو هزینه نیست)</em>
              </span>
            )}
            {D(r.nonCash).gt(0) && (
              <span className="mrep-aside-chip" data-kind="noncash">
                <i className="mrep-aside-dot" aria-hidden="true" />
                استهلاک و ذخیرهٔ غیرنقدی: <strong className="money-nowrap">{toman(r.nonCash)}</strong>
                <em>(بدون خروج نقدینگی)</em>
              </span>
            )}
          </div>
        )}

        {r.accountFlows.length > 0 && (
          <section className="mrep-section mrep-keep">
            <SectionTitle icon="wallet" tone="#0f8a7c" title="گردش حساب‌ها و بانک‌ها" count={r.accountFlows.length} />
            <ul className="mrep-acct-grid">
              {r.accountFlows.slice(0, 4).map((acct) => (
                <li key={acct.name} className="mrep-acct-card">
                  <div className="mrep-acct-head">
                    <ReceiptAccountLogo accountName={acct.name} size={28} />
                    <div className="mrep-acct-title">
                      <b>{acct.name}</b>
                      <small>{faCount(acct.count)} تراکنش</small>
                    </div>
                  </div>
                  <div className="mrep-acct-flows">
                    {D(acct.inflow).gt(0) && (
                      <span className="mrep-acct-in">
                        <small>ورودی</small>
                        <b className="money-nowrap">{toman(acct.inflow)}</b>
                      </span>
                    )}
                    {D(acct.outflow).gt(0) && (
                      <span className="mrep-acct-out">
                        <small>خروجی</small>
                        <b className="money-nowrap">{toman(acct.outflow)}</b>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {r.stablecoinLiquidity.items.length > 0 && D(r.stablecoinLiquidity.totalTomanOut).gt(0) && (
          <section className="mrep-section mrep-keep">
            <SectionTitle icon="coins" tone="#0f889e" title="تأمین نقدینگی و تبدیل دارایی‌ها به تومان" count={r.stablecoinLiquidity.items.length} />
            <div className="mrep-stable-card">
              <div className="mrep-stable-head">
                <b>تبدیل دارایی‌های ارزی و رمزارزی به تومان در این ماه</b>
                <span className="mrep-stable-total">
                  {D(r.stablecoinLiquidity.totalTransferFeeToman).gt(0) ? (
                    <>
                      خالص واریز به بانک:{" "}
                      <b className="money-nowrap">{toman(r.stablecoinLiquidity.totalBankNetToman)}</b>
                    </>
                  ) : (
                    <>
                      مجموع نقدشده:{" "}
                      <b className="money-nowrap">{toman(r.stablecoinLiquidity.totalTomanOut)}</b>
                    </>
                  )}
                </span>
              </div>

              <div className="mrep-stable-chips">
                {r.stablecoinLiquidity.items.map((item) => (
                  <div key={item.symbol} className="mrep-stable-chip">
                    <AssetLogo
                      symbol={item.symbol}
                      logoUrl={item.logoUrl ?? undefined}
                      name={item.persianName}
                      assetClassName="رمزارز"
                      size={26}
                    />
                    <div className="mrep-stable-chip-info">
                      <b>
                        {toFaDigits(formatQty(item.soldQty))} {item.persianName}
                      </b>
                      <small className="money-nowrap">در صرافی: {toman(item.tomanOut)}</small>
                    </div>
                  </div>
                ))}
              </div>

              {r.stablecoinLiquidity.paths.length > 0 && (
                <ul className="mrep-stable-paths">
                  {r.stablecoinLiquidity.paths.map((p, idx) => {
                    const hasBankNet = Boolean(p.destinationBank && p.netBankToman != null);
                    const hasFee = hasBankNet && D(p.transferFeeToman).gt(0);
                    const displayAmt = hasBankNet ? p.netBankToman! : p.toman;
                    return (
                      <li key={`${p.symbol}-${p.intermediateAccount}-${p.destinationBank ?? "none"}-${idx}`} className="mrep-stable-path">
                        <div className="mrep-stable-route">
                          <span className="mrep-stable-node">
                            <AssetLogo
                              symbol={p.symbol}
                              logoUrl={p.logoUrl ?? undefined}
                              name={p.persianName}
                              assetClassName="رمزارز"
                              size={22}
                            />
                            <span>
                              {toFaDigits(formatQty(p.qty))} {p.persianName}
                            </span>
                          </span>
                          <Icon name="chevronLeft" size={14} className="mrep-stable-arrow" />
                          <span className="mrep-stable-node">
                            <ReceiptAccountLogo accountName={p.intermediateAccount} symbol="IRT" size={22} />
                            <span>{p.intermediateAccount}</span>
                          </span>
                          {p.destinationBank && (
                            <>
                              <Icon name="chevronLeft" size={14} className="mrep-stable-arrow" />
                              <span className="mrep-stable-node">
                                <ReceiptAccountLogo accountName={p.destinationBank} size={22} />
                                <span>{p.destinationBank}</span>
                              </span>
                            </>
                          )}
                        </div>
                        <div className="mrep-stable-path-amt-wrap">
                          <span className="mrep-stable-path-amt money-nowrap">{toman(displayAmt)}</span>
                          {hasFee && (
                            <small className="mrep-stable-path-sub">
                              در صرافی <span className="money-nowrap">{toman(p.toman)}</span> · کارمزد انتقال{" "}
                              <span className="money-nowrap">{toman(p.transferFeeToman)}</span>
                            </small>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <p className="mrep-stable-note">
                {D(r.debtPaid).gt(0)
                  ? "بخشی از مخارج ماه و بازپرداخت اقساط و بدهی‌ها از محل تبدیل دارایی‌های ارزی و رمزارزی تأمین شده است."
                  : "بخشی از مخارج و هزینه‌های این ماه از محل تبدیل دارایی‌های ارزی و رمزارزی تأمین شده است."}
              </p>
            </div>
          </section>
        )}

        {r.creditSummary.hasActivity && (() => {
          const hasCreditOrLoan =
            r.creditSummary.disbursedItems.length > 0 || r.creditSummary.bnplItems.length > 0;
          return (
            <section className="mrep-section mrep-keep">
              <SectionTitle
                icon="scale"
                tone={hasCreditOrLoan ? "#2d64b3" : "#b87a1a"}
                title={hasCreditOrLoan ? "تسهیلات، اعتبار و بازپرداخت اقساط" : "اقساط و بازپرداخت بدهی"}
                count={
                  r.creditSummary.disbursedItems.length +
                  r.creditSummary.bnplItems.length +
                  r.creditSummary.repaymentItems.length
                }
              />
              <div className="mrep-credit-card">
                <div className="mrep-credit-head">
                  <b>
                    {hasCreditOrLoan
                      ? "گردش تسهیلات و خریدهای اعتباری"
                      : "اقساط و بدهی پرداخت‌شده از حساب بانکی"}
                  </b>
                  <div className="mrep-credit-totals">
                    {D(r.creditSummary.totalDisbursed).gt(0) && (
                      <span className="mrep-credit-kpi" data-kind="disbursed">
                        تسهیلات: <b className="money-nowrap">{toman(r.creditSummary.totalDisbursed)}</b>
                      </span>
                    )}
                    {D(r.creditSummary.totalBnpl).gt(0) && (
                      <span className="mrep-credit-kpi" data-kind="bnpl">
                        اعتباری: <b className="money-nowrap">{toman(r.creditSummary.totalBnpl)}</b>
                      </span>
                    )}
                    {D(r.creditSummary.totalRepayment).gt(0) && (
                      <span className="mrep-credit-kpi" data-kind="repayment">
                        اقساط: <b className="money-nowrap">{toman(r.creditSummary.totalRepayment)}</b>
                      </span>
                    )}
                  </div>
                </div>

                {([
                  { key: "disbursed" as const, label: "تسهیلات دریافتی", items: r.creditSummary.disbursedItems },
                  { key: "bnpl" as const, label: "خرید با اعتبار اقساطی", items: r.creditSummary.bnplItems },
                  { key: "repayment" as const, label: "اقساط و بدهی پرداخت‌شده", items: r.creditSummary.repaymentItems },
                ]).map((group) =>
                  group.items.length > 0 ? (
                    <div key={group.key} className="mrep-credit-group" data-kind={group.key}>
                      {(hasCreditOrLoan || group.key !== "repayment") && (
                        <span className="mrep-credit-group-lbl">{group.label}</span>
                      )}
                      <div className="mrep-credit-chips">
                        {group.items.map((item) => (
                          <div
                            key={`${group.key}-${item.providerName}-${item.sourceAccount ?? ""}`}
                            className="mrep-credit-chip"
                            data-kind={group.key}
                          >
                            {item.logoPath ? (
                              <img
                                src={item.logoPath}
                                alt=""
                                width={22}
                                height={22}
                                className="mrep-credit-logo"
                              />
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
                  ) : null
                )}

                <p className="mrep-credit-note">
                  {hasCreditOrLoan
                    ? "دریافت تسهیلات در نقدینگی ورودی و بازپرداخت اقساط از حساب‌های بانکی در جریان نقدی خروجی لحاظ شده‌اند؛ خریدهای اعتباری از سقف سرویس مربوطه کسر شده‌اند."
                    : "این مبالغ مستقیماً از حساب‌های بانکی یا نقدینگی شما پرداخت شده و از محل تسهیلات یا اعتبار جدید نبوده‌اند."}
                </p>
              </div>
            </section>
          );
        })()}

        {r.plannedPurchases.length > 0 && (
          <section className="mrep-section mrep-keep">
            <SectionTitle icon="budgets" tone="#b87a1a" title="خریدهای کلان و بودجه‌بندی‌شده" count={r.plannedPurchases.length} />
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
                    size={24}
                  />
                  <span className="mrep-top-text">
                    <b>{row.description}</b>
                    <small>
                      <bdi className="num">{formatJalaliIso(row.entryDate)}</bdi>
                      {row.fundingLabel && <span className="mrep-pill-inline">{row.fundingLabel}</span>}
                      {row.category && ` · ${row.category}`}
                    </small>
                  </span>
                  <span className="money-nowrap mrep-top-amt">{row.toman ? toman(row.toman) : "—"}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {r.rows.length === 0 ? (
          <p className="mrep-empty">در {monthName(month)} تراکنشی ثبت نشده است.</p>
        ) : (
          <>
            {r.expenseByGroup.length > 0 && (
              <section className="mrep-section">
                <SectionTitle icon="pie" tone="#2d64b3" title="هزینه‌های جاری به تفکیک گروه" count={r.expenseByGroup.length} />
                <Shares items={r.expenseByGroup} leaves palette={EXPENSE_PALETTE} kind="expense" />
              </section>
            )}

            {D(r.expense).gt(0) && (
              <section className="mrep-section mrep-keep">
                <SectionTitle icon="networth" tone="#0f889e" title="روند هزینهٔ روزانه" />
                <div className="mrep-days-card">
                  <div className="mrep-days-meta">
                    <p className="mrep-days-sub">
                      در <b>{faCount(activeDays)}</b> روز از {faCount(days)} روز خرج داشته‌اید · اوج هزینه روزانه:{" "}
                      <b className="mrep-peak-amt">{toman(peak)}</b>
                    </p>
                    <span className="mrep-avg-badge">
                      <i aria-hidden="true" />
                      میانگین روزانه: <b className="money-nowrap">{toman(avgDaily)}</b>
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

            <section className="mrep-section">
              <SectionTitle icon="ledger" tone="#3b5998" title="همهٔ تراکنش‌ها" count={r.rows.length} />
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
                  {r.rows.map((row) => {
                    const tone = rowTone(row);
                    const categoryOrFlow = row.category ?? row.flow ?? "—";
                    return (
                      <tr key={row.id}>
                        <td className="num">{toFaDigits(`${row.day} ${JALALI_MONTHS[month.m - 1]}`)}</td>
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
                        <td className="mrep-muted mrep-col-cat">{categoryOrFlow}</td>
                        <td className="mrep-amount">
                          <Amount row={row} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </>
        )}

        <footer className="mrep-foot">
          <p>
            مبلغ‌ها به تومان و همان رقمی است که هنگام ثبت ذخیره شده؛ تغییر نرخ دلار آن‌ها را عوض نمی‌کند.
            {r.approxCount > 0 && ` ${faCount(r.approxCount)} مبلغ که رقم تومانی ذخیره‌شده نداشت با نرخ امروز تخمین زده شده و با «≈» مشخص است.`}
            {r.missingCount > 0 && ` ${faCount(r.missingCount)} تراکنش به‌خاطر نبودِ نرخ در جمع‌ها حساب نشده است.`}
          </p>
          <p>انتقال بین حساب‌ها و خرید و فروش دارایی در فهرست آمده‌اند ولی جزو درآمد یا هزینه نیستند.</p>
          {txs.length >= ROW_CAP && <p>فقط {faCount(ROW_CAP)} تراکنش اول این ماه در گزارش آمده است.</p>}
        </footer>
      </article>
    </div>
  );
}
