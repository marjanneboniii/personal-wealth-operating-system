"use client";

/**
 * نمای بازار — Delicate, airy, fine-grained category strip and clean market rows
 * with instant search, subtle tonal dots, and crisp dual-currency prices.
 *
 * No exchange name appears anywhere on this screen.
 */
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState, type CSSProperties } from "react";
import type { MarketCatalogLoadResult } from "@/app/actions/pricing";
import { rankMarketRows } from "@/features/pricing/marketSearch";
import { MARKET_KIND_ORDER, WALLEX_KIND_LABELS } from "@/features/pricing/wallexKinds";
import AssetLogo from "@/components/ui/AssetLogo";
import FormattedMoney from "@/components/ui/FormattedMoney";
import Icon, { type IconName } from "@/components/ui/Icon";
import NoLivePrice from "./NoLivePrice";
import { formatMoney, toFaDigits } from "@/lib/format";
import { primeMarketCatalog, refreshMarketCatalog } from "./marketCatalogClient";
import type { MarketRow } from "@/features/pricing/marketSearch";
import type { ReferenceQuoteView } from "@/features/pricing/referencePresentation";
import ReferencePrice from "./ReferencePrice";

const PAGE = 50;

const KIND_LOOK: Record<string, { tone: string; icon: IconName }> = {
  all: { tone: "#0f8a7c", icon: "overview" },
  gold_bullion: { tone: "#b87a1a", icon: "coins" },
  gold_coin: { tone: "#c27c1a", icon: "coins" },
  silver_bullion: { tone: "#52637a", icon: "layers" },
  fiat: { tone: "#0f8a7c", icon: "globe" },
  crypto: { tone: "#2563eb", icon: "crypto" },
  stablecoin: { tone: "#12a594", icon: "wallet" },
  tokenized_stock: { tone: "#1e5fa8", icon: "networth" },
  index: { tone: "#0e7490", icon: "pie" },
  commodity: { tone: "#b8651f", icon: "layers" },
  energy: { tone: "#c94a59", icon: "sparkle" },
  bond: { tone: "#2c6b4f", icon: "shield" },
  gold: { tone: "#c0841a", icon: "coins" },
  ir_fund: { tone: "#0f889e", icon: "briefcase" },
  ir_stock: { tone: "#2d64b3", icon: "trend-up" },
  ir_right: { tone: "#8b4c24", icon: "ticket" },
};

function kindLook(kind: string): { tone: string; icon: IconName } {
  return KIND_LOOK[kind] ?? { tone: "#0f8a7c", icon: "coins" };
}

export default function MarketView({
  initial,
  supplementalRows = [],
  referenceQuotes = {},
}: {
  /** The exchange catalogue — the part a manual refresh replaces. */
  initial: MarketCatalogLoadResult;
  /** Gold, coins, currencies, oil, the Tehran exchange — never replaced by that refresh. */
  supplementalRows?: MarketRow[];
  /** Stored reference prices, by `kind:symbol`. */
  referenceQuotes?: Record<string, ReferenceQuoteView>;
}) {
  const [exchange, setCatalog] = useState(initial);
  const catalog = useMemo(
    () => ({ ...exchange, rows: [...exchange.rows, ...supplementalRows] }),
    [exchange, supplementalRows],
  );
  const [section, setSection] = useState<string>("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [shown, setShown] = useState(PAGE);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => primeMarketCatalog(initial), [initial]);

  const counts = useMemo(() => {
    const out = new Map<string, number>();
    for (const row of catalog.rows) out.set(row.kind, (out.get(row.kind) ?? 0) + 1);
    return out;
  }, [catalog.rows]);

  const sections = MARKET_KIND_ORDER.filter((k) => (counts.get(k) ?? 0) > 0);

  const matches = useMemo(
    () => rankMarketRows(catalog.rows, deferredQuery, { kinds: section === "all" ? undefined : [section] }),
    [catalog.rows, deferredQuery, section],
  );

  const pick = (next: string) => {
    setSection(next);
    setShown(PAGE);
  };

  const refresh = async () => {
    setRefreshing(true);
    const result = await refreshMarketCatalog();
    if (result.rows.length > 0) setCatalog(result);
    setMessage(result.message ?? null);
    setRefreshing(false);
  };

  const activeLook = kindLook(section);
  const activeLabel = section === "all" ? "همه بازارها" : WALLEX_KIND_LABELS[section] ?? "بازار";

  return (
    <div className="mkt-wrap" dir="rtl">
      {/* Search & Refresh Toolbar */}
      <div className="mkt-toolbar">
        <div className="mkt-search-box">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder="جست‌وجوی نام یا نماد: بیت‌کوین، طلا، دلار، اپل، S&P، نفت، فولاد…"
            className="field"
            aria-label="جست‌وجوی نماد"
            autoComplete="off"
          />
        </div>
        <button type="button" onClick={refresh} disabled={refreshing} className="btn btn-soft mkt-refresh-btn shrink-0">
          <Icon name="refresh" size={15} className={refreshing ? "animate-spin" : ""} />
          {refreshing ? "در حال به‌روزرسانی…" : "به‌روزرسانی قیمت‌ها"}
        </button>
      </div>

      {/* Delicate, fine-grained category strip */}
      <div className="mkt-cats" role="group" aria-label="بخش بازار">
        <button
          type="button"
          aria-pressed={section === "all"}
          className="mkt-cat-tile"
          data-on={section === "all" || undefined}
          style={{ ["--mkt-tone" as string]: KIND_LOOK.all.tone } as CSSProperties}
          onClick={() => pick("all")}
        >
          <span className="mkt-cat-dot" aria-hidden="true" />
          <span className="mkt-cat-name">همه</span>
          <span className="mkt-cat-count num">{toFaDigits(String(catalog.rows.length))}</span>
        </button>

        {sections.map((k) => {
          const look = kindLook(k);
          const on = section === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              className="mkt-cat-tile"
              data-on={on || undefined}
              style={{ ["--mkt-tone" as string]: look.tone } as CSSProperties}
              onClick={() => pick(k)}
            >
              <span className="mkt-cat-dot" aria-hidden="true" />
              <span className="mkt-cat-name">{WALLEX_KIND_LABELS[k]}</span>
              <span className="mkt-cat-count num">{toFaDigits(String(counts.get(k) ?? 0))}</span>
            </button>
          );
        })}
      </div>

      {/* Compact inline status bar (no heavy spotlight tile) */}
      <div className="mkt-status-bar" style={{ ["--mkt-tone" as string]: activeLook.tone } as CSSProperties}>
        <div className="mkt-status-id">
          <span className="mkt-status-dot" aria-hidden="true" />
          <span className="mkt-status-title">{activeLabel}</span>
          <span className="mkt-status-count num">{toFaDigits(String(matches.length))} نماد</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(section === "ir_fund" || section === "ir_stock") && (
            <Link href="/funds" className="mkt-reset-btn">
              ثبت در دارایی‌ها
            </Link>
          )}
          {section !== "all" && (
            <button type="button" className="mkt-reset-btn" onClick={() => pick("all")}>
              نمایش همه
            </button>
          )}
        </div>
      </div>

      {catalog.freshness === "stale" && (
        <p className="soft rounded-[var(--r-md)] p-2.5 text-[length:var(--fs-xs)] leading-5" role="status">
          قیمت‌ها در حال به‌روزرسانی‌اند؛ تا آن زمان آخرین قیمت ذخیره‌شده نمایش داده می‌شود.
        </p>
      )}
      {catalog.freshness === "unavailable" && (
        <p className="soft rounded-[var(--r-md)] p-2.5 text-[length:var(--fs-xs)] leading-5" role="status">
          فهرست بازار هنوز دریافت نشده است. «به‌روزرسانی قیمت‌ها» را بزنید.
        </p>
      )}
      {message && (
        <p className="text-[length:var(--fs-xs)] leading-5" role="status">
          {message}
        </p>
      )}

      {/* Clean, refined two-column list of market rows */}
      {matches.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="muted text-[length:var(--fs-sm)]">نمادی با این نام پیدا نشد.</p>
        </div>
      ) : (
        <ul className="mkt-grid">
          {matches.slice(0, shown).map((row) => {
            const reference = referenceQuotes[`${row.kind}:${row.symbol}`];
            const look = kindLook(row.kind);
            return (
              <li
                key={`${row.kind}:${row.symbol}`}
                className="mkt-card"
                style={{ ["--mkt-tone" as string]: look.tone } as CSSProperties}
              >
                <div className="mkt-card-id">
                  <span className="mkt-logo-wrap">
                    <AssetLogo symbol={row.symbol} name={row.displayName} logoUrl={row.logoUrl} size={36} radius={10} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mkt-card-name-row">
                      <b className="mkt-card-name">{row.displayName}</b>
                      <span className="mkt-symbol-pill num" dir="ltr">
                        {row.symbol}
                      </span>
                    </div>
                    <span className="mkt-kind-chip">
                      {reference?.boardLabel ? `${row.kindLabel} · ${reference.boardLabel}` : row.kindLabel}
                    </span>
                  </div>
                </div>

                <div className="mkt-price-box">
                  {reference ? (
                    <ReferencePrice quote={reference} />
                  ) : row.priceTmn || row.priceUsdt ? (
                    <>
                      <div className="mkt-price-main num money-nowrap" dir="rtl">
                        {row.priceTmn ? (
                          <b>
                            <FormattedMoney value={formatMoney(row.priceTmn, "IRT")} />
                          </b>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </div>
                      <div className="mkt-price-sub num money-nowrap" dir="rtl">
                        {row.priceUsdt ? <FormattedMoney value={formatMoney(row.priceUsdt, "USDT")} /> : "—"}
                      </div>
                    </>
                  ) : (
                    <NoLivePrice />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {matches.length > shown && (
        <button type="button" className="btn btn-soft w-full" onClick={() => setShown((n) => n + PAGE)}>
          نمایش بیشتر ({toFaDigits(String(matches.length - shown))} نماد دیگر)
        </button>
      )}

      <p className="muted text-[length:var(--fs-xs)] leading-6">
        این صفحه فقط قیمت بازار را نشان می‌دهد. برای ثبت خرید یا فروش به{" "}
        <Link href="/new?type=buy" className="font-medium underline">
          ثبت تراکنش
        </Link>{" "}
        بروید.
      </p>
    </div>
  );
}
