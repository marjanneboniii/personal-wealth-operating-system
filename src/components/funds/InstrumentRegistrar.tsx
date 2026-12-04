"use client";

/**
 * جستجو → انتخاب → پیش‌نمایش → ثبت نهایی — the flow the brief specifies for
 * every searchable category (بخش ۲).
 *
 * TWO FAMILIES, ONE FLOW. The registrar now covers صندوق AND سهام بورسی.
 * `InstrumentKind` already had `"stock"`, `ensureInstrumentClassId` already
 * seeded a «سهام» asset class, and the onboarding checklist already sent
 * «سهام بورسی» here — but the UI could only ever register `"fund"`, so that
 * checklist item led to a page that did not do the thing it promised. The
 * family switch below is that missing half, not a new subsystem.
 *
 * The preview step is not decoration. Registering the wrong instrument is easy
 * — «زر» and «زرفام» differ by three letters, «فارس» is a petrochemical while
 * «پارس» is another one entirely — and a mis-registered identity later carries
 * real transactions, so the confirmation names it in full and states plainly
 * what registration does and does not do. A user who thinks this step recorded
 * their holding would go on believing their net worth is complete when it is
 * not.
 *
 * Search is client-side against a bundled catalogue: it is a few dozen entries
 * per family, so a round trip per keystroke would be slower and would not
 * survive the unreliable connections this audience actually has.
 */
import Link from "next/link";
import CatalogPicker from "@/components/ui/CatalogPicker";
import { useMemo, useState, useTransition } from "react";
import Icon from "@/components/ui/Icon";
import { registerInstrumentAction, type RegisterInstrumentResult } from "@/app/actions/funds";
import { FUND_KIND_MARKS, FUND_SYMBOL_MARKS } from "@/components/ui/AssetTypeMarks";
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

const FUND_TABS: { key: FundKind | "all"; label: string }[] = [
  { key: "all", label: "همه" },
  { key: "gold", label: FUND_KIND_LABELS.gold },
  { key: "fixed_income", label: FUND_KIND_LABELS.fixed_income },
  { key: "etf", label: FUND_KIND_LABELS.etf },
  { key: "commodity", label: FUND_KIND_LABELS.commodity },
  { key: "retirement", label: FUND_KIND_LABELS.retirement },
];

const STOCK_TABS: { key: StockSector | "all"; label: string }[] = [
  { key: "all", label: "همه" },
  { key: "banking", label: STOCK_SECTOR_LABELS.banking },
  { key: "metals", label: STOCK_SECTOR_LABELS.metals },
  { key: "refining", label: STOCK_SECTOR_LABELS.refining },
  { key: "auto", label: STOCK_SECTOR_LABELS.auto },
  { key: "tech", label: STOCK_SECTOR_LABELS.tech },
  { key: "pharma", label: STOCK_SECTOR_LABELS.pharma },
  { key: "holding", label: STOCK_SECTOR_LABELS.holding },
  { key: "other", label: STOCK_SECTOR_LABELS.other },
];

type Registered = { symbol: string; name: string; created: boolean; family: Family };

/** One row of either catalogue, flattened so the list renders once. */
type Row = { symbol: string; name: string; groupLabel: string; kind?: FundKind };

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
 * the same optical weight as the fund marks (see AssetTypeMarks' design
 * contract). Deliberately NOT a per-company logo: no Tehran-exchange emblem
 * exists in this repo, and scraping ninety trademarked marks to render them at
 * 30px would break the one thing that makes a mixed list readable.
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
        {/* A rising line with its two turning points marked — the only chart
            shape that still reads as «سهم» rather than «نمودار» at 24px. */}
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

  // Both catalogues are flattened to one row shape so the result list, the
  // preview and the confirm path exist once rather than twice.
  const results = useMemo<Row[]>(() => {
    if (isStock) {
      return searchStocks("", {
        sector: sector === "all" ? undefined : sector,
        limit: 10000,
      }).map((s) => ({ symbol: s.symbol, name: s.name, groupLabel: s.sectorLabel }));
    }
    return searchFunds("", {
      kind: fundKind === "all" ? undefined : fundKind,
      limit: 10000,
    }).map((f) => ({ symbol: f.symbol, name: f.name, groupLabel: f.kindLabel, kind: f.kind }));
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
          setDone((prev) => [{ symbol, name, created: res.created ?? false, family }, ...prev]);
          // Return to catalogue selection after the confirmed registration.
          setSelected(null);
        })
        .catch(() => setError("ثبت ناموفق بود. دوباره تلاش کنید."));
    });
  };

  const noun = isStock ? "سهم" : "صندوق";

  return (
    <div className="space-y-4">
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
              className="card flex flex-wrap items-center justify-between gap-2 p-3 text-[length:var(--fs-xs)]"
              style={{ color: "var(--positive)" }}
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

      {/* ── Family switch — the first decision, because every label and every
             tab below depends on the answer. ── */}
      {!selected && (
        <div className="seg" role="group" aria-label="نوع دارایی">
          <button
            type="button"
            onClick={() => switchFamily("fund")}
            className={family === "fund" ? "seg-on" : ""}
            aria-pressed={family === "fund"}
          >
            صندوق سرمایه‌گذاری
          </button>
          <button
            type="button"
            onClick={() => switchFamily("stock")}
            className={family === "stock" ? "seg-on" : ""}
            aria-pressed={family === "stock"}
          >
            سهام بورسی
          </button>
        </div>
      )}

      {/* ── Step 3: preview and confirm ── */}
      {selected ? (
        <div className="card space-y-3 p-4">
          <p className="muted text-[length:var(--fs-xs)]">پیش‌نمایش پیش از ثبت</p>
          <div className="flex items-center gap-3">
            {selected.kind ? <FundKindMark kind={selected.kind} symbol={selected.symbol} size={36} /> : <StockMark size={36} />}
            <div className="min-w-0">
              <p className="text-[length:var(--fs-md)] font-bold">{selected.name}</p>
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
          {/* ── Step 1: search, filtered by sub-group ── */}
          <div className="flex flex-wrap gap-1.5">
            {isStock
              ? STOCK_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={sector === tab.key}
                    className={
                      sector === tab.key
                        ? "btn btn-primary !min-h-9 !px-3 text-[length:var(--fs-xs)]"
                        : "btn btn-ghost !min-h-9 !px-3 text-[length:var(--fs-xs)]"
                    }
                    onClick={() => setSector(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))
              : FUND_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={fundKind === tab.key}
                    className={
                      fundKind === tab.key
                        ? "btn btn-primary !min-h-9 !px-3 text-[length:var(--fs-xs)]"
                        : "btn btn-ghost !min-h-9 !px-3 text-[length:var(--fs-xs)]"
                    }
                    onClick={() => setFundKind(tab.key)}
                  >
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
              label: row.name,
              detail: row.groupLabel,
              searchText: row.symbol,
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
