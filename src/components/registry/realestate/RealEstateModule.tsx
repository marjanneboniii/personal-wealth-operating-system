"use client";

import { useMemo, useState } from "react";
import type { RealEstateDashboardItem, RealEstatePortfolioSummary } from "@/features/rwa/realEstate/service";
import type { MarketSegmentSummary, PropertyMarketView } from "@/features/rwa/realEstate/market/service";
import type { City, Neighborhood, PropertyType } from "@/features/rwa/realEstate/types";
import Icon from "@/components/ui/Icon";
import { RealEstateLogo } from "@/components/ui/IranLogo";
import type { PickerAccount } from "@/components/ui/AccountPicker";
import RealAssetQuickAdd from "@/components/registry/RealAssetQuickAdd";
import type { MarketReminder } from "@/features/rwa/realEstate/market/reminders";
import { foldPersian } from "@/features/funds/search";
import MarketPriceTracker from "./MarketPriceTracker";
import MasterDataAdmin from "./MasterDataAdmin";
import RealEstateCard from "./RealEstateCard";
import RealEstateForm from "./RealEstateForm";
import { DeltaPct, DeltaToman, Hint, Toman, Usd, faNum } from "./shared";

type Tab = "list" | "add" | "market" | "master";

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

const EMPTY_SUMMARY: RealEstatePortfolioSummary = {
  count: 0,
  unvaluedCount: 0,
  totalCurrentToman: "0",
  totalCurrentUsd: "0",
  totalPurchaseToman: "0",
  totalPurchaseUsd: "0",
  totalGainToman: "0",
  totalGainUsd: "0",
  roiToman: null,
  roiUsd: null,
};

function asSummary(value: unknown): RealEstatePortfolioSummary {
  if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY_SUMMARY;
  const s = value as Partial<RealEstatePortfolioSummary>;
  return typeof s.count === "number" ? (s as RealEstatePortfolioSummary) : EMPTY_SUMMARY;
}

function asRecord<T>(value: unknown): Record<string, T> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, T>) : {};
}

export default function RealEstateModule({
  dashboard,
  summary,
  cities,
  neighborhoods,
  propertyTypes,
  bankAccounts = [],
  marketViews,
  marketSegments,
  marketReminders,
  canManageMasterData = false,
}: {
  bankAccounts?: PickerAccount[];
  dashboard?: RealEstateDashboardItem[] | null;
  summary?: RealEstatePortfolioSummary | null;
  cities?: City[] | null;
  neighborhoods?: Neighborhood[] | null;
  propertyTypes?: PropertyType[] | null;
  ownerName?: string;
  fxRate?: string | null;
  marketViews?: Record<string, PropertyMarketView> | null;
  marketSegments?: MarketSegmentSummary[] | null;
  marketReminders?: MarketReminder[] | null;
  canManageMasterData?: boolean;
}) {
  const items = useMemo(() => asArray<RealEstateDashboardItem>(dashboard), [dashboard]);
  const totals = asSummary(summary);
  const views = asRecord<PropertyMarketView>(marketViews);
  const reminders = asArray<MarketReminder>(marketReminders);
  const cityList = asArray<City>(cities);
  const neighborhoodList = asArray<Neighborhood>(neighborhoods);
  const propertyTypeList = asArray<PropertyType>(propertyTypes);

  const [tab, setTab] = useState<Tab>(items.length ? "list" : "add");
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [addMode, setAddMode] = useState<"quick" | "full">("quick");

  const filteredItems = useMemo(() => {
    const tokens = query.split(/\s+/).map(foldPersian).filter(Boolean);
    if (!tokens.length) return items;
    return items.filter((item) => {
      const haystack = foldPersian(
        `${item.label} ${item.propertyTypeNameFa ?? item.propertyType ?? ""} ${item.neighborhoodNameFa ?? item.area ?? ""} ${item.cityNameFa ?? item.cityNameEn ?? ""} ${item.sizeSqm ?? ""}`,
      );
      return tokens.every((t) => haystack.includes(t));
    });
  }, [items, query]);

  return (
    <section className="card re-module" data-kind="property" aria-labelledby="re-module-title">
      <header className="re-head">
        <div className="re-head-id min-w-0">
          <span className="re-head-icon" aria-hidden="true">
            <Icon name="home" size={18} />
          </span>
          <div className="min-w-0">
            <h2 id="re-module-title" className="re-title">
              املاک
            </h2>
            {totals.count > 0 && <p className="re-subtitle">{`${faNum(totals.count)} ملک ثبت‌شده`}</p>}
          </div>
        </div>
        <div className="seg" role="group" aria-label="بخش املاک">
          <button type="button" onClick={() => setTab("list")} className={tab === "list" ? "seg-on" : ""} aria-pressed={tab === "list"}>
            املاک من
          </button>
          <button type="button" onClick={() => setTab("add")} className={tab === "add" ? "seg-on" : ""} aria-pressed={tab === "add"}>
            ثبت ملک
          </button>
          <button type="button" onClick={() => setTab("market")} className={tab === "market" ? "seg-on" : ""} aria-pressed={tab === "market"}>
            قیمت بازار
          </button>
          {canManageMasterData && (
            <button type="button" onClick={() => setTab("master")} className={tab === "master" ? "seg-on" : ""} aria-pressed={tab === "master"}>
              داده پایه
            </button>
          )}
        </div>
      </header>

      {tab === "list" && (
        <div className="re-body">
          {totals.count > 0 && (
            <dl className="metric-strip re-summary">
              <div>
                <dt>ارزش روز املاک</dt>
                <dd>
                  <Toman value={totals.totalCurrentToman} />
                </dd>
                <dd className="re-sub">
                  <Usd value={totals.totalCurrentUsd} />
                </dd>
              </div>
              <div>
                <dt>قیمت خرید</dt>
                <dd>
                  <Toman value={totals.totalPurchaseToman} />
                </dd>
                <dd className="re-sub">
                  <Usd value={totals.totalPurchaseUsd} />
                </dd>
              </div>
              <div>
                <dt>سود / زیان تحقق‌نیافته</dt>
                <dd>
                  <DeltaToman value={totals.totalGainToman} />
                </dd>
                <dd className="re-dual-pills">
                  <span className="re-dual-pill" data-tone={Number(totals.roiToman ?? 0) > 0 ? "up" : Number(totals.roiToman ?? 0) < 0 ? "down" : "flat"}>
                    <span className="re-dual-lbl">تومانی</span>
                    <DeltaPct value={totals.roiToman} />
                  </span>
                  <span className="re-dual-pill" data-tone={Number(totals.roiUsd ?? 0) > 0 ? "up" : Number(totals.roiUsd ?? 0) < 0 ? "down" : "flat"}>
                    <span className="re-dual-lbl">دلاری</span>
                    <DeltaPct value={totals.roiUsd} />
                  </span>
                </dd>
              </div>
            </dl>
          )}

          {totals.unvaluedCount > 0 && (
            <Hint tone="warn">{faNum(totals.unvaluedCount)} ملک هنوز ارزش‌گذاری ندارد و در ارزش روز محاسبه نمی‌شود.</Hint>
          )}

          {reminders.length > 0 && (
            <Hint tone="warn">
              {reminders
                .map((r) =>
                  r.status === "missing"
                    ? `«${r.label}» هنوز قیمت بازار ندارد`
                    : `قیمت بازار «${r.label}» ${faNum(r.daysSinceLatest)} روز است به‌روز نشده`,
                )
                .join("؛ ")}
              .{" "}
              <button type="button" className="re-link" onClick={() => setTab("market")}>
                ثبت قیمت بازار
              </button>
            </Hint>
          )}

          {items.length === 0 ? (
            <div className="re-empty">
              <span className="re-empty-icon" aria-hidden="true">
                <Icon name="home" size={22} />
              </span>
              <p className="re-empty-title">هنوز ملکی ثبت نشده است</p>
              <p className="muted">محله را جست‌وجو کنید و با + اضافه کنید؛ معادل دلاری خودکار محاسبه می‌شود.</p>
              <button className="btn btn-primary" onClick={() => setTab("add")}>
                ثبت ملک
              </button>
            </div>
          ) : (
            <>
              <div className="re-search-bar">
                <div className="re-search-input flex-1">
                  <Icon name="search" size={15} />
                  <input
                    type="search"
                    className="field"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="جستجوی ملک بر اساس نام، شهر، محله یا نوع…"
                    aria-label="جستجوی ملک"
                  />
                  {query && (
                    <button type="button" className="re-search-clear" aria-label="پاک کردن جستجو" onClick={() => setQuery("")}>
                      <Icon name="x" size={14} />
                    </button>
                  )}
                </div>
                {query && <span className="re-count-pill num">{faNum(filteredItems.length)} مورد</span>}
              </div>

              {filteredItems.length === 0 ? (
                <p className="re-empty-inline mx-4 mb-4">ملکی با این مشخصات پیدا نشد.</p>
              ) : (
                <ul className="re-list" aria-label="فهرست املاک">
                  {filteredItems.map((item) => {
                    const open = openId === item.id;
                    const meta = [
                      item.propertyTypeNameFa ?? item.propertyType,
                      item.neighborhoodNameFa ?? item.area,
                      item.cityNameFa ?? item.cityNameEn,
                      item.sizeSqm ? `${faNum(item.sizeSqm)} متر` : null,
                    ].filter(Boolean);
                    return (
                      <li key={item.id} className={open ? "re-row is-open" : "re-row"}>
                        <button
                          type="button"
                          className="re-row-head"
                          onClick={() => setOpenId(open ? null : item.id)}
                          aria-expanded={open}
                          aria-controls={`re-detail-${item.id}`}
                        >
                          <RealEstateLogo size={32} />
                          <span className="re-row-main">
                            <span className="re-row-title">{item.label}</span>
                            <span className="re-row-meta">{meta.join(" · ")}</span>
                          </span>
                          <span className="re-row-value">
                            <Toman value={item.currentValueToman} />
                            <span className="re-row-usd muted">
                              <Usd value={item.currentValueUsd} />
                            </span>
                            <span className="re-row-deltas">
                              <span className="re-mini-pill" data-tone={Number(item.performance.roiToman ?? 0) > 0 ? "up" : Number(item.performance.roiToman ?? 0) < 0 ? "down" : "flat"}>
                                تومانی <DeltaPct value={item.performance.roiToman} />
                              </span>
                              <span className="re-mini-pill" data-tone={Number(item.performance.roiUsd ?? 0) > 0 ? "up" : Number(item.performance.roiUsd ?? 0) < 0 ? "down" : "flat"}>
                                دلاری <DeltaPct value={item.performance.roiUsd} />
                              </span>
                            </span>
                          </span>
                          <span className="re-chevron" aria-hidden="true" />
                        </button>
                        {open && (
                          <div id={`re-detail-${item.id}`} className="re-row-body">
                            <RealEstateCard item={item} marketView={views[item.id]} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      {tab === "add" && (
        <div className="re-body re-add-body">
          <div className="re-mode-tabs" role="tablist" aria-label="حالت ثبت ملک">
            <button
              type="button"
              role="tab"
              aria-selected={addMode === "quick"}
              className={addMode === "quick" ? "re-mode-tab is-on" : "re-mode-tab"}
              onClick={() => setAddMode("quick")}
            >
              ثبت سریع
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={addMode === "full"}
              className={addMode === "full" ? "re-mode-tab is-on" : "re-mode-tab"}
              onClick={() => setAddMode("full")}
            >
              ثبت با جزئیات کامل
            </button>
          </div>
          {addMode === "quick" ? (
            <RealAssetQuickAdd kind="property" bankAccounts={bankAccounts} />
          ) : (
            <div className="re-form-card">
              <div className="re-form-card-head">
                <span className="re-form-step" aria-hidden="true">
                  <Icon name="home" size={14} />
                </span>
                <div className="min-w-0">
                  <h3 className="re-form-card-title">ثبت ملک با جزئیات کامل</h3>
                  <p className="re-form-card-sub">انتخاب شهر و محله، نشانی، طبقه، شماره سند و نرخ دستی</p>
                </div>
              </div>
              <RealEstateForm cities={cityList} neighborhoods={neighborhoodList} propertyTypes={propertyTypeList} bankAccounts={bankAccounts} />
            </div>
          )}
        </div>
      )}

      {tab === "market" && (
        <div className="re-body">
          <MarketPriceTracker
            cities={cityList}
            neighborhoods={neighborhoodList}
            propertyTypes={propertyTypeList}
            segments={asArray<MarketSegmentSummary>(marketSegments)}
          />
        </div>
      )}

      {tab === "master" && canManageMasterData && (
        <div className="re-body">
          <MasterDataAdmin cities={cityList} neighborhoods={neighborhoodList} propertyTypes={propertyTypeList} />
        </div>
      )}
    </section>
  );
}
