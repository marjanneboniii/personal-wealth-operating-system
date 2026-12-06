"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { deleteMarketPriceAction, recordMarketPriceAction } from "@/app/actions/marketPrices";
import CatalogPicker from "@/components/ui/CatalogPicker";
import Icon from "@/components/ui/Icon";
import JalaliDateInput from "@/components/ui/JalaliDateInput";
import AmountInput from "@/components/ui/AmountInput";
import { AREA_BANDS } from "@/features/rwa/realEstate/market/forward";
import { MARKET_REMINDER_DAYS } from "@/features/rwa/realEstate/market/reminders";
import type { MarketSegmentSummary } from "@/features/rwa/realEstate/market/service";
import type { City, Neighborhood, PropertyType } from "@/features/rwa/realEstate/types";
import { Labeled, Result } from "./shared";
import { compactToman, faInt, jalaliDate } from "./marketFormat";

export default function MarketPriceTracker({
  cities,
  neighborhoods,
  propertyTypes,
  segments,
}: {
  cities: City[];
  neighborhoods: Neighborhood[];
  propertyTypes: PropertyType[];
  segments: MarketSegmentSummary[];
}) {
  const [state, action, pending] = useActionState(recordMarketPriceAction, null);
  const activeCities = useMemo(() => cities.filter((c) => c.isActive), [cities]);
  const activeTypes = useMemo(() => propertyTypes.filter((t) => t.isActive), [propertyTypes]);

  const [cityId, setCityId] = useState(activeCities[0]?.id ?? "");
  const [neighborhoodId, setNeighborhoodId] = useState("");
  const [propertyTypeId, setPropertyTypeId] = useState("");
  const [areaBand, setAreaBand] = useState("all");
  const [formHint, setFormHint] = useState<string | null>(null);

  const cityHoods = useMemo(
    () => neighborhoods.filter((n) => n.cityId === cityId && n.isActive),
    [neighborhoods, cityId],
  );

  const [deleting, startDelete] = useTransition();
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);

  return (
    <div className="re-panel">
      <div className="re-hint-banner">
        <span className="re-hint-icon" aria-hidden="true">
          <Icon name="info" size={16} />
        </span>
        <p className="re-hint-text">
          قیمت مرجع هر متر بازار ملک‌تان را ثبت کنید. رشد ۱ ماهه، ۳ ماهه، ۶ ماهه و سالانه از اولین ثبت هر بازار به بعد
          محاسبه می‌شود؛ ثبت ماهانه دقت را بالا نگه می‌دارد.
        </p>
      </div>

      <form
        action={action}
        className="re-form-card"
        onSubmit={(e) => {
          if (!cityId || !neighborhoodId || !propertyTypeId) {
            e.preventDefault();
            setFormHint("لطفاً شهر، محله و نوع ملک را انتخاب کنید.");
            return;
          }
          setFormHint(null);
        }}
      >
        <input type="hidden" name="cityId" value={cityId} />
        <input type="hidden" name="neighborhoodId" value={neighborhoodId} />
        <input type="hidden" name="propertyTypeId" value={propertyTypeId} />
        <input type="hidden" name="areaBand" value={areaBand} />

        <div className="re-form-card-head">
          <span className="re-form-step" aria-hidden="true">
            +
          </span>
          <div>
            <p className="re-form-sec-title">ثبت قیمت بازار</p>
            <p className="re-form-sec-sub">نرخ روز هر متر مربع برای محله و نوع ملک</p>
          </div>
        </div>

        <div className="market-form-grid">
          <CatalogPicker
            label="شهر"
            defaultIcon="globe"
            required
            value={cityId}
            placeholder="انتخاب شهر"
            options={activeCities.map((c) => ({
              id: c.id,
              label: c.nameFa,
              detail: c.code,
              searchText: `${c.nameEn} ${c.code}`,
            }))}
            onSelect={(id) => {
              setCityId(id);
              setNeighborhoodId("");
              setFormHint(null);
            }}
          />

          <CatalogPicker
            label="محله"
            defaultIcon="home"
            required
            disabled={!cityId}
            value={neighborhoodId}
            placeholder={cityId ? "انتخاب محله" : "ابتدا شهر را انتخاب کنید"}
            emptyText="برای این شهر محله‌ای ثبت نشده است."
            options={cityHoods.map((n) => ({
              id: n.id,
              label: n.nameFa,
              detail: n.code,
              searchText: `${n.nameEn} ${n.code}`,
            }))}
            onSelect={(id) => {
              setNeighborhoodId(id);
              setFormHint(null);
            }}
          />

          <CatalogPicker
            label="نوع ملک"
            defaultIcon="layers"
            required
            showAll
            value={propertyTypeId}
            placeholder="انتخاب نوع ملک"
            options={activeTypes.map((t) => ({
              id: t.id,
              label: t.nameFa,
              detail: t.code,
              searchText: `${t.nameEn} ${t.code}`,
            }))}
            onSelect={(id) => {
              setPropertyTypeId(id);
              setFormHint(null);
            }}
          />

          <CatalogPicker
            label="متراژ"
            defaultIcon="sliders"
            showAll
            value={areaBand}
            placeholder="همهٔ متراژها"
            options={AREA_BANDS.map((b) => ({
              id: b.key,
              label: b.label,
            }))}
            onSelect={setAreaBand}
          />

          <div className="market-grid-wide">
            <JalaliDateInput name="observedOn" label="تاریخ" required />
          </div>
          <div className="market-grid-wide">
            <Labeled label="قیمت مرجع هر متر (تومان)" required>
              <AmountInput className="field num" name="pricePerSqmToman" inputMode="numeric" dir="ltr" unit="toman" required />
            </Labeled>
          </div>
        </div>

        <details className="re-optional-box">
          <summary>جزئیات اختیاری — بازهٔ قیمت، تعداد نمونه، یادداشت</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Labeled label="کمترین قیمت هر متر" hint="اختیاری">
              <AmountInput className="field num" name="lowPpsqmToman" inputMode="numeric" dir="ltr" unit="toman" />
            </Labeled>
            <Labeled label="بیشترین قیمت هر متر" hint="اختیاری">
              <AmountInput className="field num" name="highPpsqmToman" inputMode="numeric" dir="ltr" unit="toman" />
            </Labeled>
            <Labeled label="تعداد نمونه" hint="اختیاری">
              <AmountInput className="field num" name="sampleCount" inputMode="numeric" showWords={false} unit="none" grouping={false} />
            </Labeled>
            <Labeled label="یادداشت" hint="اختیاری">
              <input className="field" name="note" maxLength={200} placeholder="توضیح کوتاه…" />
            </Labeled>
          </div>
        </details>

        {formHint && (
          <p className="text-[length:var(--fs-xs)] font-semibold" role="alert" style={{ color: "var(--warning)" }}>
            {formHint}
          </p>
        )}

        <div className="re-actions">
          <button className="btn btn-primary w-full sm:w-auto" disabled={pending}>
            {pending ? "در حال ثبت…" : "ثبت قیمت"}
          </button>
        </div>
        <Result state={state} />
      </form>

      <div className="re-admin-card">
        <div className="re-admin-head">
          <div className="re-admin-title-row">
            <h4 className="re-admin-title">بازارهای شما</h4>
            <span className="re-count-pill num">{faInt(segments.length)}</span>
          </div>
        </div>

        {segments.length > 0 ? (
          <>
            <ul className="re-market-cards sm:hidden">
              {segments.map((s) => (
                <li key={s.key} className="re-market-card">
                  <div className="re-market-card-top">
                    <div className="min-w-0">
                      <b className="re-market-card-title">
                        {s.neighborhoodLabel} · {s.propertyTypeLabel}
                      </b>
                      <span className="re-market-card-sub">
                        {s.cityLabel} · {s.areaBandLabel}
                      </span>
                    </div>
                    {s.daysSinceLatest >= MARKET_REMINDER_DAYS && <span className="market-chip is-low shrink-0">زمان ثبت ماهانه</span>}
                  </div>
                  <dl className="re-market-card-stats">
                    <div>
                      <dt>آخرین قیمت هر متر</dt>
                      <dd className="num">{compactToman(s.latestPpsqmToman)}</dd>
                    </div>
                    <div>
                      <dt>آخرین ثبت</dt>
                      <dd className="num">{jalaliDate(s.latestDate)}</dd>
                    </div>
                    <div>
                      <dt>شروع</dt>
                      <dd className="num">{jalaliDate(s.firstDate)}</dd>
                    </div>
                    <div>
                      <dt>تعداد ثبت</dt>
                      <dd className="num">{faInt(s.entries)}</dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    className="btn btn-ghost re-danger w-full !min-h-9 text-[length:var(--fs-xs)]"
                    disabled={deleting}
                    onClick={() => {
                      if (!window.confirm("آخرین ثبت این بازار حذف شود؟")) return;
                      startDelete(async () => setDeleteMessage((await deleteMarketPriceAction(s.latestId)).message));
                    }}
                  >
                    حذف آخرین ثبت
                  </button>
                </li>
              ))}
            </ul>

            <div className="re-table-wrap hidden sm:block">
              <table className="table re-periods">
                <thead>
                  <tr>
                    <th scope="col">بازار</th>
                    <th scope="col" className="td-num">
                      آخرین قیمت هر متر
                    </th>
                    <th scope="col" className="td-num">
                      آخرین ثبت
                    </th>
                    <th scope="col" className="td-num">
                      شروع
                    </th>
                    <th scope="col" className="td-num">
                      ثبت‌ها
                    </th>
                    <th scope="col" />
                  </tr>
                </thead>
                <tbody>
                  {segments.map((s) => (
                    <tr key={s.key}>
                      <td>
                        {s.neighborhoodLabel} · {s.propertyTypeLabel} · {s.areaBandLabel}
                        <span className="muted"> ({s.cityLabel})</span>
                      </td>
                      <td className="td-num">{compactToman(s.latestPpsqmToman)}</td>
                      <td className="td-num">
                        {jalaliDate(s.latestDate)}
                        {s.daysSinceLatest >= MARKET_REMINDER_DAYS && <span className="market-chip is-low"> زمان ثبت ماهانه</span>}
                      </td>
                      <td className="td-num">{jalaliDate(s.firstDate)}</td>
                      <td className="td-num">{faInt(s.entries)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost re-danger"
                          disabled={deleting}
                          onClick={() => {
                            if (!window.confirm("آخرین ثبت این بازار حذف شود؟")) return;
                            startDelete(async () => setDeleteMessage((await deleteMarketPriceAction(s.latestId)).message));
                          }}
                        >
                          حذف آخرین ثبت
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="re-empty-inline">هنوز قیمت بازاری ثبت نکرده‌اید.</p>
        )}
        {deleteMessage && <p className="muted re-note">{deleteMessage}</p>}
      </div>
    </div>
  );
}
