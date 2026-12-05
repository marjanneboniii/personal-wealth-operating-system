"use client";

import { useMemo, useState } from "react";
import type { VehicleDashboardItem, VehiclePortfolioSummary } from "@/features/rwa/vehicle/dto";
import type { VehicleBrand, VehicleCatalogModel } from "@/features/rwa/vehicle/types";
import Icon from "@/components/ui/Icon";
import { AutomobileLogo } from "@/components/ui/IranLogo";
import type { PickerAccount } from "@/components/ui/AccountPicker";
import RealAssetQuickAdd from "@/components/registry/RealAssetQuickAdd";
import { foldPersian } from "@/features/funds/search";
import CatalogAdmin from "./CatalogAdmin";
import VehicleCard from "./VehicleCard";
import VehicleForm from "./VehicleForm";
import { DeltaPct, DeltaToman, Hint, Toman, Usd, faNum, yearLabel } from "./shared";

type Tab = "vehicles" | "add" | "catalog";

export default function VehicleModule({
  brands,
  models,
  dashboard,
  summary,
  ownerName,
  payoutAccounts = [],
  bankAccounts = [],
}: {
  bankAccounts?: PickerAccount[];
  brands: VehicleBrand[];
  models: VehicleCatalogModel[];
  dashboard: VehicleDashboardItem[];
  summary: VehiclePortfolioSummary;
  ownerName: string;
  payoutAccounts?: { id: string; name: string; symbol: string | null }[];
}) {
  const items = useMemo(() => (Array.isArray(dashboard) ? dashboard : []), [dashboard]);
  const [tab, setTab] = useState<Tab>(items.length ? "vehicles" : "add");
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [addMode, setAddMode] = useState<"quick" | "full">("quick");

  const filteredItems = useMemo(() => {
    const tokens = query.split(/\s+/).map(foldPersian).filter(Boolean);
    if (!tokens.length) return items;
    return items.filter((item) => {
      const { vehicle } = item;
      const haystack = foldPersian(
        `${vehicle.brand} ${vehicle.model} ${vehicle.year ?? ""} ${item.holding?.label ?? ""}`,
      );
      return tokens.every((t) => haystack.includes(t));
    });
  }, [items, query]);

  const subtitle =
    summary.count > 0
      ? summary.soldCount > 0
        ? `${faNum(summary.activeCount)} خودرو · ${faNum(summary.soldCount)} فروخته‌شده`
        : `${faNum(summary.activeCount)} خودرو`
      : null;

  return (
    <section className="card re-module" data-kind="vehicle" aria-labelledby="vehicle-module-title">
      <header className="re-head">
        <div className="re-head-id min-w-0">
          <span className="re-head-icon" aria-hidden="true">
            <Icon name="car" size={18} />
          </span>
          <div className="min-w-0">
            <h2 id="vehicle-module-title" className="re-title">
              خودرو
            </h2>
            {subtitle && <p className="re-subtitle">{subtitle}</p>}
          </div>
        </div>
        <div className="seg" role="group" aria-label="بخش خودرو">
          <button type="button" onClick={() => setTab("vehicles")} className={tab === "vehicles" ? "seg-on" : ""} aria-pressed={tab === "vehicles"}>
            خودروهای من
          </button>
          <button type="button" onClick={() => setTab("add")} className={tab === "add" ? "seg-on" : ""} aria-pressed={tab === "add"}>
            افزودن خودرو
          </button>
          <button type="button" onClick={() => setTab("catalog")} className={tab === "catalog" ? "seg-on" : ""} aria-pressed={tab === "catalog"}>
            کاتالوگ
          </button>
        </div>
      </header>

      {tab === "vehicles" && (
        <div className="re-body">
          {summary.activeCount > 0 && (
            <dl className="metric-strip re-summary">
              <div>
                <dt>ارزش روز خودروها</dt>
                <dd>
                  <Toman value={summary.totalCurrentToman} />
                </dd>
                <dd className="re-sub">
                  <Usd value={summary.totalCurrentUsd} />
                </dd>
              </div>
              <div>
                <dt>قیمت خرید</dt>
                <dd>
                  <Toman value={summary.totalPurchaseToman} />
                </dd>
                <dd className="re-sub">
                  <Usd value={summary.totalPurchaseUsd} />
                </dd>
              </div>
              <div>
                <dt>سود / زیان تحقق‌نیافته</dt>
                <dd>
                  <DeltaToman value={summary.totalGainToman} />
                </dd>
                <dd className="re-dual-pills">
                  <span className="re-dual-pill" data-tone={Number(summary.roiToman ?? 0) > 0 ? "up" : Number(summary.roiToman ?? 0) < 0 ? "down" : "flat"}>
                    <span className="re-dual-lbl">تومانی</span>
                    <DeltaPct value={summary.roiToman} />
                  </span>
                  <span className="re-dual-pill" data-tone={Number(summary.roiUsd ?? 0) > 0 ? "up" : Number(summary.roiUsd ?? 0) < 0 ? "down" : "flat"}>
                    <span className="re-dual-lbl">دلاری</span>
                    <DeltaPct value={summary.roiUsd} />
                  </span>
                </dd>
              </div>
            </dl>
          )}

          {summary.soldCount > 0 && (
            <p className="re-realised-note">
              سود / زیان تحقق‌یافتهٔ خودروهای فروخته‌شده: <DeltaToman value={summary.realisedGainToman} />
            </p>
          )}

          {summary.unvaluedCount > 0 && (
            <Hint tone="warn">{faNum(summary.unvaluedCount)} خودرو هنوز ارزش‌گذاری ندارد و در ارزش روز محاسبه نمی‌شود.</Hint>
          )}

          {items.length === 0 ? (
            <div className="re-empty">
              <span className="re-empty-icon" aria-hidden="true">
                <Icon name="car" size={22} />
              </span>
              <p className="re-empty-title">هنوز خودرویی ثبت نشده است</p>
              <p className="muted">خودرو را جست‌وجو کنید و با + اضافه کنید؛ معادل دلاری خودکار محاسبه می‌شود.</p>
              <button type="button" className="btn btn-primary" onClick={() => setTab("add")}>
                افزودن خودرو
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
                    placeholder="جستجوی خودرو بر اساس برند، مدل، سال یا پلاک…"
                    aria-label="جستجوی خودرو"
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
                <p className="re-empty-inline mx-4 mb-4">خودرویی با این مشخصات پیدا نشد.</p>
              ) : (
                <ul className="re-list" aria-label="فهرست خودروها">
                  {filteredItems.map((item) => {
                    const { vehicle, valuation, gains } = item;
                    const open = openId === vehicle.id;
                    const sold = vehicle.status === "sold";
                    const value = sold ? vehicle.salePriceToman : valuation.currentValueToman;
                    const valueUsd = sold ? vehicle.saleValueUsd : valuation.currentValueUsd;
                    const meta = [yearLabel(vehicle.year), item.holding?.label, sold ? "فروخته‌شده" : null].filter(Boolean);
                    return (
                      <li key={vehicle.id} className={open ? "re-row is-open" : "re-row"}>
                        <button
                          type="button"
                          className="re-row-head"
                          onClick={() => setOpenId(open ? null : vehicle.id)}
                          aria-expanded={open}
                          aria-controls={`vehicle-detail-${vehicle.id}`}
                        >
                          <AutomobileLogo name={vehicle.brand} size={32} />
                          <span className="re-row-main">
                            <span className="re-row-title">{`${vehicle.brand} ${vehicle.model}`}</span>
                            <span className="re-row-meta">{meta.join(" · ")}</span>
                          </span>
                          <span className="re-row-value">
                            {value ? <Toman value={value} /> : <span className="muted re-row-delta">بدون ارزش‌گذاری</span>}
                            {valueUsd && (
                              <span className="re-row-usd muted">
                                <Usd value={valueUsd} />
                              </span>
                            )}
                            {(gains.roiToman || gains.roiUsd) && (
                              <span className="re-row-deltas">
                                {gains.roiToman && (
                                  <span className="re-mini-pill" data-tone={Number(gains.roiToman) > 0 ? "up" : Number(gains.roiToman) < 0 ? "down" : "flat"}>
                                    تومانی <DeltaPct value={gains.roiToman} />
                                  </span>
                                )}
                                {gains.roiUsd && (
                                  <span className="re-mini-pill" data-tone={Number(gains.roiUsd) > 0 ? "up" : Number(gains.roiUsd) < 0 ? "down" : "flat"}>
                                    دلاری <DeltaPct value={gains.roiUsd} />
                                  </span>
                                )}
                              </span>
                            )}
                          </span>
                          <span className="re-chevron" aria-hidden="true" />
                        </button>
                        {open && (
                          <div id={`vehicle-detail-${vehicle.id}`} className="re-row-body">
                            <VehicleCard item={item} payoutAccounts={payoutAccounts} />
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
          <div className="re-mode-tabs" role="tablist" aria-label="حالت افزودن خودرو">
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
            <RealAssetQuickAdd kind="vehicle" bankAccounts={bankAccounts} />
          ) : (
            <div className="re-form-card">
              <div className="re-form-card-head">
                <span className="re-form-step" aria-hidden="true">
                  <Icon name="car" size={14} />
                </span>
                <div className="min-w-0">
                  <h3 className="re-form-card-title">ثبت خودرو با جزئیات کامل</h3>
                  <p className="re-form-card-sub">انتخاب برند و مدل، پلاک، کارکرد و نرخ دستی ارزش‌گذاری</p>
                </div>
              </div>
              <VehicleForm brands={brands} models={models} ownerName={ownerName} bankAccounts={bankAccounts} />
            </div>
          )}
        </div>
      )}

      {tab === "catalog" && (
        <div className="re-body">
          <CatalogAdmin brands={brands} models={models} />
        </div>
      )}
    </section>
  );
}
