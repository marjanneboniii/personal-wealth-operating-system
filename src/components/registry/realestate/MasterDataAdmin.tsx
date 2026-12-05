"use client";

import { useActionState, useMemo, useState } from "react";
import type { RealEstateResult } from "@/app/actions/realEstate";
import {
  createCityAction,
  createNeighborhoodAction,
  createPropertyTypeAction,
  setCityActiveAction,
  setNeighborhoodActiveAction,
  setPropertyTypeActiveAction,
  updateCityAction,
  updateNeighborhoodAction,
  updatePropertyTypeAction,
} from "@/app/actions/realEstate";
import Icon from "@/components/ui/Icon";
import type { City, Neighborhood, PropertyType } from "@/features/rwa/realEstate/types";
import { Labeled, faNum } from "./shared";

type MasterAction = (previous: RealEstateResult | null, form: FormData) => Promise<RealEstateResult>;

function AddForm({
  action,
  title,
  fields,
  hiddenFields,
}: {
  action: MasterAction;
  title: string;
  fields: { name: string; label: string; placeholder?: string; dir?: "ltr" | "rtl"; required?: boolean }[];
  hiddenFields?: { name: string; value: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <details className="re-admin-add">
      <summary>
        <Icon name="plus" size={14} />
        <span>{title}</span>
      </summary>
      <form action={formAction} className="re-admin-add-body">
        {hiddenFields?.map((h) => (
          <input key={h.name} type="hidden" name={h.name} value={h.value} />
        ))}
        <div className="grid gap-3 sm:grid-cols-3">
          {fields.map((f) => (
            <Labeled key={f.name} label={f.label} required={f.required}>
              <input className="field" name={f.name} dir={f.dir} placeholder={f.placeholder} required={f.required} />
            </Labeled>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-primary w-full sm:w-auto !py-2 text-[length:var(--fs-xs)]" disabled={pending}>
            {pending ? "در حال ثبت…" : "افزودن"}
          </button>
          {state && <span className="text-[length:var(--fs-xs)] font-semibold">{state.message}</span>}
        </div>
      </form>
    </details>
  );
}

function ToggleForm({ action, id, isActive }: { action: MasterAction; id: string; isActive: boolean }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="isActive" value={isActive ? "on" : "off"} />
      <button
        className="re-status-pill"
        data-active={isActive ? "true" : "false"}
        disabled={pending}
        title={isActive ? "کلیک: غیرفعال کردن" : "کلیک: فعال کردن"}
      >
        {isActive ? "فعال" : "غیرفعال"}
      </button>
      {state && <span className="muted text-[length:var(--fs-xs)]">{state.message}</span>}
    </form>
  );
}

function RenameForm({ action, id, initial, withEn = true }: { action: MasterAction; id: string; initial: string; withEn?: boolean }) {
  const [state, formAction, pending] = useActionState(action, null);
  const [editing, setEditing] = useState(false);
  if (!editing) {
    return (
      <button type="button" className="re-rename-trigger" onClick={() => setEditing(true)}>
        اصلاح نام
      </button>
    );
  }
  return (
    <form action={formAction} className="re-rename-box">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="nameFa" defaultValue={initial} className="field !py-1.5 text-[length:var(--fs-xs)]" placeholder="نام فارسی" required />
        {withEn && <input name="nameEn" defaultValue={initial} className="field !py-1.5 text-[length:var(--fs-xs)]" dir="ltr" placeholder="English name" />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary !min-h-8 !px-3 !py-1 text-[length:var(--fs-xs)]" disabled={pending}>
          ذخیره
        </button>
        <button type="button" className="btn btn-ghost !min-h-8 !px-3 !py-1 text-[length:var(--fs-xs)]" onClick={() => setEditing(false)}>
          بستن
        </button>
        {state && <span className="muted text-[length:var(--fs-xs)]">{state.message}</span>}
      </div>
    </form>
  );
}

function Code({ children }: { children: string }) {
  return (
    <span className="re-code-chip font-mono" dir="ltr">
      {children}
    </span>
  );
}

/**
 * مدیریت Master Data املاک — فقط مدیر:
 * شهر جدید · غیرفعال‌سازی · اصلاح نام؛ محله برای هر شهر؛ نوع ملک جدید.
 * همه‌چیز Dynamic است و بدون تغییر Schema انجام می‌شود.
 */
export default function MasterDataAdmin({
  cities,
  neighborhoods,
  propertyTypes,
}: {
  cities: City[];
  neighborhoods: Neighborhood[];
  propertyTypes: PropertyType[];
}) {
  const [adminCityId, setAdminCityId] = useState(cities[0]?.id ?? "");
  const [cityQuery, setCityQuery] = useState("");
  const cityNeighborhoods = neighborhoods.filter((n) => n.cityId === adminCityId);

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) =>
        c.nameFa.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q),
    );
  }, [cities, cityQuery]);

  return (
    <div className="re-admin-sections">
      {/* ── Cities ── */}
      <section className="re-admin-card">
        <div className="re-admin-head">
          <div className="re-admin-title-row">
            <h4 className="re-admin-title">شهرها</h4>
            <span className="re-count-pill num">{faNum(cities.length)}</span>
          </div>
          <div className="re-search-input w-full sm:w-56">
            <Icon name="search" size={14} />
            <input
              className="field"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="جستجوی شهر…"
            />
          </div>
        </div>

        <AddForm
          action={createCityAction}
          title="افزودن شهر جدید"
          fields={[
            { name: "nameFa", label: "نام فارسی", required: true },
            { name: "nameEn", label: "نام انگلیسی", dir: "ltr", required: true },
            { name: "code", label: "کد داخلی", dir: "ltr", required: true, placeholder: "AHZ" },
          ]}
        />

        <div className="re-admin-list">
          {filteredCities.map((c) => (
            <div key={c.id} className="re-admin-item">
              <div className="re-admin-item-id">
                <b className="re-admin-item-name">{c.nameFa}</b>
                <span className="muted text-[length:var(--fs-xs)]" dir="ltr">
                  {c.nameEn}
                </span>
                <Code>{c.code}</Code>
              </div>
              <div className="re-admin-item-actions">
                <ToggleForm action={setCityActiveAction} id={c.id} isActive={c.isActive} />
                <RenameForm action={updateCityAction} id={c.id} initial={c.nameFa} />
              </div>
            </div>
          ))}
          {!filteredCities.length && <p className="re-empty-inline">شهری با این نام یافت نشد.</p>}
        </div>
      </section>

      {/* ── Neighborhoods per city ── */}
      <section className="re-admin-card">
        <div className="re-admin-head">
          <div className="re-admin-title-row">
            <h4 className="re-admin-title">مناطق / محله‌ها</h4>
            <span className="re-count-pill num">{faNum(cityNeighborhoods.length)}</span>
          </div>
          <div className="w-full sm:w-56">
            <select className="field" aria-label="انتخاب شهر" value={adminCityId} onChange={(e) => setAdminCityId(e.target.value)}>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameFa} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <AddForm
          action={createNeighborhoodAction}
          title="افزودن محله به این شهر"
          hiddenFields={[{ name: "cityId", value: adminCityId }]}
          fields={[
            { name: "nameFa", label: "نام فارسی", required: true },
            { name: "nameEn", label: "نام انگلیسی", dir: "ltr", required: true },
            { name: "code", label: "کد داخلی", dir: "ltr", required: true, placeholder: "KPE" },
          ]}
        />

        <div className="re-admin-grid">
          {cityNeighborhoods.map((n) => (
            <div key={n.id} className="re-admin-item">
              <div className="re-admin-item-id">
                <b className="re-admin-item-name">{n.nameFa}</b>
                <span className="muted text-[length:var(--fs-xs)]" dir="ltr">
                  {n.nameEn}
                </span>
                <Code>{n.code}</Code>
              </div>
              <div className="re-admin-item-actions">
                <ToggleForm action={setNeighborhoodActiveAction} id={n.id} isActive={n.isActive} />
                <RenameForm action={updateNeighborhoodAction} id={n.id} initial={n.nameFa} />
              </div>
            </div>
          ))}
          {!cityNeighborhoods.length && <p className="re-empty-inline">برای این شهر محله‌ای ثبت نشده است.</p>}
        </div>
      </section>

      {/* ── Property types ── */}
      <section className="re-admin-card">
        <div className="re-admin-head">
          <div className="re-admin-title-row">
            <h4 className="re-admin-title">انواع ملک</h4>
            <span className="re-count-pill num">{faNum(propertyTypes.length)}</span>
          </div>
        </div>

        <AddForm
          action={createPropertyTypeAction}
          title="افزودن نوع ملک جدید"
          fields={[
            { name: "nameFa", label: "نام فارسی", required: true },
            { name: "nameEn", label: "نام انگلیسی", dir: "ltr", required: true },
            { name: "code", label: "کد داخلی", dir: "ltr", required: true, placeholder: "APT" },
          ]}
        />

        <div className="re-admin-grid">
          {propertyTypes.map((p) => (
            <div key={p.id} className="re-admin-item">
              <div className="re-admin-item-id">
                <b className="re-admin-item-name">{p.nameFa}</b>
                <span className="muted text-[length:var(--fs-xs)]" dir="ltr">
                  {p.nameEn}
                </span>
                <Code>{p.code}</Code>
              </div>
              <div className="re-admin-item-actions">
                <ToggleForm action={setPropertyTypeActiveAction} id={p.id} isActive={p.isActive} />
                <RenameForm action={updatePropertyTypeAction} id={p.id} initial={p.nameFa} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="re-hint-banner">
        <span className="re-hint-icon" aria-hidden="true">
          <Icon name="info" size={16} />
        </span>
        <p className="re-hint-text">
          این کدها شناسه‌های داخلی دادهٔ پایه‌اند و برای جست‌وجو و یکپارچگی شهر، محله و نوع ملک استفاده می‌شوند. شناسهٔ
          دارایی مستقل و به‌شکل عددی کوتاه (مانند <Code>001</Code>) توسط سیستم تولید می‌شود.
        </p>
      </div>
    </div>
  );
}
