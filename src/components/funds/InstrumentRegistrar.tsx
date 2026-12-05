"use client";

/**
 * جستجو → انتخاب → پیش‌نمایش → ثبت نهایی — the flow the brief specifies for
 * every searchable category (بخش ۲).
 */
import Link from "next/link";
import CatalogPicker from "@/components/ui/CatalogPicker";
import { useMemo, useState, useTransition } from "react";
import Icon from "@/components/ui/Icon";
import { registerInstrumentAction, type RegisterInstrumentResult } from "@/app/actions/funds";
import { FUND_KIND_MARKS, FUND_SYMBOL_MARKS } from "@/components/ui/AssetTypeMarks";
import { persianAssetName } from "@/lib/format";
import {
  FUND_KIND_LABELS,
  STOCK_SECTOR_LABELS,
  searchFunds,
  searchStocks,
  type FundKind,
  type StockSector,
} from "@/features/funds/search";

/** Which family the user is registering. Decides catalogue, tabs and copy. */
type Family = "fund" | "stock";

const FUND_TABS: { key: FundKind | "all"; label: string; tone: string }[] = [
  { key: "all", label: "همه", tone: "#0f8a7c" },
  { key: "gold", label: FUND_KIND_LABELS.gold, tone: "#b87a1a" },
  { key: "fixed_income", label: FUND_KIND_LABELS.fixed_income, tone: "#0e7490" },
  { key: "etf", label: FUND_KIND_LABELS.etf, tone: "#2d64b3" },
  { key: "commodity", label: FUND_KIND_LABELS.commodity, tone: "#7c3aed" },
  { key: "retirement", label: FUND_KIND_LABELS.retirement, tone: "#0f889e" },
];

const STOCK_TABS: { key: StockSector | "all"; label: string; tone: string }[] = [
  { key: "all", label: "همه", tone: "#2d64b3" },
  { key: "banking", label: STOCK_SECTOR_LABELS.banking, tone: "#0f8a7c" },
  { key: "metals", label: STOCK_SECTOR_LABELS.metals, tone: "#b87a1a" },
  { key: "refining", label: STOCK_SECTOR_LABELS.refining, tone: "#be123c" },
  { key: "auto", label: STOCK_SECTOR_LABELS.auto, tone: "#d97706" },
  { key: "tech", label: STOCK_SECTOR_LABELS.tech, tone: "#5b5bd6" },
  { key: "pharma", label: STOCK_SECTOR_LABELS.pharma, tone: "#0e7490" },
  { key: "holding", label: STOCK_SECTOR_LABELS.holding, tone: "#0f889e" },
  { key: "other", label: STOCK_SECTOR_LABELS.other, tone: "#475569" },
];

type Registered = { symbol: string; name: string; created: boolean; family: Family };

/** One row of either catalogue, flattened so the list renders once. */
type Row = { symbol: string; name: string; displayName: string; groupLabel: string; kind?: FundKind };

/** Plate-wrapped kind mark, so every row shares one 30px silhouette. */
function FundKindMark({ kind, symbol, size }: { kind: FundKind; symbol?: string; size: number }) {
  const Mark = (symbol ? FUND_SYMBOL_MARKS[symbol.trim()] : undefined) ?? FUND_KIND_MARKS[kind];
  if (!Mark) return null;
  return (
    <span
      className="inline-flex shrink-0 overflow-hidden"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
      aria-hidden="true"
    >
      <Mark size={size} />
    </span>
  );
}

/**
 * سهام — a single mark for the whole family, on the same white plate and at
 * the same optical weight as the fund marks.
 */
function StockMark({ size }: { size: number }) {
  return (
    <span
      className="inline-flex shrink-0 overflow-hidden"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
      aria-hidden="true"
    >
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="48" height="48" rx="12" fill="var(--paper-000)" />
        <path
          d="M12.5 31.5l7.5-7.8 5.6 4.9 10.4-11.4"
          stroke="var(--ink-800)"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx="20" cy="23.7" r="2.6" fill="var(--ink-800)" />
        <circle cx="25.6" cy="28.6" r="2.6" fill="var(--ink-800)" />
      </svg>
    </span>
  );
}

export type InstrumentRegistrarProps = {
  onRegistered?: (result: {
    symbol: string;
    name: string;
    kind: Family;
    fundKind?: FundKind;
    account: NonNullable<RegisterInstrumentResult["account"]>;
  }) => void;
};

export default function InstrumentRegistrar({ onRegistered }: InstrumentRegistrarProps = {}) {
  const [family, setFamily] = useState<Family>("fund");
  const [fundKind, setFundKind] = useState<FundKind | "all">("all");
  const [sector, setSector] = useState<StockSector | "all">("all");
  const [selected, setSelected] = useState<Row | null>(null);
  const [done, setDone] = useState<Registered[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const isStock = family === "stock";

  const results = useMemo<Row[]>(() => {
    if (isStock) {
      return searchStocks("", {
        sector: sector === "all" ? undefined : sector,
        limit: 10000,
      }).map((s) => ({
        symbol: s.symbol,
        name: s.name,
        displayName: persianAssetName(s.symbol, s.name),
        groupLabel: s.sectorLabel,
      }));
    }
    return searchFunds("", {
      kind: fundKind === "all" ? undefined : fundKind,
      limit: 10000,
    }).map((f) => ({
      symbol: f.symbol,
      name: f.name,
      displayName: persianAssetName(f.symbol, f.name),
      groupLabel: f.kindLabel,
      kind: f.kind,
    }));
  }, [isStock, fundKind, sector]);

  const switchFamily = (next: Family) => {
    setFamily(next);
    setSelected(null);
    setError(null);
  };

  const confirm = (symbol: string, name: string, fundKindValue?: FundKind) => {
    setError(null);
    startSaving(() => {
      registerInstrumentAction(family, symbol, name)
        .then((res) => {
          if (!res.ok) {
            setError(res.message ?? "ثبت ناموفق بود.");
            return;
          }
          if (onRegistered && res.account) {
            onRegistered({ symbol, name, kind: family, fundKind: fundKindValue, account: res.account });
            return;
          }
          setDone((prev) => [
            { symbol, name: persianAssetName(symbol, name), created: res.created ?? false, family },
            ...prev,
          ]);
          setSelected(null);
        })
        .catch(() => setError("ثبت ناموفق بود. دوباره تلاش کنید."));
    });
  };

  const noun = isStock ? "سهم" : "صندوق";

  return (
    <div className="reg-panel space-y-4">
      {error && (
        <div
          role="alert"
          className="card p-3 text-[length:var(--fs-sm)]"
          style={{ borderColor: "var(--negative)", color: "var(--negative)" }}
        >
          {error}
        </div>
      )}

      {done.length > 0 && (
        <ul className="space-y-1.5">
          {done.map((d) => (
            <li
              key={`${d.family}-${d.symbol}`}
              className="reg-done-banner"
            >
              <span className="flex items-center gap-2">
                <Icon name="check" size={15} />
                <span>
                  <strong>{d.name}</strong> {d.created ? "ثبت شد" : "از قبل ثبت شده بود"}
                </span>
              </span>
              <Link href="/new?type=buy" className="btn btn-primary !min-h-9 !px-3 text-[length:var(--fs-xs)]">
                ثبت خرید این {d.family === "stock" ? "سهم" : "صندوق"}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!selected && (
        <div className="reg-family-tabs" role="group" aria-label="نوع دارایی">
          <button
            type="button"
            onClick={() => switchFamily("fund")}
            data-on={family === "fund" ? "true" : undefined}
            className="reg-family-tab"
            style={{ ["--rf-tone" as string]: "#0f8a7c" }}
            aria-pressed={family === "fund"}
          >
            <Icon name="portfolio" size={15} />
            صندوق سرمایه‌گذاری
          </button>
          <button
            type="button"
            onClick={() => switchFamily("stock")}
            data-on={family === "stock" ? "true" : undefined}
            className="reg-family-tab"
            style={{ ["--rf-tone" as string]: "#2d64b3" }}
            aria-pressed={family === "stock"}
          >
            <Icon name="chart" size={15} />
            سهام بورسی
          </button>
        </div>
      )}

      {selected ? (
        <div className="reg-preview-card space-y-3">
          <span className="reg-preview-kicker">پیش‌نمایش پیش از ثبت</span>
          <div className="flex items-center gap-3">
            {selected.kind ? <FundKindMark kind={selected.kind} symbol={selected.symbol} size={40} /> : <StockMark size={40} />}
            <div className="min-w-0">
              <p className="text-[length:var(--fs-md)] font-bold">{selected.displayName}</p>
              <p className="muted mt-1 text-[length:var(--fs-xs)]">
                نماد <strong>{selected.symbol}</strong> · {selected.groupLabel}
              </p>
            </div>
          </div>
          <p className="muted text-[length:var(--fs-xs)] leading-6">
            با ثبت، این {noun} به فهرست دارایی‌های شما اضافه می‌شود ولی هنوز{" "}
            <strong>مقدار یا خریدی</strong> برایش ثبت نشده است. خرید را از بخش تراکنش‌ها با تاریخ و
            مبلغ واقعی وارد کنید تا در ارزش خالص حساب شود.
          </p>
          <p className="muted text-[length:var(--fs-xs)] leading-6">
            قیمت این {noun} فعلاً <strong>دستی</strong> به‌روزرسانی می‌شود؛ اتصال زندهٔ{" "}
            {isStock ? "قیمت بورس" : "NAV"} هنوز برقرار نیست.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary !min-h-11"
              disabled={saving}
              onClick={() => confirm(selected.symbol, selected.name)}
            >
              تأیید و ثبت نهایی
            </button>
            <button
              type="button"
              className="btn btn-ghost !min-h-11"
              disabled={saving}
              onClick={() => setSelected(null)}
            >
              انصراف
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="reg-filter-strip">
            {isStock
              ? STOCK_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={sector === tab.key}
                    data-on={sector === tab.key ? "true" : undefined}
                    className="reg-filter-pill"
                    style={{ ["--pill-tone" as string]: tab.tone }}
                    onClick={() => setSector(tab.key)}
                  >
                    <span className="reg-filter-dot" aria-hidden="true" />
                    {tab.label}
                  </button>
                ))
              : FUND_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={fundKind === tab.key}
                    data-on={fundKind === tab.key ? "true" : undefined}
                    className="reg-filter-pill"
                    style={{ ["--pill-tone" as string]: tab.tone }}
                    onClick={() => setFundKind(tab.key)}
                  >
                    <span className="reg-filter-dot" aria-hidden="true" />
                    {tab.label}
                  </button>
                ))}
          </div>

          {saving && onRegistered && (
            <p className="muted text-[length:var(--fs-xs)]" role="status">
              در حال انتخاب و آماده‌سازی حساب دارایی…
            </p>
          )}
          <CatalogPicker
            label={isStock ? "انتخاب سهام بورسی" : "انتخاب صندوق"}
            options={results.map((row) => ({
              id: row.symbol,
              label: row.displayName,
              detail: row.groupLabel,
              searchText: `${row.symbol} ${row.name}`,
              mark: row.kind ? <FundKindMark kind={row.kind} symbol={row.symbol} size={30} /> : <StockMark size={30} />,
            }))}
            onSelect={(symbol) => {
              const row = results.find((r) => r.symbol === symbol);
              if (!row) return;
              if (onRegistered) {
                confirm(row.symbol, row.name, row.kind);
              } else {
                setSelected(row);
              }
            }}
          />
        </>
      )}
    </div>
  );
}
