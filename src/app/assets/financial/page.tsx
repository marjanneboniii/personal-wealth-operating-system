import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import { ensureAuth } from "@/lib/authGuard";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { accounts, assets, assetClasses } from "@/db/schema";
import { seedIfEmpty } from "@/db/seed";
import { getPortfolioValuation, listRegisteredWithoutHoldings } from "@/features/portfolio/service";
import { getRealizedPnl } from "@/features/ledger/queries";
import { isLiquidAccount } from "@/features/accounts/classification";
import { EmptyState, Section, SectionLink } from "@/components/ui/Card";
import FormattedMoney from "@/components/ui/FormattedMoney";
import Icon from "@/components/ui/Icon";
import { ASSET_TABS } from "@/components/ui/ModuleTabs";
import ModuleHeader from "@/components/money/ModuleHeader";
import HoldingsTable from "@/components/assets/HoldingsTable";
import AllocationBar from "@/components/assets/AllocationBar";
import UnheldRegistrations from "@/components/assets/UnheldRegistrations";
import CryptoAdjustModal, { type CryptoAdjustOption } from "@/components/assets/CryptoAdjustModal";
import AssetValuationSummary, { valuationTotalsOf } from "@/components/assets/AssetValuationSummary";
import { splitAssetFamilies } from "@/features/portfolio/assetFamilies";
import { D, Decimal } from "@/domain/decimal";
import { faCount, formatMoney, formatPct, todayIso, toIrtMoney } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";

export const dynamic = "force-dynamic";

export const metadata = { title: "دارایی‌های مالی" };

/**
 * دارایی‌ها → دارایی‌های مالی
 *
 * READ MODEL ONLY. Buckets (نقد / رمزارز / سهام / صندوق / سایر) are a
 * PRESENTATION grouping over the asset classes returned by
 * `getPortfolioValuation()`. Realised P&L is read from the existing ledger
 * query. Nothing here re-computes cost basis, touches FIFO, or writes state.
 */

/** Map an accounting asset class onto a human product bucket. */
const BUCKET_OF: Record<string, string> = {
  "نقد و بانک": "نقد",
  Cash: "نقد",
  "استیبل‌کوین": "نقد",
  Stablecoin: "نقد",
  "رمزارز": "رمزارز",
  Crypto: "رمزارز",
  "سهام": "سهام",
  Stock: "سهام",
  "صندوق سرمایه‌گذاری": "صندوق",
  Fund: "صندوق",
  ETF: "صندوق",
};

const BUCKET_ORDER = ["نقد", "رمزارز", "سهام", "صندوق", "سایر"] as const;

const BUCKET_COLOR: Record<string, string> = {
  "نقد": "var(--asset-cash)",
  "رمزارز": "var(--asset-crypto)",
  "سهام": "var(--asset-investment)",
  "صندوق": "var(--asset-other)",
  "سایر": "var(--border-strong)",
};

export default async function FinancialAssetsPage() {
  await ensureAuth();
  await seedIfEmpty();
  const user = await getCurrentUser();

  const [valuation, pnl, fx, unheld, cryptoAccountRows] = await Promise.all([
    getPortfolioValuation(),
    getRealizedPnl(),
    getLatestUsdIrtRate(),
    // Registered identities with no position yet. They are OUTSIDE the
    // valuation (a registration is not a holding) and get their own list.
    listRegisteredWithoutHoldings(),
    user?.id
      ? db
          .select({
            id: accounts.id,
            name: accounts.name,
            symbol: assets.symbol,
            classCode: assetClasses.code,
          })
          .from(accounts)
          .innerJoin(assets, eq(assets.id, accounts.assetId))
          .leftJoin(assetClasses, eq(assetClasses.id, assets.classId))
          .where(
            and(
              eq(accounts.userId, user.id),
              eq(accounts.type, "asset"),
              eq(accounts.isActive, true),
              isNull(accounts.deletedAt),
              isNull(assets.deletedAt),
            ),
          )
      : Promise.resolve([]),
  ]);
  const cryptoAdjustOptions: CryptoAdjustOption[] = cryptoAccountRows
    .filter((r) => (r.classCode ?? "").toLowerCase() === "crypto" && !isLiquidAccount({ symbol: r.symbol }))
    .map((r) => ({ id: r.id, name: r.name, symbol: r.symbol }));
  const toIrt = (usd: string | number) => toIrtMoney(usd, fx.rate);

  const { financial } = splitAssetFamilies(valuation.assetValuations);

  const buckets = new Map<string, typeof financial>();
  for (const a of financial) {
    const key = BUCKET_OF[a.className] ?? "سایر";
    buckets.set(key, [...(buckets.get(key) ?? []), a]);
  }

  // Summary and table are fed by ONE set of Toman-canonical totals.
  const totals = valuationTotalsOf(financial);
  const totalUsd = D(totals.valueUsd);
  const ordered = BUCKET_ORDER.filter((b) => buckets.has(b)).map((name) => {
    const rows = buckets.get(name)!;
    const usd = Decimal.sum(rows.map((a) => a.currentValue));
    return {
      name,
      rows,
      percent: totalUsd.isZero() ? 0 : Number(usd.div(totalUsd).mul(100).toFixed(1)),
      toman: formatMoney(Decimal.sum(rows.map((a) => a.currentValueToman)).toFixed(0), "IRT"),
    };
  });

  const financialSymbols = new Set(financial.map((a) => a.symbol));
  const financialRealized = pnl.bySymbol.filter((p) => financialSymbols.has(p.symbol));
  const realized = Decimal.sum(financialRealized.map((p) => p.pnl)).toString();
  const realizedToman = Decimal.sum(financialRealized.map((p) => p.pnlToman)).toFixed(0);

  return (
    <div className="mny-page">
      <ModuleHeader
        title="دارایی‌های مالی"
        tabs={ASSET_TABS}
        active="/assets/financial"
        label="بخش‌های دارایی"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/funds" className="btn btn-soft">
              ثبت صندوق و سهام
            </Link>
            <Link href="/new?type=buy" className="btn btn-primary">
              <Icon name="plus" size={16} />
              ثبت خرید
            </Link>
          </div>
        }
      />

      {ordered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="coins"
            title="دارایی مالی‌ای ثبت نشده است"
            action={
              <Link href="/new?type=buy" className="btn btn-soft">
                ثبت اولین خرید
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <AssetValuationSummary
            totals={totals}
            leadName="ارزش دارایی‌های مالی"
            title="نقد، رمزارز، سهام و صندوق‌ها"
            extra={{
              name: "سود/زیان تحقق‌یافته",
              toman: realizedToman,
              usd: realized,
              signed: true,
            }}
          />

          {ordered.length > 1 && (
            <Section title="ترکیب دارایی‌های مالی">
              <div className="space-y-2.5">
                <div className="fin-bucket-strip">
                  {ordered.map((b) => (
                    <a
                      key={b.name}
                      href={`#bucket-${b.name}`}
                      className="fin-bucket-pill"
                      style={{ ["--fb-tone" as string]: BUCKET_COLOR[b.name] }}
                    >
                      <span className="fin-bucket-top">
                        <span className="fin-bucket-dot" aria-hidden="true" />
                        <b className="fin-bucket-name">{b.name}</b>
                        <span className="fin-bucket-pct num">{formatPct(b.percent, 1)}</span>
                      </span>
                      <span className="fin-bucket-val num money-nowrap" dir="rtl">
                        <FormattedMoney value={b.toman} />
                      </span>
                      <span className="fin-bucket-count num">{faCount(b.rows.length)} دارایی</span>
                    </a>
                  ))}
                </div>
                <AllocationBar
                  label="ترکیب دارایی‌های مالی"
                  slices={ordered.map((b) => ({
                    key: b.name,
                    label: b.name,
                    percent: b.percent,
                    value: b.toman,
                    color: BUCKET_COLOR[b.name],
                  }))}
                />
              </div>
            </Section>
          )}

          {ordered.map((b) => (
            <Section
              key={b.name}
              id={`bucket-${b.name}`}
              title={b.name}
              action={
                b.name === "رمزارز" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <CryptoAdjustModal options={cryptoAdjustOptions} today={todayIso()} />
                    <SectionLink href="/crypto" label="کیف‌های رمزارز" />
                  </div>
                ) : (
                  <span className="muted num text-[length:var(--fs-xs)] money-nowrap" dir="rtl">
                    <FormattedMoney value={b.toman} />
                  </span>
                )
              }
            >
              <HoldingsTable rows={b.rows} toIrt={toIrt} />
            </Section>
          ))}
        </>
      )}

      <UnheldRegistrations rows={unheld} />
    </div>
  );
}
