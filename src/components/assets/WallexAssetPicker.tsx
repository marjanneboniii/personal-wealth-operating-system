"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { registerWallexAssetAction, type MarketCatalogLoadResult, type RegisterMarketAssetResult } from "@/app/actions/pricing";
import { rankMarketRows, type MarketRow } from "@/features/pricing/marketSearch";
import { MARKET_KIND_ORDER, WALLEX_KIND_LABELS } from "@/features/pricing/wallexKinds";
import AssetLogo from "@/components/ui/AssetLogo";
import Icon from "@/components/ui/Icon";
import NoLivePrice from "./NoLivePrice";
import { formatMoney, toFaDigits } from "@/lib/format";
import { loadMarketCatalog, refreshMarketCatalog, subscribeMarketCatalog } from "./marketCatalogClient";

type Props = {
  onRegistered?: (result: {
    symbol: string;
    displayName: string;
    accountId?: string;
    account?: RegisterMarketAssetResult["account"];
    row: MarketRow;
  }) => void;
  onPick?: (asset: MarketRow) => void;
  kind?: string;
  kinds?: readonly string[];
  exclude?: readonly string[];
  actionLabel?: string;
  hideFootnote?: boolean;
  limit?: number;
};

/** Cohesive per-family accent colors for chips, dots, and asset rows. */
const KIND_TONES: Record<string, string> = {
  all: "#6d28d9",
  crypto: "#0d9488",
  stablecoin: "#0284c7",
  tokenized_stock: "#4f46e5",
  stock: "#4f46e5",
  index: "#2563eb",
  commodity: "#d97706",
  bond: "#475569",
  gold: "#ca8a04",
  metal: "#ca8a04",
};

function toneForKind(k: string): string {
  return KIND_TONES[k] ?? "#6d28d9";
}

export default function WallexAssetPicker({
  onRegistered,
  onPick,
  kind,
  kinds,
  exclude,
  actionLabel = "ثبت",
  hideFootnote = false,
  limit = 60,
}: Props) {
  const [catalog, setCatalog] = useState<MarketCatalogLoadResult | null>(null);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [activeKind, setActiveKind] = useState<string>(kind ?? "all");
  const [refreshing, setRefreshing] = useState(false);
  const [registering, setRegistering] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadMarketCatalog().then((result) => {
      if (alive) setCatalog(result);
    });
    const unsubscribe = subscribeMarketCatalog((result) => setCatalog(result));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const rows = useMemo(() => catalog?.rows ?? [], [catalog]);
  const kindsKey = kinds ? kinds.join(",") : "";
  const allowed = useMemo(
    () => (kind ? [kind] : kindsKey ? kindsKey.split(",") : null),
    [kind, kindsKey],
  );

  const tabs = useMemo(() => {
    const present = new Set(rows.map((r) => r.kind));
    return MARKET_KIND_ORDER.filter((k) => present.has(k) && (!allowed || allowed.includes(k))).map((k) => ({
      key: k as string,
      label: WALLEX_KIND_LABELS[k],
    }));
  }, [rows, allowed]);

  const matches = useMemo(() => {
    const effective = activeKind === "all" ? allowed ?? undefined : [activeKind];
    const excluded = exclude?.length ? new Set(exclude) : null;
    const ranked = rankMarketRows(rows, deferredQuery, { kinds: effective });
    return excluded ? ranked.filter((r) => !excluded.has(r.symbol)) : ranked;
  }, [rows, deferredQuery, activeKind, allowed, exclude]);
  const [extraPages, setExtraPages] = useState(0);
  const visible = matches.slice(0, limit * (extraPages + 1));

  const refresh = async () => {
    setRefreshing(true);
    setMessage(null);
    const result = await refreshMarketCatalog();
    if (result.rows.length > 0) setCatalog(result);
    setMessage(result.message ?? null);
    setRefreshing(false);
  };

  const register = async (asset: MarketRow) => {
    if (onPick) {
      onPick(asset);
      return;
    }
    setRegistering(asset.symbol);
    setMessage(null);
    const response = await registerWallexAssetAction(asset.symbol);
    setMessage(response.message ?? null);
    setRegistering(null);
    if (response.ok) {
      onRegistered?.({
        symbol: asset.symbol,
        displayName: asset.displayName,
        accountId: response.account?.id,
        account: response.account,
        row: asset,
      });
    }
  };

  const loading = catalog === null;

  return (
    <div className="mkp" dir="rtl">
      {!kind && tabs.length > 1 && (
        <div className="mkp-tabs" role="group" aria-label="نوع دارایی">
          {[{ key: "all", label: "همه" }, ...tabs].map((tab) => (
            <button
              key={tab.key}
              type="button"
              aria-pressed={activeKind === tab.key}
              className="mkp-tab"
              style={{ ["--mkp-c" as string]: toneForKind(tab.key) }}
              onClick={() => {
                setActiveKind(tab.key);
                setExtraPages(0);
              }}
            >
              <span className="mkp-tab-dot" aria-hidden="true" />
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div className="mkp-search">
        <Icon name="search" size={16} />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setExtraPages(0);
          }}
          placeholder="جست‌وجو در دارایی‌ها (اختیاری)"
          aria-label="جست‌وجوی دارایی"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            className="mkp-search-clear"
            aria-label="پاک کردن جست‌وجو"
            onClick={() => {
              setQuery("");
              setExtraPages(0);
            }}
          >
            <Icon name="x" size={14} />
          </button>
        )}
      </div>

      <div className="mkp-toolbar">
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="mkp-refresh"
        >
          <Icon name="refresh" size={14} />
          {refreshing ? "در حال به‌روزرسانی…" : "به‌روزرسانی قیمت‌ها"}
        </button>
        <span className="mkp-count num">
          {loading ? "در حال بارگذاری…" : `${toFaDigits(String(matches.length))} نماد`}
        </span>
      </div>

      {catalog?.freshness === "stale" && (
        <p className="mkp-banner" role="status">
          <Icon name="info" size={15} />
          <span>قیمت‌ها در حال به‌روزرسانی‌اند؛ تا آن زمان آخرین قیمت ذخیره‌شده نمایش داده می‌شود.</span>
        </p>
      )}
      {catalog?.freshness === "unavailable" && (
        <p className="mkp-banner" role="status">
          <Icon name="info" size={15} />
          <span>فهرست بازار هنوز دریافت نشده است. «به‌روزرسانی قیمت‌ها» را بزنید.</span>
        </p>
      )}

      <ul className="mkp-list">
        {visible.map((asset) => {
          const tone = toneForKind(asset.kind);
          return (
            <li key={asset.symbol} className="min-w-0">
              <button
                type="button"
                disabled={registering !== null}
                onClick={() => register(asset)}
                className="mkp-row"
                style={{ ["--mkp-c" as string]: tone }}
              >
                <span className="mkp-logo">
                  <AssetLogo symbol={asset.symbol} name={asset.displayName} logoUrl={asset.logoUrl} size={28} radius={8} />
                </span>
                <span className="mkp-main">
                  <span className="mkp-title-line">
                    <b className="mkp-name">{asset.displayName}</b>
                    <span className="mkp-symbol num" dir="ltr">{asset.symbol}</span>
                    <span className="mkp-kind">{asset.kindLabel}</span>
                  </span>
                  {asset.priceTmn || asset.priceUsdt ? (
                    <span className="mkp-prices">
                      <span className="num" dir="rtl">
                        {asset.priceTmn ? <b className="mkp-price-main">{formatMoney(asset.priceTmn, "IRT")}</b> : <span className="muted">—</span>}
                      </span>
                      {asset.priceUsdt && (
                        <span className="mkp-price-sub num" dir="rtl">
                          {formatMoney(asset.priceUsdt, "USDT")}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="mt-0.5 flex">
                      <NoLivePrice />
                    </span>
                  )}
                </span>
                <span className="mkp-cta">{registering === asset.symbol ? "…" : actionLabel}</span>
              </button>
            </li>
          );
        })}
        {!loading && visible.length === 0 && (
          <li className="muted p-4 text-center text-[length:var(--fs-xs)]">نمادی با این نام پیدا نشد.</li>
        )}
        {loading && <li className="muted p-4 text-center text-[length:var(--fs-xs)]">در حال بارگذاری…</li>}
        {matches.length > visible.length && (
          <li className="pt-1 text-center">
            <button
              type="button"
              className="btn btn-ghost w-full !min-h-11 rounded-xl text-[length:var(--fs-xs)]"
              onClick={() => setExtraPages((n) => n + 1)}
            >
              نمایش دارایی‌های بیشتر · {toFaDigits(String(matches.length - visible.length))} مورد
            </button>
          </li>
        )}
      </ul>

      {message && (
        <p className="muted text-[length:var(--fs-xs)] leading-5" role="status">
          {message}
        </p>
      )}

      {!hideFootnote && (
        <p className="muted text-[length:var(--fs-xs)] leading-5">
          با ثبت، این دارایی به فهرست شما اضافه می‌شود ولی هنوز <strong>مقدار یا ارزشی ندارد</strong>؛
          برای ورود به دارایی‌ها، خرید را با مقدار و قیمت واقعی ثبت کنید.
        </p>
      )}
    </div>
  );
}
