"use client";

import AmountInput from "@/components/ui/AmountInput";
import CatalogPicker from "@/components/ui/CatalogPicker";
import Icon from "@/components/ui/Icon";
import { useActionState, useMemo, useState } from "react";
import { createVehicleBrandAction, createVehicleModelAction } from "@/app/actions/registry";
import { foldPersian } from "@/features/funds/search";
import type { VehicleBrand, VehicleCatalogModel } from "@/features/rwa/vehicle/types";
import { Labeled, Result, faNum } from "./shared";

type OriginFilter = "all" | "domestic" | "imported";

const CATEGORY_OPTIONS = [
  { id: "", label: "بدون دسته", detail: "اختیاری" },
  { id: "sedan", label: "سدان", detail: "Sedan" },
  { id: "suv", label: "شاسی‌بلند / SUV", detail: "SUV" },
  { id: "crossover", label: "کراس‌اوور", detail: "Crossover" },
  { id: "hatchback", label: "هاچ‌بک", detail: "Hatchback" },
  { id: "pickup", label: "وانت / پیکاپ", detail: "Pickup" },
  { id: "van", label: "ون", detail: "Van" },
  { id: "ev", label: "برقی", detail: "EV" },
  { id: "hybrid", label: "هیبریدی", detail: "Hybrid" },
  { id: "other", label: "سایر", detail: "Other" },
];

export default function CatalogAdmin({
  brands,
  models,
}: {
  brands: VehicleBrand[];
  models: VehicleCatalogModel[];
}) {
  const [brandState, brandAction, brandPending] = useActionState(createVehicleBrandAction, null);
  const [modelState, modelAction, modelPending] = useActionState(createVehicleModelAction, null);

  const [newModelBrandId, setNewModelBrandId] = useState("");
  const [newModelCategory, setNewModelCategory] = useState("");
  const [modelHint, setModelHint] = useState<string | null>(null);
  const [brandOrigin, setBrandOrigin] = useState<"domestic" | "imported">("imported");

  const [filter, setFilter] = useState("");
  const [originFilter, setOriginFilter] = useState<OriginFilter>("all");

  const brandOriginById = useMemo(() => new Map(brands.map((b) => [b.id, b.origin])), [brands]);

  const filtered = useMemo(() => {
    const tokens = filter.split(/\s+/).map(foldPersian).filter(Boolean);
    return models.filter((m) => {
      if (originFilter !== "all" && brandOriginById.get(m.brandId) !== originFilter) return false;
      if (!tokens.length) return true;
      const hay = foldPersian(`${m.modelName} ${m.brandName} ${m.brandNameEn ?? ""} ${m.manufacturer ?? ""} ${m.category ?? ""}`);
      return tokens.every((t) => hay.includes(t));
    });
  }, [models, filter, originFilter, brandOriginById]);

  return (
    <div className="re-admin-sections">
      <div className="grid gap-3 lg:grid-cols-2">
        <details className="re-admin-add" open>
          <summary>
            <Icon name="plus" size={14} />
            <span>افزودن خودروی جدید به کاتالوگ</span>
          </summary>
          <form
            action={modelAction}
            className="re-admin-add-body"
            onSubmit={(e) => {
              if (!newModelBrandId) {
                e.preventDefault();
                setModelHint("لطفاً برند / شرکت سازنده را انتخاب کنید.");
                return;
              }
              setModelHint(null);
            }}
          >
            <input type="hidden" name="brandId" value={newModelBrandId} />
            <input type="hidden" name="category" value={newModelCategory} />
            <p className="re-form-sec-sub">پیش از ثبت، تکراری نبودن برند و نام مدل بررسی می‌شود.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <CatalogPicker
                label="برند / شرکت سازنده"
                defaultIcon="car"
                required
                value={newModelBrandId}
                placeholder="انتخاب برند"
                options={brands.map((b) => ({
                  id: b.id,
                  label: b.name,
                  detail: b.nameEn ?? (b.origin === "domestic" ? "داخلی / مونتاژی" : "وارداتی"),
                  searchText: b.nameEn ?? "",
                }))}
                onSelect={(id) => {
                  setNewModelBrandId(id);
                  setModelHint(null);
                }}
              />
              <Labeled label="نام خودرو" required>
                <input className="field" name="modelName" placeholder="مثلاً تیگو 8 پرومکس F8" required />
              </Labeled>
              <Labeled label="شرکت مونتاژکننده / واردکننده">
                <input className="field" name="manufacturer" placeholder="در صورت وجود" />
              </Labeled>
              <Labeled label="سال مدل کاتالوگ (اختیاری)">
                <AmountInput className="field num" name="modelYear" inputMode="numeric" placeholder="۲۰۲۵" showWords={false} unit="none" grouping={false} />
              </Labeled>
              <CatalogPicker
                label="دسته‌بندی خودرو"
                defaultIcon="layers"
                showAll
                value={newModelCategory}
                placeholder="انتخاب دسته‌بندی"
                options={CATEGORY_OPTIONS}
                onSelect={setNewModelCategory}
              />
              <Labeled label="توضیحات (اختیاری)">
                <input className="field" name="description" placeholder="توضیح کوتاه" />
              </Labeled>
            </div>
            {modelHint && (
              <p className="text-[length:var(--fs-xs)] font-semibold" role="alert" style={{ color: "var(--warning)" }}>
                {modelHint}
              </p>
            )}
            <div className="re-actions">
              <button className="btn btn-primary w-full sm:w-auto" disabled={modelPending}>
                {modelPending ? "در حال ثبت…" : "افزودن به کاتالوگ"}
              </button>
            </div>
            <Result state={modelState} />
          </form>
        </details>

        <details className="re-admin-add">
          <summary>
            <Icon name="car" size={14} />
            <span>افزودن برند / شرکت سازنده جدید</span>
          </summary>
          <form action={brandAction} className="re-admin-add-body">
            <input type="hidden" name="origin" value={brandOrigin} />
            <p className="re-form-sec-sub">برندهایی با ورود دستی مدل، مدل جدید کاربر را به کاتالوگ اضافه می‌کنند.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Labeled label="نام برند" required>
                <input className="field" name="name" placeholder="مثلاً چری" required />
              </Labeled>
              <Labeled label="نام لاتین (اختیاری)">
                <input className="field" name="nameEn" dir="ltr" placeholder="Chery" />
              </Labeled>
              <div>
                <span className="label">نوع ساخت</span>
                <div className="re-origin-seg" role="group" aria-label="نوع ساخت برند">
                  <button
                    type="button"
                    className={brandOrigin === "domestic" ? "is-on" : ""}
                    onClick={() => setBrandOrigin("domestic")}
                  >
                    داخلی / مونتاژی
                  </button>
                  <button
                    type="button"
                    className={brandOrigin === "imported" ? "is-on" : ""}
                    onClick={() => setBrandOrigin("imported")}
                  >
                    وارداتی
                  </button>
                </div>
              </div>
              <label className="re-check-row self-end">
                <input type="checkbox" name="allowsCustomModel" />
                <span>اجازه ورود دستی نام مدل توسط کاربر</span>
              </label>
            </div>
            <div className="re-actions">
              <button className="btn btn-soft w-full sm:w-auto" disabled={brandPending}>
                {brandPending ? "در حال ثبت…" : "افزودن برند"}
              </button>
            </div>
            <Result state={brandState} />
          </form>
        </details>
      </div>

      <section className="re-admin-card">
        <div className="re-admin-head">
          <div className="re-admin-title-row">
            <h4 className="re-admin-title">فهرست کاتالوگ</h4>
            <span className="re-count-pill num">{faNum(brands.length)} برند</span>
            <span className="re-count-pill num">{faNum(filtered.length)} خودرو</span>
          </div>
          <div className="re-search-input w-full sm:w-64">
            <Icon name="search" size={14} />
            <input
              type="search"
              className="field"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="جستجوی برند یا خودرو…"
              aria-label="جستجوی برند یا خودرو"
            />
            {filter && (
              <button type="button" className="re-search-clear" aria-label="پاک کردن جستجوی کاتالوگ" onClick={() => setFilter("")}>
                <Icon name="x" size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="re-filter-pills" role="group" aria-label="فیلتر نوع ساخت">
          <button type="button" className="re-filter-pill" data-on={originFilter === "all"} onClick={() => setOriginFilter("all")}>
            همه
          </button>
          <button type="button" className="re-filter-pill" data-on={originFilter === "domestic"} onClick={() => setOriginFilter("domestic")}>
            داخلی / مونتاژی
          </button>
          <button type="button" className="re-filter-pill" data-on={originFilter === "imported"} onClick={() => setOriginFilter("imported")}>
            وارداتی
          </button>
        </div>

        <ul className="re-catalog-cards sm:hidden">
          {filtered.slice(0, 200).map((m) => (
            <li key={m.id} className="re-catalog-card">
              <div className="min-w-0 flex-1">
                <b className="re-catalog-model">{m.modelName}</b>
                {(m.manufacturer || m.category) && (
                  <span className="re-catalog-meta">{[m.manufacturer, m.category].filter(Boolean).join(" · ")}</span>
                )}
              </div>
              <span className="re-brand-pill">{m.brandName}</span>
            </li>
          ))}
          {!filtered.length && <li className="re-empty-inline">موردی یافت نشد.</li>}
        </ul>

        <div className="re-table-wrap hidden sm:block max-h-80 overflow-auto">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">برند</th>
                <th scope="col">نام خودرو</th>
                <th scope="col">سازنده / مونتاژکننده</th>
                <th scope="col">دسته</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 400).map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap text-[length:var(--fs-xs)]">{m.brandName}</td>
                  <td className="text-[length:var(--fs-xs)] font-medium">{m.modelName}</td>
                  <td className="muted text-[length:var(--fs-xs)]">{m.manufacturer ?? "—"}</td>
                  <td className="muted text-[length:var(--fs-xs)]">{m.category ?? "—"}</td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={4} className="muted py-6 text-center text-[length:var(--fs-xs)]">
                    موردی یافت نشد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
