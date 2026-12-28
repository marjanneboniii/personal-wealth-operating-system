"use client";

/**
 * افزودن حساب یا کیف پول — Kashi 2.0 Redesigned Flow (Web & PWA):
 *
 *   پیش‌نمایش زنده  A live colorful account card reflecting kind, brand logo,
 *                   currency, name and balance as you fill the form.
 *   ۱. نوع حساب     Vibrant kind cards (بانک، نقد، صرافی، کارگزاری، کیف پول، کیف سرد)
 *   ۲. برند و ارز   Quick-pick grids organized into:
 *                     الف) بانک‌ها (ایرانی، بین‌المللی)
 *                     ب) مؤسسات پرداخت و سرویس‌های مالی بین‌المللی
 *                        (مؤسسات پرداخت: کارت مجازی سان‌رایت، کارت‌های بین‌المللی، سرویس‌های پرداخت)
 *   ۳. نام و موجودی Clean automatic display name («خودکار» pill + 1-tap reset)
 *                   + opening balance + optional FX unit cost
 *   ۴. تاریخ/یادداشت Optional Jalali opening date and note
 *   ۵. تأیید نهایی  Summary card using the exact selected brand logo
 */
import { useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import CatalogPicker from "@/components/ui/CatalogPicker";
import SetupBankPicker from "@/components/setup/SetupBankPicker";
import { foreignBankCurrency, isForeignSetupBank, SETUP_BANKS, type SetupBankOption } from "@/features/setup/bankCatalog";
import { createMoneyAccountAction } from "@/app/actions";
import { D } from "@/domain/decimal";
import { currencyLabel, formatMoney, toFaDigits } from "@/lib/format";
import AmountInput from "@/components/ui/AmountInput";
import AssetLogo from "@/components/ui/AssetLogo";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Icon, { type IconName } from "@/components/ui/Icon";
import {
  holdingAccountName,
  isIranianExchange,
  KNOWN_WALLETS,
  moneyPlaceError,
  type KnownWallet,
} from "@/features/setup/holdingWallets";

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
  cardFrom: string;
  cardTo: string;
}> = [
  {
    value: "bank",
    label: "بانک و پرداخت",
    desc: "بانک‌ها و سرویس‌های پرداخت",
    icon: "card",
    tone: "#2563eb",
    cardFrom: "#1e40af",
    cardTo: "#3b82f6",
  },
  {
    value: "cash",
    label: "نقد / صندوق",
    desc: "پول نقد یا صندوق خانگی",
    icon: "coins",
    tone: "#c27803",
    cardFrom: "#92400e",
    cardTo: "#d97706",
  },
  {
    value: "exchange",
    label: "صرافی",
    desc: "تومان یا استیبل‌کوین",
    icon: "swap",
    tone: "#0891b2",
    cardFrom: "#155e75",
    cardTo: "#06b6d4",
  },
  {
    value: "broker",
    label: "کارگزاری",
    desc: "حساب معاملاتی بورس",
    icon: "briefcase",
    tone: "#0d9488",
    cardFrom: "#115e59",
    cardTo: "#14b8a6",
  },
  {
    value: "hot",
    label: "کیف پول",
    desc: "کیف پول نرم‌افزاری رمزارز",
    icon: "wallet",
    tone: "#7c3aed",
    cardFrom: "#5b21b6",
    cardTo: "#8b5cf6",
  },
  {
    value: "cold",
    label: "کیف پول سرد",
    desc: "سخت‌افزاری و امن",
    icon: "shield",
    tone: "#334155",
    cardFrom: "#0f172a",
    cardTo: "#475569",
  },
];

/** الف) بانک‌ها */
const QUICK_IR_BANKS = [
  "بانک سامان",
  "بانک ملت",
  "بانک پاسارگاد",
  "بلوبانک",
  "بانک ملی ایران",
  "بانک تجارت",
] as const;

const QUICK_INTL_BANKS = [
  "بانک مسقط",
  "امارات ان‌بی‌دی",
  "دویچه بانک",
  "اچ‌اس‌بی‌سی",
  "زراعت بانک",
  "بانک الراجحی",
] as const;

/** ب) مؤسسات پرداخت و سرویس‌های مالی بین‌المللی */
const QUICK_PAYMENT_INSTITUTIONS = ["سان‌رایت"] as const;
const QUICK_INTL_CARDS = ["ویزا", "مستر کارت", "آمریکن اکسپرس"] as const;
const QUICK_INTL_SERVICES = ["پی پال", "وایز", "رولوت", "پایونیر"] as const;

const QUICK_IR_EXCHANGES = [
  "نوبیتکس",
  "بیت‌پین",
  "والکس",
  "تبدیل",
  "آبان‌تتر",
  "رمزینکس",
] as const;

const QUICK_MIXED_EXCHANGES = [
  "نوبیتکس",
  "بیت‌پین",
  "بایننس",
  "بای‌بیت",
  "او‌کی‌ایکس",
  "کوکوین",
  "هایپرلیکوئید",
] as const;

const QUICK_HOT_WALLETS = [
  "تراست والت",
  "متامسک",
  "ربی والت",
  "فانتوم",
  "سیف",
  "او‌کی‌ایکس والت",
] as const;

/** The units each kind of container holds. */
const STABLES = ["USDT", "USDC", "USDE", "USDS", "USDG", "PYUSD"];
const KIND_SYMBOLS: Record<Kind, ReadonlyArray<string>> = {
  bank: ["IRT", "USD", "OMR", "AED", "SAR", "TRY", "EUR", "GBP"],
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

function quickBanksByName(names: readonly string[]): SetupBankOption[] {
  return names
    .map((n) => SETUP_BANKS.find((b) => b.name === n))
    .filter((b): b is SetupBankOption => Boolean(b));
}

function quickWallets(kind: Kind, symbol: string | undefined, available: KnownWallet[]): KnownWallet[] {
  if (kind === "broker" || kind === "cold") return available;
  const target =
    kind === "exchange"
      ? symbol === "IRT"
        ? QUICK_IR_EXCHANGES
        : QUICK_MIXED_EXCHANGES
      : QUICK_HOT_WALLETS;
  const picked = target
    .map((n) => available.find((w) => w.name === n))
    .filter((w): w is KnownWallet => Boolean(w));
  return picked.length > 0 ? picked : available.slice(0, 6);
}

function cardGradientFor(kindMeta: (typeof KIND_META)[number], selectedBank: SetupBankOption | null) {
  if (selectedBank?.name === "سان‌رایت") {
    return { from: "#0b2a4a", to: "#0e7490" };
  }
  if (selectedBank?.name === "ویزا") {
    return { from: "#1a1f71", to: "#2563eb" };
  }
  if (selectedBank?.name === "مستر کارت") {
    return { from: "#1e293b", to: "#ea580c" };
  }
  if (selectedBank?.name === "پی پال") {
    return { from: "#003087", to: "#0070ba" };
  }
  if (selectedBank?.name === "وایز") {
    return { from: "#163300", to: "#3d7a00" };
  }
  if (selectedBank?.name === "رولوت") {
    return { from: "#0f172a", to: "#334155" };
  }
  if (selectedBank?.foreign) {
    return { from: "#1e3a8a", to: "#4f46e5" };
  }
  return { from: kindMeta.cardFrom, to: kindMeta.cardTo };
}

function BrandMark({
  bank,
  place,
  kindMeta,
  size = 38,
}: {
  bank: SetupBankOption | null;
  place: KnownWallet | null;
  kindMeta: (typeof KIND_META)[number];
  size?: number;
}) {
  if (bank?.logo) {
    return (
      <span
        className="maf-logo-plate acct-composed-mark"
        style={{ width: size, height: size, position: "relative" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={bank.logo} alt={bank.name} width={size - 10} height={size - 10} loading="lazy" decoding="async" />
        {bank.networkLogo && (
          <span className="acct-composed-sub" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={bank.networkLogo} alt="ویزا" width={16} height={16} loading="lazy" decoding="async" />
          </span>
        )}
      </span>
    );
  }
  if (place?.logo) {
    return (
      <span className="maf-logo-plate" style={{ width: size, height: size }}>
        <AssetLogo userLogoUrl={place.logo} name={place.name} size={size - 8} radius={8} />
      </span>
    );
  }
  return (
    <span className="maf-logo-plate is-icon" style={{ width: size, height: size }}>
      <Icon name={kindMeta.icon} size={Math.round(size * 0.48)} />
    </span>
  );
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

  // A bank/payment account's currency follows the institution: foreign → native/USD, Iranian → Toman.
  const selectedBank = kind === "bank" && bankName ? (SETUP_BANKS.find((b) => b.value === bankName) ?? null) : null;
  const bankSymbol = kind === "bank" && bankName ? (foreignBankCurrency(bankName) ?? (isForeignSetupBank(bankName) ? "USD" : "IRT")) : null;
  const allowed = currencies.filter((c) => KIND_SYMBOLS[kind].includes(c.symbol) && (!bankSymbol || c.symbol === bankSymbol));
  const currency = allowed.find((c) => c.id === assetId) ?? (allowed.length === 1 ? allowed[0] : null);
  const needsPlace = PLACE_KINDS.has(kind);
  const places = needsPlace ? placesFor(kind, currency?.symbol) : [];
  const placeInfo = places.find((w) => w.name === place) ?? null;

  // Clean automatic display name: bank/institution name directly (e.g. «سان‌رایت» or «ویزا»), or «<ارز> - <محل>».
  const autoName =
    kind === "bank" && selectedBank
      ? selectedBank.name
      : needsPlace && placeInfo && currency
        ? holdingAccountName(currencyLabel(currency.symbol), placeInfo.name)
        : "";
  const isAutoNameActive = !nameTouched && Boolean(autoName);
  const accountName = nameTouched ? name : autoName || name;

  const ruleError = currency ? moneyPlaceError(kind, currency.symbol, needsPlace ? place : undefined) : null;
  const canPreview =
    accountName.trim().length >= 2 &&
    !!currency &&
    (!needsPlace || !!placeInfo) &&
    !ruleError &&
    (kind !== "bank" || !!bankName);

  const activeKind = KIND_META.find((k) => k.value === kind) ?? KIND_META[0];
  const cardGradient = cardGradientFor(activeKind, selectedBank);
  const openingUnit =
    currency?.symbol === "IRT"
      ? "toman"
      : currency?.symbol === "USD"
        ? "usd"
        : currency?.symbol === "USDT"
          ? "usdt"
          : (currency?.symbol ?? "none");
  const isNonUsdForeignFiat = !!currency && ["OMR", "AED", "SAR", "TRY", "EUR", "GBP"].includes(currency.symbol);
  const askPrice = !!currency && currency.symbol !== "IRT";
  const qty = openingQty ? D(openingQty) : D("0");
  const rate = D(usdIrtRate || "0");
  const unitTomanDec = purchasePrice ? D(purchasePrice) : D("0");
  const previewBaseUsd =
    currency?.symbol === "IRT"
      ? (rate.gt(0) && qty.gt(0) ? qty.div(rate) : D("0"))
      : isNonUsdForeignFiat
        ? (rate.gt(0) && qty.gt(0) && unitTomanDec.gt(0) ? qty.mul(unitTomanDec).div(rate) : D("0"))
        : qty;
  const previewToman =
    currency?.symbol !== "IRT" && qty.gt(0)
      ? isNonUsdForeignFiat
        ? (unitTomanDec.gt(0) ? qty.mul(unitTomanDec) : D("0"))
        : (rate.gt(0) ? qty.mul(rate) : D("0"))
      : D("0");

  const quickIrBanks = quickBanksByName(QUICK_IR_BANKS);
  const quickIntlBanks = quickBanksByName(QUICK_INTL_BANKS);
  const quickPayInstitutions = quickBanksByName(QUICK_PAYMENT_INSTITUTIONS);
  const quickIntlCards = quickBanksByName(QUICK_INTL_CARDS);
  const quickIntlServices = quickBanksByName(QUICK_INTL_SERVICES);
  const quickPlaceList = needsPlace ? quickWallets(kind, currency?.symbol, places) : [];

  const selectBank = (bank: SetupBankOption) => {
    setBankName(bank.value);
    setAssetId("");
    setPreview(false);
    setMessage("");
  };

  const pickKind = (next: Kind) => {
    setKind(next);
    setPlace("");
    if (next !== "bank") setBankName("");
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

  const resetToAutoName = () => {
    setNameTouched(false);
    setName("");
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

  const formStyle = {
    ["--maf-tone" as string]: activeKind.tone,
    ["--maf-card-from" as string]: cardGradient.from,
    ["--maf-card-to" as string]: cardGradient.to,
  } as CSSProperties;

  const liveBalanceLabel =
    qty.gt(0) && currency
      ? currency.symbol === "IRT"
        ? formatMoney(qty.toFixed(0), "IRT")
        : `${toFaDigits(qty.toString())} ${currencyLabel(currency.symbol)}`
      : currency?.symbol === "IRT"
        ? `${toFaDigits("0")} تومان`
        : currency
          ? `${toFaDigits("0")} ${currencyLabel(currency.symbol)}`
          : `${toFaDigits("0")}`;

  const liveSubLabel =
    qty.gt(0) && currency
      ? currency.symbol === "IRT" && previewBaseUsd.gt(0)
        ? `≈ ${formatMoney(previewBaseUsd.toString())} دلار`
        : currency.symbol !== "IRT" && previewToman.gt(0)
          ? `≈ ${formatMoney(previewToman.toFixed(0), "IRT")}`
          : ""
      : selectedBank?.name === "سان‌رایت"
        ? "کارت مجازی صادرشده توسط مؤسسه پرداخت سان‌رایت"
        : selectedBank?.foreign
          ? `حساب یا سرویس بین‌المللی (${currencyLabel(selectedBank.currency ?? "USD")})`
          : activeKind.desc;

  const renderBankChip = (bank: SetupBankOption, isForeign = false) => {
    const on = bankName === bank.value;
    return (
      <button
        key={bank.value}
        type="button"
        className={`maf-quick-chip${isForeign ? " is-foreign" : ""}`}
        data-on={on || undefined}
        aria-pressed={on}
        onClick={() => selectBank(bank)}
      >
        <span className="maf-quick-logo acct-composed-mark" style={{ position: "relative" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={bank.logo} alt="" width={24} height={24} loading="lazy" decoding="async" />
          {bank.networkLogo && (
            <span className="acct-composed-sub" style={{ width: 13, height: 13 }} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bank.networkLogo} alt="ویزا" width={12} height={12} loading="lazy" decoding="async" />
            </span>
          )}
        </span>
        <span className="maf-quick-name">{bank.optionLabel ?? bank.name}</span>
      </button>
    );
  };

  return (
    <div className="maf-root" style={formStyle} dir="rtl">
      {/* ── پیش‌نمایش زنده کارت حساب ── */}
      <div className="maf-live-card" aria-label="پیش‌نمایش زنده کارت حساب">
        <span className="maf-live-glow" aria-hidden="true" />
        <div className="maf-live-top">
          <div className="maf-live-brand">
            <BrandMark bank={selectedBank} place={placeInfo} kindMeta={activeKind} size={42} />
            <div className="maf-live-copy">
              <strong className="maf-live-name">
                {accountName.trim() || (kind === "bank" ? "بانک یا مؤسسه پرداخت را انتخاب کنید" : activeKind.label)}
              </strong>
              <span className="maf-live-meta">
                <span>
                  {selectedBank?.name === "سان‌رایت" ? "مؤسسه پرداخت" : activeKind.label}
                </span>
                {selectedBank?.foreign && (
                  <span className="maf-live-chip">{currencyLabel(selectedBank.currency ?? "USD")}</span>
                )}
                {currency && !selectedBank?.foreign && (
                  <span className="maf-live-chip">{currencyLabel(currency.symbol)}</span>
                )}
              </span>
            </div>
          </div>
          <span className="maf-live-tag">{preview ? "آماده ثبت" : "پیش‌نمایش زنده"}</span>
        </div>

        <div className="maf-live-bottom">
          <div className="maf-live-bal-block">
            <span className="maf-live-bal-label">موجودی افتتاحیه</span>
            <strong
              className="maf-live-bal num"
              dir="rtl"
            >
              {liveBalanceLabel}
            </strong>
          </div>
          {liveSubLabel && <span className="maf-live-eq num">{liveSubLabel}</span>}
        </div>
      </div>

      {/* ── بخش ۱: انتخاب نوع حساب ── */}
      <section className="maf-section" aria-label="نوع حساب">
        <header className="maf-sec-head">
          <span className="maf-step num">{toFaDigits("1")}</span>
          <div className="min-w-0">
            <h3 className="maf-sec-title">نوع حساب یا کیف پول</h3>
            <p className="maf-sec-sub">نوع حساب، رنگ کارت و قوانین ارزی مراحل بعد را تنظیم می‌کند</p>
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
                  <Icon name={item.icon} size={18} />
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

      {/* ── بخش ۲: انتخاب سریع با لوگو + جستجو + واحد پول ── */}
      <section className="maf-section maf-section-tinted" aria-label="بانک و واحد حساب">
        <header className="maf-sec-head">
          <span className="maf-step num">{toFaDigits("2")}</span>
          <div className="min-w-0">
            <h3 className="maf-sec-title">
              {kind === "bank" ? "بانک‌ها و مؤسسات پرداخت" : needsPlace ? "انتخاب پلتفرم و واحد پول" : "انتخاب واحد پول"}
            </h3>
            <p className="maf-sec-sub">
              {kind === "bank"
                ? "روی لوگو بزنید تا نام و ارز به‌صورت خودکار تنظیم شود"
                : needsPlace
                  ? "پلتفرم نگهداری و ارز دقیق حساب را انتخاب کنید"
                  : "واحد پولی صندوق یا پول نقد را مشخص کنید"}
            </p>
          </div>
        </header>

        {kind === "bank" && (
          <div className="maf-quick-stack">
            {/* الف) بانک‌ها */}
            <div className="maf-quick-block">
              <span className="maf-quick-label">الف) بانک‌ها · بانک‌های ایرانی</span>
              <div className="maf-quick-grid">
                {quickIrBanks.map((bank) => renderBankChip(bank, false))}
              </div>
            </div>

            <div className="maf-quick-block">
              <span className="maf-quick-label">بانک‌ها و مؤسسات بانکی بین‌المللی</span>
              <div className="maf-quick-grid">
                {quickIntlBanks.map((bank) => renderBankChip(bank, true))}
              </div>
            </div>

            {/* ب) مؤسسات پرداخت و سرویس‌های مالی بین‌المللی */}
            <div className="maf-quick-block">
              <span className="maf-quick-label">ب) مؤسسات پرداخت و سرویس‌های مالی بین‌المللی · مؤسسات پرداخت</span>
              <div className="maf-quick-grid">
                {quickPayInstitutions.map((bank) => renderBankChip(bank, true))}
              </div>
            </div>

            <div className="maf-quick-block">
              <span className="maf-quick-label">کارت‌های پرداخت بین‌المللی</span>
              <div className="maf-quick-grid">
                {quickIntlCards.map((bank) => renderBankChip(bank, true))}
              </div>
            </div>

            <div className="maf-quick-block">
              <span className="maf-quick-label">سرویس‌های پرداخت بین‌المللی</span>
              <div className="maf-quick-grid">
                {quickIntlServices.map((bank) => renderBankChip(bank, true))}
              </div>
            </div>

            <div className="maf-picker-wrap">
              <span className="maf-quick-label">یا جست‌وجو در فهرست کامل</span>
              <SetupBankPicker value={bankName} onSelect={selectBank} />
            </div>
          </div>
        )}

        {needsPlace && (
          <div className="maf-quick-stack">
            {quickPlaceList.length > 0 && (
              <div className="maf-quick-block">
                <span className="maf-quick-label">
                  {kind === "broker"
                    ? "کارگزاری‌های بورس"
                    : kind === "exchange"
                      ? "صرافی‌های پرکاربرد"
                      : kind === "cold"
                        ? "کیف پول‌های سخت‌افزاری"
                        : "کیف پول‌های پرکاربرد"}
                </span>
                <div className="maf-quick-grid">
                  {quickPlaceList.map((w) => {
                    const on = place === w.name;
                    return (
                      <button
                        key={w.name}
                        type="button"
                        className="maf-quick-chip"
                        data-on={on || undefined}
                        aria-pressed={on}
                        onClick={() => {
                          setPlace(w.name);
                          setPreview(false);
                          setMessage("");
                        }}
                      >
                        {w.logo ? (
                          <span className="maf-quick-logo">
                            <AssetLogo userLogoUrl={w.logo} name={w.name} size={22} radius={6} />
                          </span>
                        ) : null}
                        <span className="maf-quick-name">{w.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {kind !== "broker" && kind !== "cold" && (
              <div className="maf-picker-wrap">
                <span className="maf-quick-label">یا انتخاب از فهرست کامل</span>
                <CatalogPicker
                  label={kind === "exchange" ? "انتخاب صرافی" : "انتخاب کیف پول"}
                  value={place}
                  options={places.map((w) => ({
                    id: w.name,
                    label: w.name,
                    mark: w.logo ? <AssetLogo userLogoUrl={w.logo} name={w.name} size={26} /> : undefined,
                  }))}
                  onSelect={(value) => {
                    setPlace(value);
                    setPreview(false);
                    setMessage("");
                  }}
                />
              </div>
            )}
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
                </button>
              );
            })}
          </div>
          {bankSymbol && (
            <p className="maf-hint">
              {bankSymbol === "IRT"
                ? "حساب بانک ایرانی به‌صورت خودکار به تومان ثبت می‌شود."
                : `ارز این حساب به‌صورت خودکار ${currencyLabel(bankSymbol)} است.`}
            </p>
          )}
          {kind === "exchange" && currency?.symbol === "IRT" && (
            <p className="maf-hint">تومان فقط در صرافی داخلی نگهداری می‌شود؛ صرافی‌های خارجی حساب تومانی ندارند.</p>
          )}
        </div>
      </section>

      {/* ── بخش ۳: نام نمایشی و موجودی اولیه ── */}
      <section className="maf-section" aria-label="نام و موجودی اولیه">
        <header className="maf-sec-head">
          <span className="maf-step num">{toFaDigits("3")}</span>
          <div className="min-w-0">
            <h3 className="maf-sec-title">نام و موجودی اولیه</h3>
            <p className="maf-sec-sub">نام حساب خودکار پر می‌شود؛ فقط در صورت تمایل ویرایشش کنید</p>
          </div>
        </header>

        <div className="maf-fields-grid">
          <label className="maf-field-wrap">
            <span className="maf-label-row">
              <span className="label">نام نمایشی حساب</span>
              {isAutoNameActive && <span className="maf-auto-pill">خودکار</span>}
              {nameTouched && autoName && (
                <button type="button" className="maf-reset-name" onClick={resetToAutoName}>
                  بازگشت به «{autoName}»
                </button>
              )}
            </span>
            <input
              className="field"
              value={accountName}
              onChange={(e) => {
                setName(e.target.value);
                setNameTouched(true);
              }}
              placeholder={needsPlace ? "مثلاً تومان - نوبیتکس" : kind === "bank" ? "مثلاً سان‌رایت یا بانک ملت" : "مثلاً صندوق نقدی"}
            />
          </label>
          <label className="maf-field-wrap">
            <span className="label">موجودی اولیه{currency ? ` (${currencyLabel(currency.symbol)})` : ""}</span>
            <AmountInput
              className="field num"
              dir="ltr"
              inputMode="decimal"
              value={openingQty}
              onChange={(e) => setOpeningQty(e.target.value.replace(/[^0-9.]/g, ""))}
              unit={openingUnit}
              placeholder="0"
            />
          </label>
        </div>

        {askPrice && qty.gt(0) && (
          <div className="maf-cost-box">
            <label className="block space-y-1.5">
              <span className="label">
                {isNonUsdForeignFiat
                  ? `نرخ هر واحد ${currencyLabel(currency.symbol)} به تومان (برای موجودی اولیه الزامی)`
                  : "قیمت خرید هر واحد به تومان (اختیاری)"}
              </span>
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
          <div className="min-w-0">
            <h3 className="maf-sec-title">تاریخ افتتاحیه و یادداشت (اختیاری)</h3>
            <p className="maf-sec-sub">در صورت خالی ماندن، تاریخ امروز ثبت می‌شود</p>
          </div>
        </header>

        <div className="maf-fields-grid">
          <div className="maf-field-wrap">
            <span className="label">تاریخ افتتاحیه</span>
            <JalaliDatePicker value={openingDate} onChange={setOpeningDate} ariaLabel="تاریخ افتتاحیه" />
          </div>
          <label className="maf-field-wrap">
            <span className="label">یادداشت</span>
            <input
              className="field"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="یادداشت کوتاه"
            />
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
            بررسی نهایی و ثبت حساب
          </button>
        </div>
      ) : (
        <section className="maf-preview-card" aria-label="بررسی نهایی حساب">
          <div className="maf-preview-banner">
            <span>بررسی نهایی قبل از ثبت</span>
            <span className="maf-preview-badge">هنوز ثبت نشده</span>
          </div>

          <div className="maf-preview-body">
            <div className="maf-preview-id">
              <BrandMark bank={selectedBank} place={placeInfo} kindMeta={activeKind} size={46} />
              <div className="min-w-0 flex-1">
                <b className="maf-preview-name">{accountName}</b>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="acct-kind-pill" data-kind={kind}>
                    {selectedBank?.name === "سان‌رایت" ? "مؤسسه پرداخت" : activeKind.label}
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
                <div className="min-w-0">
                  <span className="muted block text-[length:var(--fs-micro)]">موجودی افتتاحیه</span>
                  <strong className="num text-[length:var(--fs-md)]" dir="rtl">
                    {currency?.symbol === "IRT"
                      ? formatMoney(qty.toFixed(0), "IRT")
                      : `${toFaDigits(qty.toString())} ${currencyLabel(currency?.symbol ?? "USD")}`}
                  </strong>
                </div>
                <div className="min-w-0 text-end">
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
        <p role="status" className={`maf-status ${messageOk ? "is-ok" : ""}`}>
          {message}
        </p>
      )}
    </div>
  );
}
