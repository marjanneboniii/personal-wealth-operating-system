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
import FormattedMoney from "@/components/ui/FormattedMoney";
import ReportPrint from "@/components/transactions/ReportPrint";
import { D } from "@/domain/decimal";
import { JALALI_MONTHS, faCount, formatJalaliIso, formatMoney, formatMoneyWithSign, formatPct, toFaDigits, toJalali, todayIso } from "@/lib/format";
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

function Shares({ items, leaves, palette }: { items: CategoryShare[]; leaves: boolean; palette: string[] }) {
  return (
    <ol className="mrep-shares">
      {items.map((g, idx) => {
        const tone = palette[idx % palette.length];
        return (
          <li key={g.name} style={{ "--share-tone": tone } as CSSProperties}>
            <div className="mrep-share">
              <span className="mrep-share-name">
                <i className="mrep-share-dot" aria-hidden="true" />
                {g.name}
              </span>
              <span className="mrep-share-pct num" dir="ltr">
                {formatPct(g.share * 100, 0)}
              </span>
              <span className="mrep-share-amount money-nowrap">{toman(g.toman)}</span>
              <span className="mrep-bar" aria-hidden="true">
                <span style={{ inlineSize: `${Math.max(g.share * 100, 1.5)}%` }} />
              </span>
            </div>
            {leaves && g.leaves.length > 1 && (
              <p className="mrep-leaves">
                {g.leaves.slice(0, LEAVES_PER_GROUP).map((l, i) => (
                  <span key={l.name}>
                    {i > 0 && " · "}
                    {l.name} <span className="money-nowrap">{toman(l.toman)}</span>
                  </span>
                ))}
                {g.leaves.length > LEAVES_PER_GROUP && ` · و ${faCount(g.leaves.length - LEAVES_PER_GROUP)} مورد دیگر`}
              </p>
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
  if (row.type === "debt_payment") return "debt";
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
  const activeDays = r.dailyExpense.filter((v) => D(v).gt(0)).length;
  const avgDaily = D(r.expense).div(days).toFixed(0);
  const netTone = D(r.net).isNegative() ? "neg" : "pos";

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
          <div className="mrep-printed">
            <small>تاریخ صدور</small>
            <bdi className="num">{formatJalaliIso(todayIso())}</bdi>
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
              <FormattedMoney value={formatMoneyWithSign(D(r.net).isNegative() ? "−" : "", D(r.net).abs().toFixed(0), "IRT")} />
            </b>
            <small>{D(r.net).isNegative() ? "بیش از درآمد خرج شده" : "پس‌انداز جاری این ماه"}</small>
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

        {r.plannedPurchases.length > 0 && (
          <section className="mrep-section mrep-keep">
            <SectionTitle icon="budgets" tone="#b87a1a" title="خریدهای کلان و بودجه‌بندی‌شده" count={r.plannedPurchases.length} />
            <ol className="mrep-top mrep-top-planned">
              {r.plannedPurchases.map((row, idx) => (
                <li key={row.id}>
                  <span className="mrep-rank num" aria-hidden="true">
                    {toFaDigits(String(idx + 1))}
                  </span>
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
                <Shares items={r.expenseByGroup} leaves palette={EXPENSE_PALETTE} />
              </section>
            )}

            {D(r.expense).gt(0) && (
              <section className="mrep-section mrep-keep">
                <SectionTitle icon="networth" tone="#0f889e" title="روند هزینهٔ روزانه" />
                <div className="mrep-days-card">
                  <p className="mrep-days-sub">
                    در <b>{faCount(activeDays)}</b> روز از {faCount(days)} روز خرج داشته‌اید · اوج هزینه روزانه:{" "}
                    <b className="mrep-peak-amt">{toman(peak)}</b>
                  </p>
                  <div className="mrep-days" role="img" aria-label="نمودار خرج روزانه">
                    {r.dailyExpense.map((v, i) => {
                      const isPeak = D(peak).gt(0) && D(v).gte(peak);
                      return (
                        <span
                          key={i}
                          className="mrep-day"
                          data-peak={isPeak ? "true" : undefined}
                          style={{ "--h": D(peak).gt(0) ? Number(D(v).div(peak).toFixed(3)) : 0 } as CSSProperties}
                        >
                          <i />
                          <small className="num">{(i + 1) % 5 === 0 || i === 0 ? toFaDigits(String(i + 1)) : ""}</small>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            <div className="mrep-cols">
              {r.incomeByCategory.length > 0 && (
                <section className="mrep-section mrep-keep">
                  <SectionTitle icon="trend-up" tone="#0f8a7c" title="منابع درآمد" count={r.incomeByCategory.length} />
                  <Shares items={r.incomeByCategory} leaves={false} palette={INCOME_PALETTE} />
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
                    return (
                      <tr key={row.id}>
                        <td className="num">{toFaDigits(`${row.day} ${JALALI_MONTHS[month.m - 1]}`)}</td>
                        <td>
                          <span className="mrep-row-desc">{row.description}</span>
                          <span className="mrep-type" data-tone={tone} data-type={row.type}>
                            {row.nonCash
                              ? "غیرنقدی"
                              : row.isPlannedPurchase
                                ? `خرید بودجه‌ای${row.fundingLabel ? ` · ${row.fundingLabel}` : ""}`
                                : row.typeLabel}
                          </span>
                        </td>
                        <td className="mrep-muted">{row.category ?? row.flow ?? "—"}</td>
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
