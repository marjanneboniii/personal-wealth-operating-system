"use client";

import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import { useActionState, useMemo, useState } from "react";
import { createVehicleBrandAction, createVehicleModelAction } from "@/app/actions/registry";
import { foldPersian } from "@/features/funds/search";
import type { VehicleBrand, VehicleCatalogModel } from "@/features/rwa/vehicle/types";
import { Labeled, Result, faNum } from "./shared";

type OriginFilter = "all" | "domestic" | "imported";

export default function CatalogAdmin({
  brands,
  models,
}: {
  brands: VehicleBrand[];
  models: VehicleCatalogModel[];
}) {
  const [brandState, brandAction, brandPending] = useActionState(createVehicleBrandAction, null);
  const [modelState, modelAction, modelPending] = useActionState(createVehicleModelAction, null);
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
        <details className="re-admin-add">
          <summary>
            <Icon name="plus" size={14} />
            <span>افزودن خودروی جدید به کاتالوگ</span>
          </summary>
          <form action={modelAction} className="re-admin-add-body">
            <p className="re-form-sec-sub">پیش از ثبت، تکراری نبودن برند و نام مدل بررسی می‌شود.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Labeled label="برند / شرکت سازنده" required>
                <select className="field" name="brandId" required defaultValue="">
                  <option value="">— انتخاب برند —</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {b.nameEn ? ` · ${b.nameEn}` : ""}
                    </option>
                  ))}
                </select>
              </Labeled>
              <Labeled label="نام خودرو" required>
                <input className="field" name="modelName" placeholder="مثلاً تیگو 8 پرومکس F8" required />
              </Labeled>
              <Labeled label="شرکت مونتاژکننده / واردکننده">
                <input className="field" name="manufacturer" placeholder="در صورت وجود" />
              </Labeled>
              <Labeled label="سال مدل کاتالوگ (اختیاری)">
                <AmountInput className="field num" name="modelYear" inputMode="numeric" placeholder="۲۰۲۵" showWords={false} unit="none" grouping={false} />
              </Labeled>
              <Labeled label="دسته‌بندی خودرو">
                <select className="field" name="category" defaultValue="">
                  <option value="">بدون دسته</option>
                  <option value="sedan">سدان</option>
                  <option value="suv">شاسی‌بلند / SUV</option>
                  <option value="crossover">کراس‌اوور</option>
                  <option value="hatchback">هاچ‌بک</option>
                  <option value="pickup">وانت / پیکاپ</option>
                  <option value="van">ون</option>
                  <option value="ev">برقی</option>
                  <option value="hybrid">هیبریدی</option>
                  <option value="other">سایر</option>
                </select>
              </Labeled>
              <Labeled label="توضیحات (اختیاری)">
                <input className="field" name="description" placeholder="توضیح کوتاه" />
              </Labeled>
            </div>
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
            <p className="re-form-sec-sub">برندهایی با ورود دستی مدل، مدل جدید کاربر را به کاتالوگ اضافه می‌کنند.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Labeled label="نام برند" required>
                <input className="field" name="name" placeholder="مثلاً چری" required />
              </Labeled>
              <Labeled label="نام لاتین (اختیاری)">
                <input className="field" name="nameEn" dir="ltr" placeholder="Chery" />
              </Labeled>
              <Labeled label="نوع">
                <select className="field" name="origin" defaultValue="imported">
                  <option value="domestic">تولید داخل / مونتاژی</option>
                  <option value="imported">وارداتی</option>
                </select>
              </Labeled>
              <label className="flex items-center gap-2 self-end pb-1 text-[length:var(--fs-xs)]">
                <input type="checkbox" name="allowsCustomModel" />
                اجازه ورود دستی نام مدل توسط کاربر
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
                  <span className="re-catalog-meta">
                    {[m.manufacturer, m.category].filter(Boolean).join(" · ")}
                  </span>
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
