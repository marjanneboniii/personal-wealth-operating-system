"use client";

import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import { useActionState, useMemo, useState } from "react";
import { createVehicleBrandAction, createVehicleModelAction } from "@/app/actions/registry";
import type { VehicleBrand, VehicleCatalogModel } from "@/features/rwa/vehicle/types";
import { Labeled, Result, faNum } from "./shared";

/**
 * کاتالوگ خودرو — کاملاً Dynamic.
 * افزودن برند و خودروی جدید بدون تغییر ساختار دیتابیس یا کد؛
 * ثبت تکراری (همان برند + همان نام) قبل از ایجاد رکورد بررسی و رد می‌شود.
 */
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

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.modelName.toLowerCase().includes(q) ||
        m.brandName.toLowerCase().includes(q) ||
        (m.brandNameEn ?? "").toLowerCase().includes(q),
    );
  }, [models, filter]);

  return (
    <div className="re-admin-sections">
      <div className="grid gap-4 lg:grid-cols-2">
        <form action={modelAction} className="re-admin-card">
          <div className="re-form-card-head">
            <span className="re-form-step" aria-hidden="true">+</span>
            <div>
              <h4 className="re-form-sec-title">افزودن خودروی جدید به کاتالوگ</h4>
              <p className="re-form-sec-sub">پیش از ثبت، تکراری نبودن برند و نام مدل بررسی می‌شود.</p>
            </div>
          </div>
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

        <form action={brandAction} className="re-admin-card">
          <div className="re-form-card-head">
            <span className="re-form-step" aria-hidden="true">
              <Icon name="car" size={14} />
            </span>
            <div>
              <h4 className="re-form-sec-title">افزودن برند / شرکت سازنده جدید</h4>
              <p className="re-form-sec-sub">برندهایی با ورود دستی مدل، مدل جدید کاربر را به کاتالوگ اضافه می‌کنند.</p>
            </div>
          </div>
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
      </div>

      <section className="re-admin-card">
        <div className="re-admin-head">
          <div className="re-admin-title-row">
            <h4 className="re-admin-title">فهرست کاتالوگ</h4>
            <span className="re-count-pill num">{faNum(brands.length)} برند</span>
            <span className="re-count-pill num">{faNum(models.length)} خودرو</span>
          </div>
          <div className="re-search-input w-full sm:w-64">
            <Icon name="search" size={14} />
            <input
              className="field"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="جستجوی برند یا خودرو…"
            />
          </div>
        </div>

        {/* PWA mobile cards */}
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

        {/* Web table */}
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
