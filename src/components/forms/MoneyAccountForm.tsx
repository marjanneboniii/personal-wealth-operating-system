"use client";

/**
 * افزودن حساب — Kashi 2.0 Section-by-Section Redesign:
 *
 *   ۱. نوع حساب        Colorful kind cards (بانک، نقد، صرافی، کارگزاری، کیف پول، کیف سرد)
 *   ۲. بانک / پلتفرم   Institution or venue picker + colorful currency pills (تومان، دلار، تتر)
 *   ۳. نام و موجودی    Account name + opening balance + optional FX unit cost
 *   ۴. تاریخ و یادداشت  Jalali opening date + optional note
 *   ۵. پیش‌نمایش کارت   Live Kashi 2.0 account card preview before final creation
 *
 * Foreign exchanges are never offered for Toman; `moneyPlaceError` enforces
 * the same rules on the server.
 */
import { useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import CatalogPicker from "@/components/ui/CatalogPicker";
import SetupBankPicker from "@/components/setup/SetupBankPicker";
import { isForeignSetupBank } from "@/features/setup/bankCatalog";
import { createMoneyAccountAction } from "@/app/actions";
import { D } from "@/domain/decimal";
import { currencyLabel, formatMoney, toFaDigits } from "@/lib/format";
import AmountInput from "@/components/ui/AmountInput";
import AssetLogo from "@/components/ui/AssetLogo";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { BankLogo } from "@/components/ui/IranLogo";
import Icon, { type IconName } from "@/components/ui/Icon";
import { holdingAccountName, isIranianExchange, KNOWN_WALLETS, moneyPlaceError } from "@/features/setup/holdingWallets";

export type MoneyCurrencyOption = {
  id: string;
  symbol: string;
  name: string;
  decimals: number;
};

type Kind = "bank" | "cash" | "exchange" | "broker" | "hot" | "cold";

const KIND_META: Array<{
  value: Kind;
  label: string;
  desc: string;
  icon: IconName;
  tone: string;
}> = [
  { value: "bank", label: "حساب بانکی", desc: "کارت و حساب ریالی یا ارزی", icon: "card", tone: "#2d64b3" },
  { value: "cash", label: "نقد / صندوق", desc: "پول نقد یا صندوق خانگی", icon: "coins", tone: "#b87a1a" },
  { value: "exchange", label: "صرافی", desc: "تومان یا استیبل‌کوین در صرافی", icon: "swap", tone: "#0f889e" },
  { value: "broker", label: "کارگزاری", desc: "حساب معاملاتی بورس", icon: "briefcase", tone: "#0e7490" },
  { value: "hot", label: "کیف پول", desc: "کیف پول نرم‌افزاری رمزارز", icon: "wallet", tone: "#0f8a7c" },
  { value: "cold", label: "کیف پول سرد", desc: "کیف پول سخت‌افزاری و امن", icon: "shield", tone: "#3b5998" },
];

/** The units each kind of container holds. */
const STABLES = ["USDT", "USDC", "USDE", "USDS", "USDG", "PYUSD"];
const KIND_SYMBOLS: Record<Kind, ReadonlyArray<string>> = {
  bank: ["IRT", "USD"],
  cash: ["IRT", "USD"],
  exchange: ["IRT", ...STABLES],
  broker: ["IRT"],
  hot: STABLES,
  cold: STABLES,
};

const PLACE_KINDS = new Set<Kind>(["exchange", "broker", "hot", "cold"]);

function placesFor(kind: Kind, symbol: string | undefined) {
  return KNOWN_WALLETS.filter((w) => {
    if (kind === "broker") return w.kind === "broker";
    if (kind === "exchange") return w.kind === "exchange" && (symbol !== "IRT" || isIranianExchange(w.name));
    if (kind === "hot" || kind === "cold") return w.kind === kind;
    return false;
  });
}

export default function MoneyAccountForm({
  currencies,
  usdIrtRate,
}: {
  currencies: MoneyCurrencyOption[];
  usdIrtRate: string;
}) {
  const router = useRouter();
  const [bankName, setBankName] = useState("");
  const [kind, setKind] = useState<Kind>("bank");
  const [assetId, setAssetId] = useState("");
  const [place, setPlace] = useState("");
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [openingQty, setOpeningQty] = useState("");
  const [openingDate, setOpeningDate] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState("");
  const [messageOk, setMessageOk] = useState(false);
  const [pending, startTransition] = useTransition();

  // A bank account's currency follows the institution: foreign → dollar, Iranian → Toman.
  const bankSymbol = kind === "bank" && bankName ? (isForeignSetupBank(bankName) ? "USD" : "IRT") : null;
  const allowed = currencies.filter((c) => KIND_SYMBOLS[kind].includes(c.symbol) && (!bankSymbol || c.symbol === bankSymbol));
  const currency = allowed.find((c) => c.id === assetId) ?? (allowed.length === 1 ? allowed[0] : null);
  const needsPlace = PLACE_KINDS.has(kind);
  const places = needsPlace ? placesFor(kind, currency?.symbol) : [];
  const placeInfo = places.find((w) => w.name === place) ?? null;
  const autoName = needsPlace && placeInfo && currency ? holdingAccountName(currencyLabel(currency.symbol), placeInfo.name) : "";
  const accountName = nameTouched ? name : autoName || name;
  const ruleError = currency ? moneyPlaceError(kind, currency.symbol, needsPlace ? place : undefined) : null;
  const canPreview = accountName.trim().length >= 2 && !!currency && (!needsPlace || !!placeInfo) && !ruleError && (kind !== "bank" || !!bankName);

  const activeKind = KIND_META.find((k) => k.value === kind) ?? KIND_META[0];
  const openingUnit =
    currency?.symbol === "IRT" ? "toman" : currency?.symbol === "USD" ? "usd" : currency?.symbol === "USDT" ? "usdt" : (currency?.symbol ?? "none");
  const askPrice = !!currency && currency.symbol !== "IRT";
  const qty = openingQty ? D(openingQty) : D("0");
  const rate = D(usdIrtRate || "0");
  const previewBaseUsd = currency?.symbol === "IRT" ? (rate.gt(0) && qty.gt(0) ? qty.div(rate) : D("0")) : qty;

  const pickKind = (next: Kind) => {
    setKind(next);
    setPlace("");
    setPreview(false);
    setMessage("");
    if (!currencies.some((c) => c.id === assetId && KIND_SYMBOLS[next].includes(c.symbol))) setAssetId("");
  };

  const pickCurrency = (id: string) => {
    setAssetId(id);
    setPreview(false);
    const symbol = currencies.find((c) => c.id === id)?.symbol;
    if (place && !placesFor(kind, symbol).some((w) => w.name === place)) setPlace("");
  };

  function confirm() {
    if (!currency) return;
    startTransition(async () => {
      const result = await createMoneyAccountAction({
        name: accountName.trim(),
        kind,
        assetId: currency.id,
        placeName: needsPlace ? place : "",
        bankName: kind === "bank" ? bankName : "",
        openingQty,
        openingDate,
        purchasePriceToman: askPrice ? purchasePrice : "",
        note,
      });
      setMessage(result.message);
      setMessageOk(result.ok);
      if (result.ok) {
        setName("");
        setNameTouched(false);
        setPlace("");
        setBankName("");
        setOpeningQty("");
        setOpeningDate("");
        setPurchasePrice("");
        setNote("");
        setAssetId("");
        setPreview(false);
        router.refresh();
      }
    });
  }

  const formStyle = { ["--maf-tone" as string]: activeKind.tone } as CSSProperties;

  return (
    <div className="maf-root" style={formStyle} dir="rtl">
      {/* ── بخش ۱: انتخاب نوع حساب ── */}
      <section className="maf-section" aria-label="نوع حساب">
        <header className="maf-sec-head">
          <span className="maf-step num">{toFaDigits("1")}</span>
          <div>
            <h3 className="maf-sec-title">نوع حساب یا کیف پول</h3>
            <p className="maf-sec-sub">نوع حساب رنگ و قوانین ارزی مراحل بعد را تنظیم می‌کند</p>
          </div>
        </header>

        <div className="maf-kind-grid" role="group" aria-label="نوع حساب">
          {KIND_META.map((item) => {
            const on = kind === item.value;
            return (
              <button
                key={item.value}
                type="button"
                className="maf-kind-card"
                data-on={on || undefined}
                aria-pressed={on}
                style={{ ["--kind-tone" as string]: item.tone } as CSSProperties}
                onClick={() => pickKind(item.value)}
              >
                <span className="maf-kind-icon" aria-hidden="true">
                  <Icon name={item.icon} size={17} />
                </span>
                <span className="maf-kind-copy">
                  <b>{item.label}</b>
                  <small>{item.desc}</small>
                </span>
                {on && (
                  <span className="maf-kind-check" aria-hidden="true">
                    <Icon name="check" size={12} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* ── بخش ۲: بانک / پلتفرم و واحد حساب ── */}
      <section className="maf-section maf-section-tinted" aria-label="بانک و واحد حساب">
        <header className="maf-sec-head">
          <span className="maf-step num">{toFaDigits("2")}</span>
          <div>
            <h3 className="maf-sec-title">
              {kind === "bank" ? "انتخاب بانک و واحد پول" : needsPlace ? "انتخاب پلتفرم و واحد پول" : "انتخاب واحد پول"}
            </h3>
            <p className="maf-sec-sub">
              {kind === "bank"
                ? "بانک‌های ایرانی با تومان و حساب‌های بین‌المللی با دلار ثبت می‌شوند"
                : needsPlace
                  ? "پلتفرم نگهداری و ارز دقیق حساب را انتخاب کنید"
                  : "واحد پولی صندوق یا پول نقد را مشخص کنید"}
            </p>
          </div>
        </header>

        {kind === "bank" && (
          <div className="maf-picker-wrap">
            <SetupBankPicker
              value={bankName}
              onSelect={(bank) => {
                setBankName(bank.value);
                setAssetId("");
                if (!nameTouched) setName(`${bank.name} — حساب من`);
                setPreview(false);
              }}
            />
          </div>
        )}

        {needsPlace && (
          <div className="maf-picker-wrap">
            <CatalogPicker
              label={kind === "broker" ? "انتخاب کارگزاری" : kind === "exchange" ? "انتخاب صرافی" : "انتخاب کیف پول"}
              value={place}
              options={places.map((w) => ({
                id: w.name,
                label: w.name,
                mark: w.logo ? <AssetLogo userLogoUrl={w.logo} name={w.name} size={26} /> : undefined,
              }))}
              onSelect={(value) => {
                setPlace(value);
                setPreview(false);
              }}
            />
          </div>
        )}

        <div className="space-y-2">
          <span className="label">واحد حساب</span>
          <div className="maf-currency-grid" role="radiogroup" aria-label="واحد حساب">
            {allowed.map((item) => {
              const on = currency?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-on={on || undefined}
                  className="maf-currency-pill"
                  onClick={() => pickCurrency(item.id)}
                >
                  <AssetLogo symbol={item.symbol} name={currencyLabel(item.symbol)} size={20} radius={999} />
                  <span>{currencyLabel(item.symbol)}</span>
                  <small className="num" dir="ltr">{item.symbol}</small>
                </button>
              );
            })}
          </div>
          {bankSymbol && (
            <p className="maf-hint">
              {bankSymbol === "USD"
                ? "حساب‌ها و کارت‌های ارزی به دلار ثبت می‌شوند و معادل تومانی آن‌ها روی کارت نمایش داده می‌شود."
                : "حساب بانک ایرانی به‌صورت خودکار به تومان ثبت می‌شود."}
            </p>
          )}
          {kind === "exchange" && currency?.symbol === "IRT" && (
            <p className="maf-hint">تومان فقط در صرافی داخلی نگهداری می‌شود؛ صرافی‌های خارجی حساب تومانی ندارند.</p>
          )}
        </div>
      </section>

      {/* ── بخش ۳: نام و موجودی اولیه ── */}
      <section className="maf-section" aria-label="نام و موجودی اولیه">
        <header className="maf-sec-head">
          <span className="maf-step num">{toFaDigits("3")}</span>
          <div>
            <h3 className="maf-sec-title">نام و موجودی اولیه</h3>
            <p className="maf-sec-sub">موجودی فعلی حساب را وارد کنید؛ برای حساب خالی می‌توانید صفر بگذارید</p>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="label">نام نمایشی حساب</span>
            <input
              className="field"
              value={accountName}
              onChange={(e) => {
                setName(e.target.value);
                setNameTouched(true);
              }}
              placeholder={needsPlace ? "تومان - نوبیتکس" : "مثلاً بانک ملت — حساب جاری"}
            />
          </label>
          <label className="space-y-1.5">
            <span className="label">موجودی اولیه{currency ? ` (${currencyLabel(currency.symbol)})` : ""}</span>
            <AmountInput
              className="field num"
              dir="ltr"
              inputMode="decimal"
              value={openingQty}
              onChange={(e) => setOpeningQty(e.target.value.replace(/[^0-9.]/g, ""))}
              unit={openingUnit}
              placeholder="۰"
            />
          </label>
        </div>

        {askPrice && qty.gt(0) && (
          <div className="maf-cost-box">
            <label className="block space-y-1.5">
              <span className="label">قیمت خرید هر واحد به تومان (اختیاری)</span>
              <AmountInput
                className="field num"
                inputMode="numeric"
                value={purchasePrice}
                onValueChange={setPurchasePrice}
                unit="toman"
                placeholder={rate.gt(0) ? formatMoney(rate.toFixed(0), "IRT") : "۰"}
              />
              <span className="muted block text-[length:var(--fs-micro)] leading-5">
                برای محاسبه میانگین خرید تومانی. اگر خالی بماند، نرخ روز دلار در نظر گرفته می‌شود.
              </span>
            </label>
          </div>
        )}
      </section>

      {/* ── بخش ۴: تاریخ و یادداشت ── */}
      <section className="maf-section" aria-label="تاریخ و یادداشت">
        <header className="maf-sec-head">
          <span className="maf-step num">{toFaDigits("4")}</span>
          <div>
            <h3 className="maf-sec-title">تاریخ افتتاحیه و یادداشت (اختیاری)</h3>
            <p className="maf-sec-sub">در صورت خالی ماندن، تاریخ امروز ثبت می‌شود</p>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="label">تاریخ افتتاحیه</span>
            <JalaliDatePicker value={openingDate} onChange={setOpeningDate} ariaLabel="تاریخ افتتاحیه" />
          </div>
          <label className="space-y-1.5">
            <span className="label">یادداشت</span>
            <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً حساب پس‌انداز یا کارت حقوق" />
          </label>
        </div>
      </section>

      {ruleError && (
        <p className="expense-note expense-note-warn" role="alert">
          {ruleError}
        </p>
      )}

      {/* ── بخش ۵: پیش‌نمایش و ثبت نهایی ── */}
      {!preview ? (
        <div className="maf-actions">
          <button className="btn btn-primary w-full" type="button" disabled={!canPreview} onClick={() => setPreview(true)}>
            <Icon name="check" size={16} />
            پیش‌نمایش و تأیید حساب
          </button>
        </div>
      ) : (
        <section className="maf-preview-card" aria-label="پیش‌نمایش حساب">
          <div className="maf-preview-banner">
            <span>پیش‌نمایش کارت حساب</span>
            <span className="maf-preview-badge">هنوز ثبت نشده</span>
          </div>

          <div className="maf-preview-body">
            <div className="maf-preview-id">
              <span className="acct-logo-frame">
                {kind === "bank" ? (
                  <BankLogo name={accountName} size={40} />
                ) : placeInfo?.logo ? (
                  <AssetLogo userLogoUrl={placeInfo.logo} name={placeInfo.name} size={40} radius={12} />
                ) : (
                  <span className="maf-kind-icon" style={{ ["--kind-tone" as string]: activeKind.tone } as CSSProperties}>
                    <Icon name={activeKind.icon} size={18} />
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <b className="maf-preview-name">{accountName}</b>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="acct-kind-pill" data-kind={kind}>
                    {activeKind.label}
                  </span>
                  {currency && (
                    <span className="maf-preview-cur">
                      <AssetLogo symbol={currency.symbol} name={currencyLabel(currency.symbol)} size={14} radius={999} />
                      {currencyLabel(currency.symbol)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {qty.gt(0) && (
              <div className="maf-preview-balance">
                <div>
                  <span className="muted block text-[length:var(--fs-micro)]">موجودی افتتاحیه</span>
                  <strong className="num text-[length:var(--fs-md)]" dir="rtl">
                    {currency?.symbol === "IRT"
                      ? formatMoney(qty.toFixed(0), "IRT")
                      : `${qty.toString()} ${currencyLabel(currency?.symbol ?? "USD")}`}
                  </strong>
                </div>
                <div className="text-end">
                  <span className="muted block text-[length:var(--fs-micro)]">ارزش پایه دلاری</span>
                  <strong className="num text-[length:var(--fs-sm)]" dir="rtl">
                    {formatMoney(previewBaseUsd.toString())}
                  </strong>
                </div>
              </div>
            )}

            {currency?.symbol === "IRT" && qty.gt(0) && rate.gt(0) && (
              <p className="muted text-[length:var(--fs-micro)]">نرخ تبدیل جاری: هر دلار ≈ {formatMoney(usdIrtRate, "IRT")}</p>
            )}
            {note && <p className="muted text-[length:var(--fs-xs)]">یادداشت: {note}</p>}
          </div>

          <div className="maf-preview-actions">
            <button className="btn btn-primary flex-1" type="button" disabled={pending} onClick={confirm}>
              {pending ? "در حال ثبت…" : "تأیید نهایی و ایجاد حساب"}
            </button>
            <button className="btn btn-ghost" type="button" disabled={pending} onClick={() => setPreview(false)}>
              ویرایش
            </button>
          </div>
        </section>
      )}

      {message && (
        <p
          role="status"
          className={`maf-status ${messageOk ? "is-ok" : ""}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
