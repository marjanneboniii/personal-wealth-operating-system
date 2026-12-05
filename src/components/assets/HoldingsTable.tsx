import { D } from "@/domain/decimal";
import {
  currencyLabel,
  formatMoney,
  formatPct,
  formatQty,
  formatSignedMoney,
  persianAssetName,
  trendArrow,
  trendColor,
} from "@/lib/format";
import AssetLogo from "@/components/ui/AssetLogo";
import { vehicleDisplayLabel } from "@/features/rwa/vehicle/display";
import type { AssetValuation } from "@/features/portfolio/types";

const CLASS_TONE: Record<string, string> = {
  "نقد و بانک": "#0f8a7c",
  Cash: "#0f8a7c",
  "استیبل‌کوین": "#0e7490",
  Stablecoin: "#0e7490",
  "رمزارز": "#2d64b3",
  Crypto: "#2d64b3",
  "سهام": "#5b5bd6",
  Stock: "#5b5bd6",
  "صندوق سرمایه‌گذاری": "#0f889e",
  Fund: "#0f889e",
  ETF: "#0f889e",
  "طلا": "#b87a1a",
  Gold: "#b87a1a",
  "املاک": "#0f8a7c",
  "خودرو": "#d97706",
};

/** A money cell: the Toman figure, with its USD equivalent as a quiet second line. */
function MoneyCell({ primary, usd, strong = false }: { primary: string; usd?: string | null; strong?: boolean }) {
  return (
    <>
      <div className={`num money-nowrap text-[length:var(--fs-sm)] ${strong ? "font-semibold" : "font-medium"}`} dir="rtl">
        {primary}
      </div>
      {usd != null && (
        <div className="muted num money-nowrap text-[length:var(--fs-xs)]" dir="rtl">
          ≈ {formatMoney(usd)}
        </div>
      )}
    </>
  );
}

/** A P&L cell: the signed amount over its arrow and percent, coloured by sign. */
function PnlCell({ pnl, cost, currency }: { pnl: string; cost: string; currency: "IRT" | "USD" }) {
  const costD = D(cost);
  const roi = costD.isZero() || costD.isNegative() ? "0" : D(pnl).div(costD).mul("100").toFixed(2);
  const tone = D(pnl).gt(0) ? "up" : D(pnl).lt(0) ? "down" : "flat";
  return (
    <td className="td-num" dir="rtl" style={{ color: trendColor(pnl) }}>
      <div className="num money-nowrap text-[length:var(--fs-sm)] font-semibold">{formatSignedMoney(pnl, currency)}</div>
      <div className="mt-0.5 flex justify-end">
        <span className="holdings-roi-pill num money-nowrap" data-tone={tone}>
          {trendArrow(roi)} {formatPct(D(roi).abs().toString(), 2)}
        </span>
      </div>
    </td>
  );
}

/**
 * Holdings valuation table — Toman-canonical, styled with Kashi 2.0 color accents
 * for both mobile (PWA) cards and desktop tables.
 */
export default function HoldingsTable({
  rows,
}: {
  rows: AssetValuation[];
  toIrt: (usd: string | number) => string | null;
}) {
  return (
    <>
      <ul className="card holdings-list sm:hidden">
        {rows.map((a) => {
          const displayName = persianAssetName(a.symbol, vehicleDisplayLabel(a.name));
          const unitLabel = currencyLabel(a.symbol) || null;
          const pnl = D(a.unrealizedPnlToman);
          const costToman = D(a.costBasisToman ?? a.currentValueToman);
          const roi = costToman.isZero() || costToman.isNegative() ? "0" : pnl.div(costToman).mul("100").toFixed(2);
          const pnlUsd = D(a.unrealizedPnl);
          const costUsd = D(a.costBasis);
          const roiUsd = costUsd.isZero() || costUsd.isNegative() ? "0" : pnlUsd.div(costUsd).mul("100").toFixed(2);
          const tone = a.classColor || CLASS_TONE[a.className] || "#0f8a7c";
          const pnlTone = pnl.gt(0) ? "up" : pnl.lt(0) ? "down" : "flat";
          const pnlUsdTone = pnlUsd.gt(0) ? "up" : pnlUsd.lt(0) ? "down" : "flat";
          return (
            <li
              key={a.assetId}
              className="holdings-row"
              style={{ ["--ht-tone" as string]: tone }}
            >
              <div className="holdings-row-top">
                <span className="holdings-logo-plate">
                  <AssetLogo symbol={a.symbol} name={displayName} logoUrl={a.logoUrl} assetClassName={a.className} size={34} radius={10} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="holdings-row-title" dir="rtl" title={a.name}>
                    {displayName}
                  </div>
                  <div className="muted mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[length:var(--fs-xs)] leading-5" dir="rtl">
                    <span className="num">{formatQty(a.quantity, a.decimals)}</span>
                    {unitLabel && unitLabel !== displayName && <bdi>{unitLabel}</bdi>}
                    {a.priceFreshness === "stale" && <span className="badge badge-warn">قیمت قدیمی</span>}
                    {a.priceFreshness === "unavailable" && <span className="badge badge-neg">بدون قیمت</span>}
                  </div>
                </div>
                <div className="holdings-row-value">
                  <div className="num money-nowrap text-[length:var(--fs-sm)] font-bold" dir="rtl">
                    {formatMoney(a.currentValueToman, "IRT")}
                  </div>
                  <div className="muted num money-nowrap text-[11px]" dir="rtl">
                    ≈ {formatMoney(a.currentValue)}
                  </div>
                </div>
              </div>
              <div className="holdings-row-pnl" dir="rtl">
                <div className="holdings-pnl-chip" data-tone={pnlTone}>
                  <div className="holdings-pnl-head">
                    <span className="holdings-pnl-label">تومانی</span>
                    <span className="holdings-roi-pill num money-nowrap" data-tone={pnlTone}>
                      {trendArrow(roi)} {formatPct(D(roi).abs().toString(), 1)}
                    </span>
                  </div>
                  <div className="holdings-pnl-val num money-nowrap" style={{ color: trendColor(pnl.toString()) }}>
                    {formatSignedMoney(pnl.toString(), "IRT")}
                  </div>
                </div>
                <div className="holdings-pnl-chip" data-tone={pnlUsdTone}>
                  <div className="holdings-pnl-head">
                    <span className="holdings-pnl-label">دلاری</span>
                    <span className="holdings-roi-pill num money-nowrap" data-tone={pnlUsdTone}>
                      {trendArrow(roiUsd)} {formatPct(D(roiUsd).abs().toString(), 1)}
                    </span>
                  </div>
                  <div className="holdings-pnl-val num money-nowrap" style={{ color: trendColor(pnlUsd.toString()) }}>
                    {formatSignedMoney(pnlUsd.toString(), "USD")}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="card holdings-table-wrap hidden overflow-x-auto sm:block">
        <table className="table table-sticky">
          <thead>
            <tr>
              <th scope="col">دارایی</th>
              <th scope="col" className="td-num hidden sm:table-cell">قیمت</th>
              <th scope="col" className="td-num hidden lg:table-cell">بهای تمام‌شده</th>
              <th scope="col" className="td-num hidden lg:table-cell">میانگین خرید</th>
              <th scope="col" className="td-num">ارزش روز</th>
              <th scope="col" className="td-num">سود/زیان تومانی</th>
              <th scope="col" className="td-num">سود/زیان دلاری</th>
              <th scope="col" className="td-num hidden sm:table-cell">سهم</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const displayName = persianAssetName(a.symbol, vehicleDisplayLabel(a.name));
              const unitLabel = currencyLabel(a.symbol) || null;
              const showUnit = unitLabel != null && unitLabel !== displayName;

              const qtyD = D(a.quantity);
              const priceToman = qtyD.isZero() ? D(a.currentValueToman) : D(a.currentValueToman).div(qtyD);
              const costToman = D(a.costBasisToman ?? a.currentValueToman);
              const dca = a.dca;
              const dcaUsable = !!dca && D(dca.quantityHeld).gt(0);
              const tone = a.classColor || CLASS_TONE[a.className] || "#0f8a7c";
              return (
                <tr key={a.assetId} style={{ ["--ht-tone" as string]: tone }}>
                  <td className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="holdings-logo-plate">
                        <AssetLogo
                          symbol={a.symbol}
                          name={displayName}
                          logoUrl={a.logoUrl}
                          assetClassName={a.className}
                          size={32}
                          radius={9}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[length:var(--fs-sm)] font-semibold leading-6" dir="rtl" title={a.name}>
                          {displayName}
                        </div>
                        <div className="muted text-[length:var(--fs-xs)] leading-5" dir="rtl">
                          <span className="num">{formatQty(a.quantity, a.decimals)}</span>
                          {showUnit && (
                            <>
                              {" "}
                              <bdi>{unitLabel}</bdi>
                            </>
                          )}
                        </div>
                        {a.priceFreshness === "stale" && (
                          <span className="badge badge-warn mt-1" title="قیمت این دارایی قدیمی است و باید تازه‌سازی شود">
                            قیمت قدیمی
                          </span>
                        )}
                        {a.priceFreshness === "unavailable" && (
                          <span className="badge badge-neg mt-1" title="قیمت بازار برای این دارایی در دسترس نیست">
                            قیمت در دسترس نیست
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="td-num hidden sm:table-cell" dir="rtl">
                    {a.marketPrice !== "0" ? (
                      <MoneyCell
                        primary={
                          a.symbol === "IRT" || a.symbol === "IRR"
                            ? formatMoney(a.currentValueToman, "IRT")
                            : formatMoney(priceToman.toFixed(0), "IRT")
                        }
                        usd={a.marketPrice}
                      />
                    ) : (
                      <span className="muted text-[length:var(--fs-xs)]">
                        {a.priceFreshness === "unavailable" && a.valuationBasis === "cost_basis_fallback"
                          ? "در دسترس نیست"
                          : formatMoney(a.marketPrice)}
                      </span>
                    )}
                  </td>
                  <td className="td-num hidden lg:table-cell" dir="rtl">
                    <MoneyCell primary={formatMoney(costToman.toFixed(0), "IRT")} usd={a.costBasis} />
                  </td>
                  <td className="td-num hidden lg:table-cell" dir="rtl">
                    {dcaUsable ? (
                      <>
                        <MoneyCell primary={formatMoney(dca!.dcaUnitPriceToman, "IRT")} usd={dca!.dcaUnitPriceUsd} />
                        {dca!.hasEstimatedFx && <div className="muted text-[length:var(--fs-xs)]">با برآورد نرخ</div>}
                      </>
                    ) : (
                      <span className="muted text-[length:var(--fs-xs)]">—</span>
                    )}
                  </td>
                  <td className="td-num" dir="rtl">
                    <MoneyCell primary={formatMoney(a.currentValueToman, "IRT")} usd={a.currentValue} strong />
                  </td>
                  <PnlCell pnl={D(a.unrealizedPnlToman).toString()} cost={costToman.toString()} currency="IRT" />
                  <PnlCell pnl={a.unrealizedPnl} cost={a.costBasis} currency="USD" />
                  <td className="td-num hidden sm:table-cell" dir="rtl">
                    <span className="holdings-share-pill num text-[length:var(--fs-xs)]">{formatPct(a.sharePercentage, 1)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
