"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import CatalogPicker from "@/components/ui/CatalogPicker";
import AccountPicker, { type PickerAccount } from "@/components/ui/AccountPicker";
import {
  previewRealEstateIdentityAction,
  previewRealEstateUsdAction,
  saveRealEstateAction,
} from "@/app/actions/realEstate";
import JalaliDateInput from "@/components/ui/JalaliDateInput";
import AmountInput from "@/components/ui/AmountInput";
import { formatMoney, toFaDigits } from "@/lib/format";
import type { City, Neighborhood, PropertyType } from "@/features/rwa/realEstate/types";
import { Labeled, Result } from "./shared";

type UsdPreview = { usd: string; rate: string; effectiveDate: string; source: string; isExact: boolean } | null;

const RATE_SOURCE_LABEL: Record<string, string> = {
  exact: "نرخ ثبت‌شده همان تاریخ",
  historical: "نرخ بازار آزاد دلار در همان روز (تاریخچه)",
  nearest: "نزدیک‌ترین نرخ ثبت‌شده قبل از تاریخ",
  current: "نرخ جاری کاربر (برای آن تاریخ نرخی ثبت نشده است)",
  fallback: "نرخ پیش‌فرض سیستم",
  manual: "نرخ واردشده به‌صورت دستی",
};

function digitsOnly(v: string) {
  return v.replace(/[^\d]/g, "");
}

/**
 * فرم ثبت ملک — دارایی واقعی → ملک.
 *
 * ❌ هیچ فیلد آزاد برای نام دارایی، شناسه، شهر، محله یا نوع ملک وجود ندارد.
 * ✅ شهر → محله → نوع ملک از Master Data انتخاب می‌شوند (کاوش‌گر مرحله‌ای).
 * ✅ نام و شناسه کوتاه توسط سیستم تولید و به‌صورت زنده پیش‌نمایش می‌شوند.
 * ✅ تاریخ‌ها فقط شمسی وارد می‌شوند؛ میلادی خودکار محاسبه می‌شود.
 * ✅ معادل دلاری با نرخِ همان تاریخِ تملک/ارزش‌گذاری محاسبه می‌شود.
 */
export default function RealEstateForm({
  cities,
  neighborhoods,
  propertyTypes,
  bankAccounts = [],
}: {
  cities: City[];
  neighborhoods: Neighborhood[];
  propertyTypes: PropertyType[];
  /** Toman bank accounts a property bought now may be paid from. */
  bankAccounts?: PickerAccount[];
}) {
  const [state, action, pending] = useActionState(saveRealEstateAction, null);

  const activeCities = cities.filter((c) => c.isActive);
  const [paymentAccountId, setPaymentAccountId] = useState("");
  const [cityId, setCityId] = useState(activeCities[0]?.id ?? "");
  const [neighborhoodId, setNeighborhoodId] = useState("");
  const [propertyTypeId, setPropertyTypeId] = useState("");

  const cityNeighborhoods = useMemo(() => neighborhoods.filter((n) => n.cityId === cityId && n.isActive), [neighborhoods, cityId]);

  const [acquisitionIso, setAcquisitionIso] = useState("");
  const [valuationIso, setValuationIso] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [currentValue, setCurrentValue] = useState("");
  const [manualValuationRate, setManualValuationRate] = useState("");

  const [identity, setIdentity] = useState<{ assetName?: string; label?: string; sequence?: number } | null>(null);
  const [purchasePreview, setPurchasePreview] = useState<UsdPreview>(null);
  const [valuationPreview, setValuationPreview] = useState<UsdPreview>(null);
  const [loadingIdentity, setLoadingIdentity] = useState(false);
  const [loadingPurchase, setLoadingPurchase] = useState(false);
  const [loadingValuation, setLoadingValuation] = useState(false);

  /* پیش‌نمایش نام و شناسه کوتاه تولیدشده */
  const canPreviewIdentity = !!cityId && !!neighborhoodId && !!propertyTypeId;
  useEffect(() => {
    if (!canPreviewIdentity) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoadingIdentity(true);
      try {
        const res = await previewRealEstateIdentityAction(cityId, neighborhoodId, propertyTypeId);
        if (!cancelled && res.ok) setIdentity(res);
      } catch {
        /* keep previous preview */
      } finally {
        if (!cancelled) setLoadingIdentity(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [canPreviewIdentity, cityId, neighborhoodId, propertyTypeId]);

  /* پیش‌نمایش معادل دلاری قیمت خرید — نرخ تاریخ تملک */
  const cleanPurchase = digitsOnly(purchasePrice);
  const canPreviewPurchase = !!cleanPurchase && !!acquisitionIso;
  useEffect(() => {
    if (!canPreviewPurchase) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoadingPurchase(true);
      try {
        const res = await previewRealEstateUsdAction(cleanPurchase, acquisitionIso, undefined, true);
        if (!cancelled) setPurchasePreview(res.ok ? res : null);
      } catch {
        /* keep previous preview */
      } finally {
        if (!cancelled) setLoadingPurchase(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [canPreviewPurchase, cleanPurchase, acquisitionIso]);

  /* پیش‌نمایش معادل دلاری ارزش فعلی — نرخ تاریخ ارزش‌گذاری */
  const cleanCurrent = digitsOnly(currentValue);
  const canPreviewValuation = !!cleanCurrent && !!valuationIso;
  useEffect(() => {
    if (!canPreviewValuation) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoadingValuation(true);
      try {
        const res = await previewRealEstateUsdAction(cleanCurrent, valuationIso, digitsOnly(manualValuationRate) || undefined);
        if (!cancelled) setValuationPreview(res.ok ? res : null);
      } catch {
        /* keep previous preview */
      } finally {
        if (!cancelled) setLoadingValuation(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [canPreviewValuation, cleanCurrent, valuationIso, manualValuationRate]);

  /* پیش‌نمایش معتبر فقط وقتی ورودی‌های لازم موجود باشند (اشتقاقی — بدون پاک‌کردن state). */
  const identityPreview = canPreviewIdentity ? identity : null;
  const purchaseUsdPreview = canPreviewPurchase ? purchasePreview : null;
  const valuationUsdPreview = canPreviewValuation ? valuationPreview : null;

  return (
    <form action={action} className="re-form-sections">
      <input type="hidden" name="cityId" value={cityId} />
      <input type="hidden" name="neighborhoodId" value={neighborhoodId} />
      <input type="hidden" name="propertyTypeId" value={propertyTypeId} />

      <section className="re-form-section">
        <div className="re-form-sec-head">
          <span className="re-form-step" aria-hidden="true">۱</span>
          <div>
            <h3 className="re-form-sec-title">موقعیت و نوع ملک</h3>
            <p className="re-form-sec-sub">شهر، محله و نوع ملک را از فهرست استاندارد انتخاب کنید.</p>
          </div>
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <CatalogPicker label="شهر" defaultIcon="globe" value={cityId} options={activeCities.map((c) => ({ id: c.id, label: c.nameFa }))} onSelect={(id) => { setCityId(id); setNeighborhoodId(""); }} />
          <CatalogPicker label="محله" defaultIcon="home" value={neighborhoodId} options={cityNeighborhoods.map((n) => ({ id: n.id, label: n.nameFa }))} disabled={!cityId} onSelect={setNeighborhoodId} />
          <CatalogPicker label="نوع ملک" defaultIcon="layers" value={propertyTypeId} options={propertyTypes.filter((p) => p.isActive).map((p) => ({ id: p.id, label: p.nameFa }))} onSelect={setPropertyTypeId} />
        </div>

        <div className="re-id-banner">
          <span className="text-[length:var(--fs-xs)] font-semibold">
            شناسه ملک: <span className="num font-bold text-[length:var(--fs-sm)]">{loadingIdentity ? "…" : toFaDigits(identityPreview?.label ?? "—")}</span>
          </span>
          {identityPreview?.sequence && identityPreview.sequence > 1 && (
            <span className="re-id-seq">
              {toFaDigits(String(identityPreview.sequence))}مین ملک مشابه در این محله
            </span>
          )}
        </div>
      </section>

      <section className="re-form-section">
        <div className="re-form-sec-head">
          <span className="re-form-step" aria-hidden="true">۲</span>
          <div>
            <h3 className="re-form-sec-title">مالکیت و زمان خرید</h3>
            <p className="re-form-sec-sub">تاریخ تملک شمسی و در صورت خرید جدید، حساب بانکی پرداخت را مشخص کنید.</p>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <JalaliDateInput
            name="acquisitionDate"
            label="تاریخ تملک (شمسی)"
            value={acquisitionIso}
            onChange={setAcquisitionIso}
            required
          />
          <Labeled
            label="پرداخت از حساب بانکی"
            hint="اگر ملک را همین حالا می‌خرید، حساب بانکی را انتخاب کنید تا قیمت خرید از آن کسر شود. برای ملکی که از قبل دارید خالی بگذارید."
          >
            <AccountPicker
              name="paymentAccountId"
              value={paymentAccountId}
              options={bankAccounts}
              onChange={setPaymentAccountId}
              noneLabel="بدون کسر از حساب (ملک فعلی)"
              sheetTitle="حساب بانکی تومانی"
            />
          </Labeled>
        </div>
      </section>

      <section className="re-form-section">
        <div className="re-form-sec-head">
          <span className="re-form-step" aria-hidden="true">۳</span>
          <div>
            <h3 className="re-form-sec-title">ارزش‌گذاری و متراژ</h3>
            <p className="re-form-sec-sub">معادل دلاری هر مبلغ با نرخ آزادِ همان تاریخ به‌صورت خودکار محاسبه می‌شود.</p>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <JalaliDateInput
            name="valuationDate"
            label="تاریخ ارزش‌گذاری (شمسی)"
            value={valuationIso}
            onChange={setValuationIso}
            required
          />
          <Labeled label="متراژ (متر مربع، اجباری)">
            <AmountInput className="field num" name="sizeSqm" inputMode="numeric" placeholder="۰" showWords={false} unit="none" required />
          </Labeled>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2.5">
            <Labeled label="قیمت خرید (تومان)" required>
              <AmountInput
                className="field num"
                name="purchasePriceToman"
                inputMode="numeric"
                dir="ltr"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                placeholder="4500000000"
                unit="toman"
                required
              />
            </Labeled>
            <div className="re-usd-preview">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[length:var(--fs-xs)] font-semibold">معادل دلاری قیمت خرید</span>
                <strong className="num text-[length:var(--fs-sm)]" dir="rtl">
                  {canPreviewPurchase && loadingPurchase ? "…" : purchaseUsdPreview ? formatMoney(purchaseUsdPreview.usd, "USD") : "—"}
                </strong>
              </div>
              <div className="muted mt-1 text-[length:var(--fs-xs)] leading-5">
                {purchaseUsdPreview ? (
                  <>
                    نرخ: <span className="num">{formatMoney(purchaseUsdPreview.rate, "IRT")}</span> ·{" "}
                    {RATE_SOURCE_LABEL[purchaseUsdPreview.source] ?? purchaseUsdPreview.source}
                  </>
                ) : (
                  "قیمت خرید و تاریخ تملک را وارد کنید."
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <Labeled label="ارزش فعلی (تومان)" required>
              <AmountInput
                className="field num"
                name="currentValueToman"
                inputMode="numeric"
                dir="ltr"
                value={currentValue}
                onChange={(e) => setCurrentValue(e.target.value)}
                placeholder="7000000000"
                unit="toman"
                required
              />
            </Labeled>
            <div className="re-usd-preview">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[length:var(--fs-xs)] font-semibold">معادل دلاری ارزش فعلی</span>
                <strong className="num text-[length:var(--fs-sm)]" dir="rtl">
                  {canPreviewValuation && loadingValuation ? "…" : valuationUsdPreview ? formatMoney(valuationUsdPreview.usd, "USD") : "—"}
                </strong>
              </div>
              <div className="muted mt-1 text-[length:var(--fs-xs)] leading-5">
                {valuationUsdPreview ? (
                  <>
                    نرخ: <span className="num">{formatMoney(valuationUsdPreview.rate, "IRT")}</span> ·{" "}
                    {RATE_SOURCE_LABEL[valuationUsdPreview.source] ?? valuationUsdPreview.source}
                  </>
                ) : (
                  "ارزش فعلی و تاریخ ارزش‌گذاری را وارد کنید."
                )}
              </div>
              <AmountInput
                className="field num mt-2"
                inputMode="numeric"
                value={manualValuationRate}
                onChange={(e) => setManualValuationRate(e.target.value)}
                placeholder="نرخ دلار تاریخ ارزش‌گذاری (اختیاری)"
                showWords={false}
              />
              <input type="hidden" name="valuationFxRate" value={digitsOnly(manualValuationRate)} />
            </div>
          </div>
        </div>
      </section>

      <details className="re-optional-box">
        <summary>مشخصات تکمیلی (اختیاری — نشانی، طبقه، سال ساخت، سند، یادداشت)</summary>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3">
          <div className="col-span-2 md:col-span-1">
            <Labeled label="نشانی">
              <input className="field" name="address" placeholder="نشانی دقیق یا پلاک ثبتی" />
            </Labeled>
          </div>
          <Labeled label="طبقه">
            <AmountInput className="field num" name="floor" inputMode="numeric" placeholder="۳" showWords={false} unit="none" grouping={false} />
          </Labeled>
          <Labeled label="سال ساخت">
            <AmountInput className="field num" name="yearBuilt" inputMode="numeric" placeholder="۱۳۹۵" showWords={false} unit="none" grouping={false} />
          </Labeled>
          <div className="col-span-2 sm:col-span-1">
            <Labeled label="شماره سند">
              <input className="field" name="deedNumber" placeholder="شماره سند مالکیت" />
            </Labeled>
          </div>
          <div className="col-span-2 sm:col-span-1 md:col-span-2">
            <Labeled label="یادداشت">
              <input className="field" name="notes" placeholder="توضیحات تکمیلی" />
            </Labeled>
          </div>
        </div>
      </details>

      <div className="re-actions">
        <button className="btn btn-primary w-full sm:w-auto" disabled={pending}>
          {pending ? "در حال ثبت…" : "تأیید نهایی و ثبت ملک"}
        </button>
      </div>

      <Result state={state} />
    </form>
  );
}
