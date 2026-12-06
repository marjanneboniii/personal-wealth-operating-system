"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import CatalogPicker from "@/components/ui/CatalogPicker";
import AccountPicker, { type PickerAccount } from "@/components/ui/AccountPicker";
import { previewPurchaseUsdAction, saveVehicleAction } from "@/app/actions/registry";
import DualDateInput from "@/components/ui/DualDateInput";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import AmountInput from "@/components/ui/AmountInput";
import PlateInput from "@/components/ui/PlateInput";
import { formatMoney, toFaDigits, toJalali, todayIso } from "@/lib/format";
import type { VehicleBrand, VehicleCatalogModel } from "@/features/rwa/vehicle/types";
import { Labeled, Result } from "./shared";

type RateInfo = { usd: string; rate: string; effectiveDate: string; source: string; isExact: boolean } | null;

const RATE_SOURCE_LABEL: Record<string, string> = {
  exact: "نرخ ثبت‌شده همان تاریخ",
  historical: "نرخ بازار آزاد دلار در همان روز (تاریخچه)",
  nearest: "نزدیک‌ترین نرخ ثبت‌شده قبل از تاریخ خرید",
  current: "نرخ جاری کاربر (برای تاریخ خرید نرخی ثبت نشده است)",
  fallback: "نرخ پیش‌فرض سیستم",
  manual: "نرخ واردشده به‌صورت دستی",
};

function digitsOnly(v: string) {
  return v.replace(/[^\d]/g, "");
}

/**
 * فرم ثبت خودرو (همان فرم موجود «ثبت دارایی واقعی → خودرو»، اصلاح‌شده).
 *
 * • نام و مدل فقط از کاتالوگ · سال ساخت، تاریخ تملک و قیمت خرید اجباری
 * • معادل دلاری قیمت خرید با نرخ دلارِ «تاریخ تملک» محاسبه و ذخیره می‌شود
 * • هیچ فیلد مالکیت مشاع/درصدی/ارثی/رهنی و هیچ «قیمت نمایندگی» وجود ندارد
 */
export default function VehicleForm({
  brands,
  models,
  ownerName,
  bankAccounts = [],
}: {
  brands: VehicleBrand[];
  models: VehicleCatalogModel[];
  ownerName: string;
  /** Toman bank accounts a car bought now may be paid from. */
  bankAccounts?: PickerAccount[];
}) {
  const [state, action, pending] = useActionState(saveVehicleAction, null);
  const today = todayIso();
  const [paymentAccountId, setPaymentAccountId] = useState("");

  const [brandId, setBrandId] = useState("");
  const [catalogId, setCatalogId] = useState("");
  const [manufacturingYear, setManufacturingYear] = useState("");
  const [ownershipDate, setOwnershipDate] = useState(today);
  const [price, setPrice] = useState("");
  const [rateInfo, setRateInfo] = useState<RateInfo>(null);
  const [rateLoading, setRateLoading] = useState(false);
  const [formHint, setFormHint] = useState<string | null>(null);
  // «ارزش فعلی» is required: without it the car would show a fake zero gain.
  const withValuation = true;

  const brandModels = useMemo(() => models.filter((m) => m.brandId === brandId), [models, brandId]);

  const yearOptions = useMemo(() => {
    const jNow = toJalali(today).y;
    const gNow = Number(today.slice(0, 4));
    const opts: { id: string; label: string; detail: string; searchText: string }[] = [];
    for (let y = jNow + 1; y >= 1360; y--) {
      opts.push({
        id: String(y),
        label: toFaDigits(String(y)),
        detail: "شمسی",
        searchText: `${y} شمسی`,
      });
    }
    for (let y = gNow + 1; y >= 1980; y--) {
      opts.push({
        id: String(y),
        label: String(y),
        detail: "میلادی",
        searchText: `${y} ${toFaDigits(String(y))} میلادی`,
      });
    }
    return opts;
  }, [today]);

  // معادل دلاری قیمت خرید — محاسبه خودکار با نرخ همان تاریخ تملک.
  const cleanPrice = digitsOnly(price);
  const canPreview = !!cleanPrice && !!ownershipDate;

  useEffect(() => {
    if (!canPreview) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setRateLoading(true);
      try {
        const res = await previewPurchaseUsdAction(cleanPrice, ownershipDate);
        if (!cancelled) setRateInfo(res.ok ? res : null);
      } catch {
        if (!cancelled) setRateInfo(null);
      } finally {
        if (!cancelled) setRateLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [canPreview, cleanPrice, ownershipDate]);

  /** پیش‌نمایش معتبر فقط وقتی ورودی‌های لازم موجود باشند. */
  const preview = canPreview ? rateInfo : null;

  return (
    <form
      action={action}
      className="re-form-sections"
      onSubmit={(e) => {
        if (!brandId || !catalogId || !manufacturingYear) {
          e.preventDefault();
          setFormHint("لطفاً شرکت سازنده، مدل خودرو و سال ساخت را انتخاب کنید.");
          return;
        }
        setFormHint(null);
      }}
    >
      <input type="hidden" name="brandId" value={brandId} />
      <input type="hidden" name="catalogId" value={catalogId} />
      <input type="hidden" name="manufacturingYear" value={manufacturingYear} />

      <div className="re-owner-pill">
        <span className="muted">مالک:</span>
        <strong>{ownerName}</strong>
      </div>

      <section className="re-form-section">
        <div className="re-form-sec-head">
          <span className="re-form-step" aria-hidden="true">
            ۱
          </span>
          <div>
            <h3 className="re-form-sec-title">مشخصات خودرو</h3>
            <p className="re-form-sec-sub">شرکت سازنده، مدل و سال ساخت را انتخاب کنید.</p>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <CatalogPicker
            label="شرکت سازنده"
            defaultIcon="car"
            required
            value={brandId}
            placeholder="انتخاب شرکت سازنده"
            options={brands.map((b) => ({
              id: b.id,
              label: b.name,
              detail: b.nameEn ?? undefined,
              searchText: b.nameEn ?? "",
            }))}
            onSelect={(id) => {
              setBrandId(id);
              setCatalogId("");
              setFormHint(null);
            }}
          />
          <CatalogPicker
            label="مدل خودرو"
            defaultIcon="car"
            required
            value={catalogId}
            options={brandModels.map((m) => ({
              id: m.id,
              label: toFaDigits(m.modelName),
              detail: m.category ?? undefined,
              searchText: `${m.manufacturer ?? ""} ${m.category ?? ""}`,
            }))}
            disabled={!brandId}
            placeholder={brandId ? "مدل خودرو را انتخاب کنید" : "ابتدا شرکت سازنده را انتخاب کنید"}
            emptyText="برای این شرکت هنوز مدلی در فهرست ثبت نشده است."
            onSelect={(id) => {
              setCatalogId(id);
              setFormHint(null);
            }}
          />
          <CatalogPicker
            label="سال ساخت خودروی شما"
            defaultIcon="calendar"
            required
            value={manufacturingYear}
            placeholder="انتخاب سال ساخت"
            options={yearOptions}
            onSelect={(id) => {
              setManufacturingYear(id);
              setFormHint(null);
            }}
          />
        </div>
      </section>

      <section className="re-form-section">
        <div className="re-form-sec-head">
          <span className="re-form-step" aria-hidden="true">
            ۲
          </span>
          <div>
            <h3 className="re-form-sec-title">مالکیت و مبلغ خرید</h3>
            <p className="re-form-sec-sub">تاریخ تملک، مبلغ واقعی خرید و در صورت خرید جدید، حساب بانکی پرداخت را مشخص کنید.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <DualDateInput name="ownershipDate" label="تاریخ تملک *" value={ownershipDate} onChange={setOwnershipDate} required />
            <Labeled
              label="پرداخت از حساب بانکی"
              hint="اگر خودرو را همین حالا می‌خرید، حساب بانکی را انتخاب کنید تا مبلغ خرید از آن کسر شود. برای خودرویی که از قبل دارید خالی بگذارید."
            >
              <AccountPicker
                name="paymentAccountId"
                value={paymentAccountId}
                options={bankAccounts}
                onChange={setPaymentAccountId}
                noneLabel="بدون کسر از حساب (خودروی فعلی)"
                sheetTitle="حساب بانکی تومانی"
              />
            </Labeled>
          </div>

          <div className="space-y-2.5">
            <Labeled label="قیمت خرید (تومان)" required hint="مبلغ واقعی پرداخت‌شده توسط شما — از کاتالوگ گرفته نمی‌شود.">
              <AmountInput
                className="field num"
                name="purchasePriceToman"
                inputMode="numeric"
                dir="ltr"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="3500000000"
                unit="toman"
                required
              />
            </Labeled>

            <div className="re-usd-preview">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[length:var(--fs-xs)] font-semibold">معادل دلاری قیمت خرید (محاسبه خودکار)</span>
                <strong className="num text-[length:var(--fs-sm)]" dir="rtl">
                  {canPreview && rateLoading ? "…" : preview ? formatMoney(preview.usd, "USD") : "—"}
                </strong>
              </div>
              {preview && (
                <div className="muted mt-1 text-[length:var(--fs-xs)] leading-5">
                  نرخ دلار استفاده‌شده: <span className="num">{formatMoney(preview.rate, "IRT")}</span> ·{" "}
                  {RATE_SOURCE_LABEL[preview.source] ?? preview.source}
                  {!preview.isExact && " — تاریخ مبنای نرخ نمایش داده شده است."}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="re-form-section">
        <div className="re-form-sec-head">
          <span className="re-form-step" aria-hidden="true">
            ۳
          </span>
          <div>
            <h3 className="re-form-sec-title">ارزش فعلی (اجباری)</h3>
            <p className="re-form-sec-sub">ارزش روز خودرو برای محاسبهٔ دقیق سود و زیان تومانی و دلاری.</p>
          </div>
        </div>
        {withValuation && (
          <div className="grid gap-3 md:grid-cols-3">
            <Labeled label="ارزش فعلی (تومان)" required>
              <AmountInput className="field num" name="initialValuation" inputMode="numeric" dir="ltr" placeholder="۰" unit="toman" required />
            </Labeled>
            <Labeled label="تاریخ ارزش‌گذاری">
              <JalaliDatePicker name="initialValuationDate" defaultValue={today} ariaLabel="تاریخ ارزش‌گذاری" />
            </Labeled>
            <Labeled label="نرخ دلار (اختیاری)" hint="خالی بماند: نرخ همان تاریخ از سیستم نرخ ارز خوانده می‌شود.">
              <AmountInput className="field num" name="initialValuationRate" inputMode="numeric" placeholder="۱۹۰٬۰۰۰" showWords={false} />
            </Labeled>
          </div>
        )}
      </section>

      <details className="re-optional-box">
        <summary>مشخصات تکمیلی (اختیاری — پلاک، کارکرد، یادداشت)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          <Labeled label="پلاک (اختیاری)">
            <PlateInput name="plate" />
          </Labeled>
          <Labeled label="کارکرد (اختیاری) — کیلومتر">
            <AmountInput className="field num" name="mileage" inputMode="numeric" placeholder="۳۲٬۵۰۰" showWords={false} unit="none" />
          </Labeled>
          <div className="sm:col-span-2 md:col-span-1">
            <Labeled label="یادداشت (اختیاری)">
              <input className="field" name="notes" placeholder="رنگ، وضعیت بدنه، توضیحات…" />
            </Labeled>
          </div>
        </div>
      </details>

      {formHint && (
        <p className="text-[length:var(--fs-xs)] font-semibold" role="alert" style={{ color: "var(--warning)" }}>
          {formHint}
        </p>
      )}

      <div className="re-actions">
        <button className="btn btn-primary w-full sm:w-auto" disabled={pending}>
          {pending ? "در حال ثبت…" : "ثبت خودرو"}
        </button>
      </div>

      <Result state={state} />
    </form>
  );
}
