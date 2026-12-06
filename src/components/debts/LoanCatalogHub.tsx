"use client";

import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { evaluateLoanEconomics } from "@/features/loans/economics";
import {
  LOAN_CATEGORIES,
  LOAN_CATEGORY_LABELS,
  LOAN_GUARANTEE_LABELS,
  LOAN_INTEREST_TYPE_LABELS,
  LOAN_PROVIDER_TYPE_LABELS,
  LOAN_STATUS_LABELS,
  type LoanCategoryKey,
  type LoanGuaranteeType,
  type LoanProductDTO,
  type LoanProviderDTO,
  type LoanProviderType,
} from "@/features/loans/types";
import { faCount, formatMoney, getDualDate, toFaDigits } from "@/lib/format";
import CatalogPicker, { type CatalogOption } from "@/components/ui/CatalogPicker";
import Icon from "@/components/ui/Icon";
import LoanComparisonPanel from "./LoanComparisonPanel";
import LoanRegisterSheet, { type BankAccountLite } from "./LoanRegisterSheet";

type SubModule = "my_loans" | "explorer";
type ExplorerView = "browse" | "compare";

function fmtToman(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "نامشخص";
  return formatMoney(String(Math.round(v)), "IRT");
}

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "نامشخص";
  return `${toFaDigits(String(v))}٪`;
}

function fmtMonths(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "نامشخص";
  return `${toFaDigits(String(v))} ماه`;
}

function fmtBool(v: boolean | null | undefined): string {
  if (v === true) return "بله";
  if (v === false) return "خیر";
  return "نامشخص";
}

function brandStyle(color: string): CSSProperties {
  return { ["--brand" as string]: color };
}

export default function LoanCatalogHub({
  myLoansCount,
  providers,
  products,
  bankAccounts,
  today,
  initialSubModule = "my_loans",
  children,
}: {
  myLoansCount: number;
  providers: LoanProviderDTO[];
  products: LoanProductDTO[];
  bankAccounts: BankAccountLite[];
  today: string;
  initialSubModule?: SubModule;
  /** Sub-module 1: User's registered loans view (server-rendered, isolated from catalog) */
  children: ReactNode;
}) {
  const schemesSectionRef = useRef<HTMLElement | null>(null);

  const [subModule, setSubModule] = useState<SubModule>(initialSubModule);
  const [explorerView, setExplorerView] = useState<ExplorerView>("browse");

  // Bank & catalog filters
  const [bankSearch, setBankSearch] = useState("");
  const [onlyBanksWithActive, setOnlyBanksWithActive] = useState(true);
  const [selectedBankCode, setSelectedBankCode] = useState<string | null>(null);
  const [providerGroup, setProviderGroup] = useState<"all" | "banking" | "neobank">("all");
  const [selectedCategory, setSelectedCategory] = useState<LoanCategoryKey | "all">("all");
  const [selectedGuarantee, setSelectedGuarantee] = useState<LoanGuaranteeType | "all">("all");
  const [maxRateFilter, setMaxRateFilter] = useState<string>("");
  const [minAmountFilter, setMinAmountFilter] = useState<string>("");
  const [schemeSearch, setSchemeSearch] = useState("");

  // Compare selection (2..4 active verified loans)
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [detailProduct, setDetailProduct] = useState<LoanProductDTO | null>(null);
  const [registerProduct, setRegisterProduct] = useState<LoanProductDTO | null | "manual">(null);
  const [toast, setToast] = useState<string | null>(null);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const handleSelectBank = (code: string) => {
    const next = selectedBankCode === code ? null : code;
    setSelectedBankCode(next);
    if (next && typeof window !== "undefined" && window.innerWidth < 1024) {
      window.setTimeout(() => {
        schemesSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  };

  // Separate direct banks & credit institutions from neobanks / non-bank credit
  const filteredProviders = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return providers.filter((p) => {
      if (onlyBanksWithActive && p.activeProductCount === 0) return false;
      if (providerGroup === "banking" && !["bank", "credit_institution"].includes(p.providerType)) return false;
      if (providerGroup === "neobank" && !["neobank_credit", "non_bank_other"].includes(p.providerType)) return false;
      if (q && !p.nameFa.toLowerCase().includes(q) && !p.shortNameFa.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [providers, bankSearch, onlyBanksWithActive, providerGroup]);

  const directBankProviders = useMemo(
    () => filteredProviders.filter((p) => p.providerType === "bank" || p.providerType === "credit_institution"),
    [filteredProviders],
  );
  const neobankProviders = useMemo(
    () => filteredProviders.filter((p) => p.providerType === "neobank_credit" || p.providerType === "non_bank_other"),
    [filteredProviders],
  );

  const activeBanksCount = useMemo(
    () => providers.filter((p) => p.activeProductCount > 0).length,
    [providers],
  );

  const selectedProvider = useMemo(
    () => (selectedBankCode ? providers.find((p) => p.code === selectedBankCode) ?? null : null),
    [providers, selectedBankCode],
  );

  const filteredProducts = useMemo(() => {
    const q = schemeSearch.trim().toLowerCase();
    const maxR = maxRateFilter !== "" ? Number(maxRateFilter) : null;
    const minA = minAmountFilter !== "" ? Number(minAmountFilter) * 1_000_000 : null;

    return products.filter((p) => {
      if (p.status !== "active_verified") return false;
      if (selectedBankCode && p.providerCode !== selectedBankCode) return false;
      if (!selectedBankCode && providerGroup === "banking" && !["bank", "credit_institution"].includes(p.providerType)) return false;
      if (!selectedBankCode && providerGroup === "neobank" && !["neobank_credit", "non_bank_other"].includes(p.providerType)) return false;
      if (selectedCategory !== "all" && !p.categories.includes(selectedCategory)) return false;
      if (selectedGuarantee !== "all" && !p.guaranteeTypes.includes(selectedGuarantee)) return false;
      if (maxR != null && Number.isFinite(maxR) && (p.annualInterestRatePct == null || p.annualInterestRatePct > maxR)) return false;
      if (minA != null && Number.isFinite(minA) && minA > 0 && (p.maxAmountToman == null || p.maxAmountToman < minA)) return false;
      if (
        q &&
        !p.nameFa.toLowerCase().includes(q) &&
        !p.providerNameFa.toLowerCase().includes(q) &&
        !p.shortDescription.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    products,
    selectedBankCode,
    providerGroup,
    selectedCategory,
    selectedGuarantee,
    maxRateFilter,
    minAmountFilter,
    schemeSearch,
  ]);

  const comparedProducts = useMemo(
    () => compareIds.map((id) => products.find((p) => p.id === id)).filter((p): p is LoanProductDTO => Boolean(p)),
    [compareIds, products],
  );

  const detailEconomics = useMemo(
    () => (detailProduct ? evaluateLoanEconomics(detailProduct) : null),
    [detailProduct],
  );

  const providerTypeBadge = (type: LoanProviderType) => LOAN_PROVIDER_TYPE_LABELS[type];

  const guaranteeFilterOptions = useMemo<CatalogOption[]>(
    () => [
      {
        id: "all",
        label: "همه نوع ضمانت‌ها",
        detail: "نمایش طرح‌ها بدون محدودیت ضمانت",
        mark: <Icon name="shield" size={16} />,
      },
      ...Object.entries(LOAN_GUARANTEE_LABELS).map(([k, label]) => ({
        id: k,
        label,
        detail: "فیلتر بر اساس این نوع ضمانت",
        mark: <Icon name="shield" size={16} />,
      })),
    ],
    [],
  );

  const maxRateFilterOptions = useMemo<CatalogOption[]>(
    () => [
      { id: "all", label: "همه نرخ‌های سود", detail: "بدون محدودیت نرخ سالانه", mark: <Icon name="trend-down" size={16} /> },
      { id: "4", label: "حداکثر ۴٪ (قرض‌الحسنه)", detail: "کارمزد قرض‌الحسنه بدون سود بانکی", mark: <Icon name="trend-down" size={16} /> },
      { id: "18", label: "حداکثر ۱۸٪ سالانه", detail: "طرح‌های کم‌بهره و ترجیحی", mark: <Icon name="trend-down" size={16} /> },
      { id: "20", label: "حداکثر ۲۰٪ سالانه", detail: "نرخ متعادل بانکی", mark: <Icon name="trend-down" size={16} /> },
      { id: "23", label: "حداکثر ۲۳٪ سالانه", detail: "نرخ مصوب متداول شبکه بانکی", mark: <Icon name="trend-down" size={16} /> },
    ],
    [],
  );

  const minAmountFilterOptions = useMemo<CatalogOption[]>(
    () => [
      { id: "all", label: "همه مبالغ سقف وام", detail: "بدون محدودیت حداقل سقف تسهیلات", mark: <Icon name="coins" size={16} /> },
      { id: "100", label: "بالای ۱۰۰ میلیون تومان", detail: "حداقل سقف ۱۰۰ میلیون تومان", mark: <Icon name="coins" size={16} /> },
      { id: "300", label: "بالای ۳۰۰ میلیون تومان", detail: "حداقل سقف ۳۰۰ میلیون تومان", mark: <Icon name="coins" size={16} /> },
      { id: "500", label: "بالای ۵۰۰ میلیون تومان", detail: "حداقل سقف ۵۰۰ میلیون تومان", mark: <Icon name="coins" size={16} /> },
      { id: "1000", label: "بالای ۱ میلیارد تومان", detail: "تسهیلات کلان یک میلیارد به بالا", mark: <Icon name="coins" size={16} /> },
    ],
    [],
  );

  const hasActiveSchemeFilters =
    selectedCategory !== "all" ||
    selectedGuarantee !== "all" ||
    maxRateFilter !== "" ||
    minAmountFilter !== "" ||
    schemeSearch.trim() !== "";

  const resetSchemeFilters = () => {
    setSelectedBankCode(null);
    setProviderGroup("all");
    setSelectedCategory("all");
    setSelectedGuarantee("all");
    setMaxRateFilter("");
    setMinAmountFilter("");
    setSchemeSearch("");
  };

  const renderProviderTile = (prov: LoanProviderDTO) => {
    const selected = selectedBankCode === prov.code;
    return (
      <button
        key={prov.id}
        type="button"
        onClick={() => handleSelectBank(prov.code)}
        className="loan-bank-tile"
        style={brandStyle(prov.brandColor)}
        aria-pressed={selected}
      >
        <div className="loan-bank-tile-top">
          <span className="loan-logo-plate">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={prov.logoPath} alt={prov.nameFa} width={36} height={36} loading="lazy" />
          </span>
          <div className="loan-tile-badges">
            <span className="loan-tile-count num">{faCount(prov.activeProductCount)} فعال</span>
            {selected && (
              <span className="loan-tile-check" aria-hidden="true">
                <Icon name="check" size={12} />
              </span>
            )}
          </div>
        </div>
        <div className="loan-tile-body">
          <span className="loan-tile-name">{prov.nameFa}</span>
          <span className="loan-tile-type">{providerTypeBadge(prov.providerType)}</span>
        </div>
      </button>
    );
  };

  return (
    <div className="loan-hub">
      {/* ── Kashi 2.0 Dark Ink Hero Banner ── */}
      <section className="loan-hero" aria-label="خلاصه ماژول وام‌ها">
        <div className="loan-hero-top">
          <div className="loan-hero-copy">
            <span className="loan-hero-eyebrow">
              <span className="loan-hero-dot" aria-hidden="true" />
              مرکز هوشمند تسهیلات بانکی توازن
            </span>
            <h2 className="loan-hero-title">
              مدیریت بدهی‌های واقعی و مقایسه علمی وام‌های فعال بانکی
            </h2>
            <p className="loan-hero-sub">
              فقط طرح‌های «فعال و تأییدشده» نمایش داده می‌شوند؛ نرخ تمام‌شده واقعی (با کارمزد و خواب سپرده)، سپرده و ضمانت هر طرح پیش از تصمیم‌گیری محاسبه می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRegisterProduct("manual")}
            className="loan-hero-cta"
          >
            <Icon name="plus" size={16} />
            ثبت وام جدید
          </button>
        </div>

        <div className="loan-hero-kpis">
          <div className="loan-hero-kpi" data-tone="teal">
            <span className="loan-hero-kpi-label">وام‌های ثبت‌شده من</span>
            <strong className="loan-hero-kpi-val num">{faCount(myLoansCount)} وام</strong>
          </div>
          <div className="loan-hero-kpi" data-tone="mint">
            <span className="loan-hero-kpi-label">طرح‌های فعال بانکی</span>
            <strong className="loan-hero-kpi-val num">{faCount(products.length)} طرح در {faCount(activeBanksCount)} بانک</strong>
          </div>
          <div className="loan-hero-kpi" data-tone="sky">
            <span className="loan-hero-kpi-label">آخرین بررسی کاتالوگ</span>
            <strong className="loan-hero-kpi-val num">{getDualDate(today).jalali}</strong>
          </div>
        </div>
      </section>

      {/* ── Two Independent Sub-Modules Switcher (Web + PWA) ── */}
      <div className="loan-mode-tabs" role="tablist" aria-label="زیرماژول‌های وام">
        <button
          type="button"
          role="tab"
          aria-selected={subModule === "my_loans"}
          onClick={() => setSubModule("my_loans")}
          className="loan-mode-tab"
        >
          <span className="inline-flex items-center gap-1.5">
            <Icon name="debts" size={16} />
            <span>وام‌های من</span>
          </span>
          <span className="loan-mode-count num">{faCount(myLoansCount)}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subModule === "explorer"}
          onClick={() => setSubModule("explorer")}
          className="loan-mode-tab"
        >
          <span className="inline-flex items-center gap-1.5">
            <Icon name="trend-up" size={16} />
            <span>مقایسه و کاتالوگ بانکی</span>
          </span>
          <span className="loan-mode-count num">{faCount(products.length)} فعال</span>
        </button>
      </div>

      {toast && (
        <div className="form-status" data-tone="ok" role="status">
          <Icon name="check" size={16} />
          <span className="flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="icon-btn !min-h-8 !min-w-8"
            aria-label="بستن پیام"
          >
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          SUB-MODULE 1: User's Registered Loans & Debts Management
         ════════════════════════════════════════════════════════════════ */}
      {subModule === "my_loans" ? (
        <div className="loan-panel-stack">{children}</div>
      ) : (
        /* ════════════════════════════════════════════════════════════════
           SUB-MODULE 2: Smart Bank Loan Catalog & Economic Comparison
           ════════════════════════════════════════════════════════════════ */
        <div className="loan-panel-stack">
          {/* Sub-navigation: Browse vs Compare */}
          <div className="loan-subbar">
            <div className="loan-subbar-pills">
              <button
                type="button"
                onClick={() => setExplorerView("browse")}
                data-on={explorerView === "browse" ? "" : undefined}
                className="loan-subpill"
              >
                <Icon name="card" size={14} />
                بانک‌ها و طرح‌های فعال ({faCount(products.length)})
              </button>
              <button
                type="button"
                onClick={() => setExplorerView("compare")}
                data-on={explorerView === "compare" ? "" : undefined}
                className="loan-subpill"
              >
                <Icon name="trend-up" size={14} />
                مقایسه هوشمند ({faCount(compareIds.length)} از ۴)
              </button>
            </div>
            <span className="muted text-[length:var(--fs-xs)]">
              نمایش اختصاصی طرح‌های تأییدشده · بدون وام منقضی
            </span>
          </div>

          {explorerView === "compare" ? (
            <LoanComparisonPanel
              products={comparedProducts}
              onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
              onRegister={(p) => setRegisterProduct(p)}
              onClear={() => setCompareIds([])}
            />
          ) : (
            <>
              {/* ── Section A: Colorful Graphical Bank & Provider Tiles ── */}
              <section className="loan-section" aria-label="انتخاب بانک یا ارائه‌دهنده">
                <div className="loan-bank-head">
                  <div className="min-w-0">
                    <h2 className="text-[length:var(--fs-md)] font-extrabold">انتخاب بانک یا ارائه‌دهنده</h2>
                    <p className="muted mt-0.5 text-[length:var(--fs-xs)]">
                      روی کاشی هر بانک یا سرویس اعتباری بزنید تا طرح‌های فعال همان مجموعه نمایش داده شوند.
                    </p>
                  </div>
                  <div className="loan-bank-controls">
                    <div className="loan-search-box loan-bank-search">
                      <Icon name="search" size={15} />
                      <input
                        type="search"
                        value={bankSearch}
                        onChange={(e) => setBankSearch(e.target.value)}
                        placeholder="جست‌وجوی بانک..."
                        className="field"
                      />
                    </div>
                    <label className="loan-toggle-chip">
                      <input
                        type="checkbox"
                        checked={onlyBanksWithActive}
                        onChange={(e) => setOnlyBanksWithActive(e.target.checked)}
                      />
                      <span>فقط دارای طرح فعال</span>
                    </label>
                  </div>
                </div>

                {/* Provider Type Filter (strictly separating banks from non-bank/neobanks) */}
                <div className="loan-cat-strip" role="group" aria-label="تفکیک نوع ارائه‌دهنده">
                  {(
                    [
                      ["all", "همه ارائه‌دهندگان"],
                      ["banking", "بانک‌ها و مؤسسات اعتباری"],
                      ["neobank", "نئوبانک‌ها و اعتبار دیجیتال"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setProviderGroup(key);
                        setSelectedBankCode(null);
                      }}
                      data-on={providerGroup === key ? "" : undefined}
                      className="loan-cat-chip"
                    >
                      {label}
                    </button>
                  ))}
                  {selectedBankCode && (
                    <button
                      type="button"
                      onClick={() => setSelectedBankCode(null)}
                      className="loan-cat-chip !border-[var(--action)] !text-[var(--action)]"
                    >
                      نمایش همه بانک‌ها
                    </button>
                  )}
                </div>

                {/* Direct Banks & Authorized Credit Institutions Grid */}
                {directBankProviders.length > 0 && (
                  <div className="loan-provider-group">
                    <div className="loan-provider-group-head">
                      <span className="loan-provider-group-title">
                        بانک‌ها و مؤسسات اعتباری مجاز
                        <span className="section-count num">{faCount(directBankProviders.length)}</span>
                      </span>
                    </div>
                    <div className="loan-provider-grid">
                      {directBankProviders.map(renderProviderTile)}
                    </div>
                  </div>
                )}

                {/* Neobanks & Digital Credit Providers (Explicitly Separated) */}
                {neobankProviders.length > 0 && (
                  <div className="loan-neobank-section">
                    <div className="loan-provider-group-head">
                      <span className="loan-provider-group-title">
                        نئوبانک‌ها و ارائه‌دهندگان اعتبار دیجیتال
                        <span className="section-count num">{faCount(neobankProviders.length)}</span>
                      </span>
                      <span className="loan-neobank-badge">جدا از تسهیلات مستقیم شعب بانکی</span>
                    </div>
                    <div className="loan-provider-grid">
                      {neobankProviders.map(renderProviderTile)}
                    </div>
                  </div>
                )}

                {directBankProviders.length === 0 && neobankProviders.length === 0 && (
                  <div className="card p-5 text-center">
                    <p className="text-[length:var(--fs-sm)] font-semibold">بانکی با این عبارت پیدا نشد</p>
                    <p className="muted mt-1 text-[length:var(--fs-xs)]">
                      عبارت جست‌وجو را تغییر دهید یا گزینه «فقط دارای طرح فعال» را بررسی کنید.
                    </p>
                  </div>
                )}
              </section>

              {/* ── Section B: Categories (Swipeable on PWA) & Quick Filters ── */}
              <section className="loan-filter-card" aria-label="فیلتر و دسته‌بندی وام‌ها">
                <div className="loan-filter-head">
                  <div className="loan-filter-title">
                    <span className="loan-filter-title-icon" aria-hidden="true">
                      <Icon name="filter" size={15} />
                    </span>
                    <span>فیلتر و دسته‌بندی طرح‌ها</span>
                  </div>
                  {hasActiveSchemeFilters && (
                    <button
                      type="button"
                      onClick={resetSchemeFilters}
                      className="loan-filter-reset"
                    >
                      <Icon name="x" size={13} />
                      <span>پاک‌کردن فیلترها</span>
                    </button>
                  )}
                </div>

                <div className="loan-cat-strip" role="group" aria-label="دسته‌بندی انواع وام">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("all")}
                    data-on={selectedCategory === "all" ? "" : undefined}
                    className="loan-cat-chip"
                  >
                    همه دسته‌ها
                  </button>
                  {LOAN_CATEGORIES.map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setSelectedCategory(selectedCategory === cat.key ? "all" : cat.key)}
                      data-on={selectedCategory === cat.key ? "" : undefined}
                      className="loan-cat-chip"
                    >
                      {cat.shortLabel}
                    </button>
                  ))}
                </div>

                <div className="loan-filter-fields">
                  <div className="loan-search-box loan-filter-search">
                    <Icon name="search" size={16} />
                    <input
                      type="search"
                      value={schemeSearch}
                      onChange={(e) => setSchemeSearch(e.target.value)}
                      placeholder="جست‌وجوی نام طرح، بانک یا شرط..."
                      aria-label="جست‌وجوی نام طرح یا شرط"
                      className="field"
                    />
                    {schemeSearch && (
                      <button
                        type="button"
                        onClick={() => setSchemeSearch("")}
                        className="loan-search-clear"
                        aria-label="پاک کردن جست‌وجو"
                      >
                        <Icon name="x" size={13} />
                      </button>
                    )}
                  </div>

                  <CatalogPicker
                    variant="filter"
                    label="نوع ضمانت"
                    defaultIcon="shield"
                    options={guaranteeFilterOptions}
                    value={selectedGuarantee}
                    onSelect={(v) => setSelectedGuarantee(v as LoanGuaranteeType | "all")}
                    showAll
                  />

                  <CatalogPicker
                    variant="filter"
                    label="حداکثر نرخ سود"
                    defaultIcon="trend-down"
                    options={maxRateFilterOptions}
                    value={maxRateFilter || "all"}
                    onSelect={(v) => setMaxRateFilter(v === "all" ? "" : v)}
                    showAll
                  />

                  <CatalogPicker
                    variant="filter"
                    label="حداقل سقف وام"
                    defaultIcon="coins"
                    options={minAmountFilterOptions}
                    value={minAmountFilter || "all"}
                    onSelect={(v) => setMinAmountFilter(v === "all" ? "" : v)}
                    showAll
                  />
                </div>
              </section>

              {/* ── Section C: Selected Bank Spotlight + Active Verified Loan Cards ── */}
              <section ref={schemesSectionRef} className="loan-section" aria-label="طرح‌های فعال">
                {selectedProvider ? (
                  <div className="loan-spotlight" style={brandStyle(selectedProvider.brandColor)}>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="loan-logo-plate loan-logo-plate-lg">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={selectedProvider.logoPath} alt={selectedProvider.nameFa} width={40} height={40} />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[length:var(--fs-md)] font-extrabold">
                          طرح‌های فعال {selectedProvider.nameFa}
                        </h2>
                        <p className="muted text-[length:var(--fs-xs)]">
                          {providerTypeBadge(selectedProvider.providerType)} · {faCount(filteredProducts.length)} طرح فعال و تأییدشده
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedBankCode(null)}
                      className="btn btn-soft text-[length:var(--fs-xs)]"
                    >
                      بازگشت به همه بانک‌ها
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[length:var(--fs-md)] font-extrabold">طرح‌های فعال و تأییدشده</h2>
                      <span className="section-count num">{faCount(filteredProducts.length)}</span>
                    </div>
                    {(selectedCategory !== "all" ||
                      selectedGuarantee !== "all" ||
                      maxRateFilter !== "" ||
                      minAmountFilter !== "" ||
                      schemeSearch.trim() !== "") && (
                      <button
                        type="button"
                        onClick={resetSchemeFilters}
                        className="btn btn-ghost text-[length:var(--fs-xs)]"
                      >
                        پاک‌کردن فیلترها
                      </button>
                    )}
                  </div>
                )}

                {filteredProducts.length === 0 ? (
                  <div className="card p-6 text-center">
                    <p className="text-[length:var(--fs-sm)] font-semibold">طرح فعالی با این فیلترها پیدا نشد</p>
                    <p className="muted mt-1 text-[length:var(--fs-xs)]">
                      فقط تسهیلات «فعال و تأییدشده» نمایش داده می‌شوند. فیلترها را ساده‌تر کنید یا بانک دیگری انتخاب کنید.
                    </p>
                    <button
                      type="button"
                      onClick={resetSchemeFilters}
                      className="btn btn-soft mt-3 text-[length:var(--fs-xs)]"
                    >
                      نمایش همه طرح‌های فعال
                    </button>
                  </div>
                ) : (
                  <div className="loan-cards-grid">
                    {filteredProducts.map((p) => {
                      const inCompare = compareIds.includes(p.id);
                      const econ = evaluateLoanEconomics(p);
                      const guaranteeSummary = p.guaranteeTypes.length
                        ? p.guaranteeTypes.slice(0, 2).map((g) => LOAN_GUARANTEE_LABELS[g]).join("، ")
                        : "نامشخص";

                      return (
                        <article
                          key={p.id}
                          className="loan-card"
                          style={brandStyle(p.providerBrandColor)}
                          data-compare={inCompare ? "true" : undefined}
                        >
                          <div className="loan-card-body">
                            {/* Header */}
                            <div className="loan-card-head">
                              <div className="loan-card-identity">
                                <span className="loan-logo-plate loan-logo-plate-sm">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={p.providerLogoPath} alt={p.providerNameFa} width={28} height={28} loading="lazy" />
                                </span>
                                <div className="min-w-0">
                                  <h3 className="loan-card-title">{p.nameFa}</h3>
                                  <p className="loan-card-provider">
                                    {p.providerNameFa} · {providerTypeBadge(p.providerType)}
                                  </p>
                                </div>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1">
                                <span className="badge badge-pos">{LOAN_STATUS_LABELS[p.status]}</span>
                                {p.isTemporaryOrLimited && <span className="badge badge-warn">ظرفیت محدود</span>}
                              </div>
                            </div>

                            {/* Key 4 Financial Metrics */}
                            <dl className="loan-card-metrics">
                              <div className="loan-metric-box">
                                <dt>سقف وام</dt>
                                <dd className="num">{fmtToman(p.maxAmountToman)}</dd>
                              </div>
                              <div className="loan-metric-box">
                                <dt>نرخ سود</dt>
                                <dd className="num">{fmtPct(p.annualInterestRatePct)}</dd>
                              </div>
                              <div className="loan-metric-box">
                                <dt>بازپرداخت</dt>
                                <dd className="num">{fmtMonths(p.maxTermMonths)}</dd>
                              </div>
                              <div className="loan-metric-box">
                                <dt>قسط نمونه</dt>
                                <dd className="num">{fmtToman(p.sampleInstallmentToman)}</dd>
                              </div>
                            </dl>

                            {/* Guarantee, Deposit & EAC Structured Conditions Panel */}
                            <div className="loan-card-conditions">
                              <div className="loan-cond-row">
                                <span className="loan-cond-key">
                                  <span className="loan-cond-ico" data-tone="shield" aria-hidden="true">
                                    <Icon name="shield" size={14} />
                                  </span>
                                  <span>ضمانت</span>
                                </span>
                                <span className="loan-cond-val">
                                  {guaranteeSummary}
                                  {p.guaranteeTypes.length > 2 ? ` (+${faCount(p.guaranteeTypes.length - 2)})` : ""}
                                </span>
                              </div>

                              <div className="loan-cond-row">
                                <span className="loan-cond-key">
                                  <span className="loan-cond-ico" data-tone="deposit" aria-hidden="true">
                                    <Icon name="lock" size={14} />
                                  </span>
                                  <span>سپرده</span>
                                </span>
                                {p.requiresDeposit === false ? (
                                  <span className="loan-cond-pill" data-tone="pos">
                                    بدون نیاز به سپرده
                                  </span>
                                ) : p.requiresDeposit === true ? (
                                  <span className="loan-cond-pill" data-tone="warn">
                                    {p.depositSleepMonths
                                      ? `لازم دارد · ${toFaDigits(String(p.depositSleepMonths))} ماه خواب`
                                      : "نیاز به سپرده"}
                                  </span>
                                ) : (
                                  <span className="loan-cond-pill" data-tone="muted">
                                    نامشخص
                                  </span>
                                )}
                              </div>

                              {econ.effectiveAnnualCostPct != null && (
                                <div className="loan-cond-row loan-cond-row-eac">
                                  <span className="loan-cond-key">
                                    <span className="loan-cond-ico" data-tone="eac" aria-hidden="true">
                                      <Icon name="trend-up" size={14} />
                                    </span>
                                    <span>نرخ تمام‌شده واقعی</span>
                                  </span>
                                  <span className="loan-cond-pill num" data-tone="eac">
                                    {fmtPct(econ.effectiveAnnualCostPct)}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 3 Crisp Touch-Friendly Actions */}
                          <div className="loan-card-actions">
                            <button
                              type="button"
                              onClick={() => setDetailProduct(p)}
                              className="btn btn-ghost"
                            >
                              مشاهده جزئیات
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCompare(p.id)}
                              disabled={!inCompare && compareIds.length >= 4}
                              className={`btn ${inCompare ? "btn-primary" : "btn-soft"}`}
                            >
                              {inCompare ? "در مقایسه ✓" : "مقایسه"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRegisterProduct(p)}
                              className="btn btn-primary"
                            >
                              ثبت این وام
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {/* ── Sticky Floating Compare Bar (PWA Safe — Above Bottom Nav!) ── */}
          {compareIds.length > 0 && explorerView === "browse" && (
            <div className="loan-compare-bar" role="region" aria-label="نوار مقایسه وام‌ها">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="loan-compare-logos" aria-hidden="true">
                  {comparedProducts.map((cp) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={cp.id}
                      src={cp.providerLogoPath}
                      alt=""
                      width={26}
                      height={26}
                      className="loan-compare-mini"
                    />
                  ))}
                </div>
                <div className="text-[length:var(--fs-xs)]">
                  <b>{faCount(compareIds.length)} از ۴ وام</b> انتخاب شده
                  {compareIds.length < 2 && <span className="opacity-75"> (حداقل ۱ مورد دیگر انتخاب کنید)</span>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCompareIds([])}
                  className="rounded-lg px-2.5 py-2 text-[length:var(--fs-xs)] text-white/80 hover:text-white"
                >
                  پاک‌کردن
                </button>
                <button
                  type="button"
                  disabled={compareIds.length < 2}
                  onClick={() => setExplorerView("compare")}
                  className="loan-hero-cta !min-h-10 !px-3.5 disabled:opacity-45"
                >
                  مشاهده مقایسه هوشمند
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Full Scheme Detail Bottom Sheet (PWA) / Dialog (Web) ── */}
      {detailProduct && detailEconomics && (
        <div
          className="loan-sheet-overlay fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={`جزئیات ${detailProduct.nameFa}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailProduct(null);
          }}
        >
          <div className="loan-sheet-panel sheet-in" style={brandStyle(detailProduct.providerBrandColor)}>
            <div className="loan-sheet-grabber" aria-hidden="true" />
            <div className="loan-sheet-head">
              <div className="flex items-center gap-3 min-w-0">
                <span className="loan-logo-plate">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={detailProduct.providerLogoPath} alt={detailProduct.providerNameFa} width={34} height={34} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[length:var(--fs-md)] font-extrabold leading-snug">{detailProduct.nameFa}</h2>
                  <p className="muted text-[length:var(--fs-xs)]">
                    {detailProduct.providerNameFa} · {LOAN_STATUS_LABELS[detailProduct.status]}
                    {detailProduct.lastVerifiedAt ? ` · تأیید: ${getDualDate(detailProduct.lastVerifiedAt).jalali}` : ""}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setDetailProduct(null)} className="icon-btn" aria-label="بستن">
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="loan-sheet-body space-y-4">
              <p className="text-[length:var(--fs-sm)] leading-relaxed">{detailProduct.shortDescription}</p>

              {/* Categories */}
              <div className="flex flex-wrap gap-1.5">
                {detailProduct.categories.map((c) => (
                  <span key={c} className="badge badge-neutral">
                    {LOAN_CATEGORY_LABELS[c]}
                  </span>
                ))}
                {detailProduct.capacityNote && <span className="badge badge-warn">{detailProduct.capacityNote}</span>}
              </div>

              {/* Financial & Economic Details */}
              <div className="grid gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--sunken)] p-3.5 text-[length:var(--fs-xs)] sm:grid-cols-2">
                <div><span className="muted">حداقل مبلغ: </span><b className="num">{fmtToman(detailProduct.minAmountToman)}</b></div>
                <div><span className="muted">حداکثر مبلغ: </span><b className="num">{fmtToman(detailProduct.maxAmountToman)}</b></div>
                <div>
                  <span className="muted">نرخ سود سالانه: </span>
                  <b className="num">{fmtPct(detailProduct.annualInterestRatePct)} ({LOAN_INTEREST_TYPE_LABELS[detailProduct.interestType]})</b>
                </div>
                <div>
                  <span className="muted">نرخ تمام‌شده واقعی سالانه (با کارمزد و خواب سپرده): </span>
                  <b className="num">
                    {detailEconomics.effectiveAnnualCostPct != null
                      ? `${fmtPct(detailEconomics.effectiveAnnualCostPct)}${detailEconomics.eacStatus === "partial_estimate" ? " (برآورد ناقص)" : ""}`
                      : "برآورد ناقص"}
                  </b>
                </div>
                <div><span className="muted">مدت بازپرداخت: </span><b className="num">{fmtMonths(detailProduct.minTermMonths)} تا {fmtMonths(detailProduct.maxTermMonths)}</b></div>
                <div><span className="muted">قسط نمونه (سقف وام): </span><b className="num">{fmtToman(detailEconomics.monthlyInstallmentToman)}</b></div>
                <div><span className="muted">مجموع سود/کارمزد نمونه: </span><b className="num">{fmtToman(detailEconomics.totalInterestToman)}</b></div>
                <div><span className="muted">مجموع بازپرداخت نمونه: </span><b className="num">{fmtToman(detailEconomics.totalRepaymentToman)}</b></div>
                <div><span className="muted">کارمزد/بیمه اجباری: </span><b className="num">{detailEconomics.totalMandatoryFeesToman > 0 ? fmtToman(detailEconomics.totalMandatoryFeesToman) : detailProduct.otherCostsNote || "نامشخص"}</b></div>
                <div><span className="muted">تسویه زودتر از موعد: </span><b>{fmtBool(detailProduct.earlySettlementAllowed)}</b></div>
                <div><span className="muted">جریمه دیرکرد: </span><b className="num">{fmtPct(detailProduct.latePenaltyPct)}</b></div>
                <div><span className="muted">هزینه واقعی اقتصادی: </span><b className="num">{fmtToman(detailEconomics.trueEconomicCostToman)}</b></div>
              </div>

              {/* Eligibility & Guarantee Details */}
              <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-[length:var(--fs-xs)] leading-relaxed">
                <p className="font-bold text-[var(--text)]">شرایط دریافت و ضمانت</p>
                <p><span className="muted">انواع ضمانت: </span><b>{detailProduct.guaranteeTypes.map((g) => LOAN_GUARANTEE_LABELS[g]).join("، ") || "نامشخص"}</b></p>
                <p><span className="muted">تعداد ضامن: </span><b className="num">{detailProduct.guarantorCount != null ? toFaDigits(String(detailProduct.guarantorCount)) : "نامشخص"}</b></p>
                <p><span className="muted">نیاز به اعتبارسنجی: </span><b>{fmtBool(detailProduct.requiresCreditCheck)}</b> · <span className="muted">چک: </span><b>{fmtBool(detailProduct.requiresCheque)}</b> · <span className="muted">سند ملکی: </span><b>{fmtBool(detailProduct.requiresPropertyDeed)}</b></p>
                <p><span className="muted">نیاز به سپرده: </span><b>{fmtBool(detailProduct.requiresDeposit)}</b> · <span className="muted">مسدودی سپرده: </span><b>{fmtBool(detailProduct.requiresDepositBlock)}</b> · <span className="muted">خواب سپرده: </span><b className="num">{fmtMonths(detailProduct.depositSleepMonths)}</b></p>
                {detailProduct.employmentConditions && <p><span className="muted">شرایط شغلی: </span>{detailProduct.employmentConditions}</p>}
                {detailProduct.customerConditions && <p><span className="muted">شرایط مشتری: </span>{detailProduct.customerConditions}</p>}
                {detailProduct.restrictions && <p><span className="muted">محدودیت‌ها: </span>{detailProduct.restrictions}</p>}
                {detailProduct.sourceNote && <p className="muted pt-1">منبع اطلاعات: {detailProduct.sourceNote}</p>}
              </div>
            </div>

            <div className="loan-sheet-foot">
              <button
                type="button"
                onClick={() => {
                  toggleCompare(detailProduct.id);
                  setDetailProduct(null);
                }}
                className="btn btn-soft flex-1 sm:flex-none text-[length:var(--fs-xs)]"
              >
                {compareIds.includes(detailProduct.id) ? "حذف از مقایسه" : "افزودن به مقایسه"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = detailProduct;
                  setDetailProduct(null);
                  setRegisterProduct(chosen);
                }}
                className="btn btn-primary flex-1 sm:flex-none text-[length:var(--fs-xs)]"
              >
                ثبت این وام در بدهی‌های من
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Pre-filled User Loan Registration Sheet ── */}
      {registerProduct !== null && (
        <LoanRegisterSheet
          product={registerProduct === "manual" ? null : registerProduct}
          products={products}
          bankAccounts={bankAccounts}
          today={today}
          onClose={() => setRegisterProduct(null)}
          onRegistered={(msg) => {
            setRegisterProduct(null);
            setSubModule("my_loans");
            setToast(msg);
          }}
        />
      )}
    </div>
  );
}
