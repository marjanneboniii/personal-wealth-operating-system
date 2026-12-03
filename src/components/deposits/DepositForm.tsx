"use client";

import { isTomanBankAccount } from "@/features/accounts/classification";
import { useActionState, useEffect, useMemo, useState, type CSSProperties } from "react";
import { createDepositAction } from "@/app/actions/deposits";
import type { ActionResult } from "@/app/actions";
import AccountPicker, { type PickerAccount } from "@/components/ui/AccountPicker";
import AmountInput from "@/components/ui/AmountInput";
import DualDateInput from "@/components/ui/DualDateInput";
import Icon from "@/components/ui/Icon";
import {
  BANK_DEPOSIT_TYPES,
  DEPOSIT_BANKS,
  FIXED_INCOME_FUNDS,
  type BankDepositCategory,
  type BankDepositTypeOption,
  type FixedIncomeFundOption,
  type FundPayoutMode,
} from "@/features/deposits/catalog";
import { formatMoney, formatPct, toFaDigits } from "@/lib/format";
import { normalizeNumericInput } from "@/lib/numericInput";

export type DepositAccountOption = PickerAccount & { toman: boolean };

function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(Date.UTC(y, m - 1 + months, d));
  return dt.toISOString().slice(0, 10);
}

function normFa(raw: string): string {
  return raw
    .replace(/[\u064A\u0649]/g, "\u06CC")
    .replace(/\u0643/g, "\u06A9")
    .replace(/[\u200c\u200f\u200e\u200b]/g, "")
    .trim()
    .toLowerCase();
}

const BANK_CAT_TABS: Array<{ id: "all" | BankDepositCategory; label: string }> = [
  { id: "all", label: "همه" },
  { id: "long_term", label: "بلندمدت" },
  { id: "short_term", label: "کوتاه‌مدت" },
  { id: "certificate", label: "گواهی سپرده" },
  { id: "plan", label: "طرح‌دار" },
  { id: "qarz", label: "قرض‌الحسنه" },
];

const FUND_MODE_TABS: Array<{ id: "all" | FundPayoutMode; label: string }> = [
  { id: "all", label: "همه صندوق‌ها" },
  { id: "monthly", label: "سود نقدی ماهانه" },
  { id: "compound", label: "رشد قیمت واحد (انباشت)" },
];

/** «ثبت سپرده» — section-by-section Kashi 2.0 form; schedules monthly interest without posting principal. */
export default function DepositForm({
  accounts: suppliedAccounts,
  balances,
  today,
  onSaved,
}: {
  accounts: DepositAccountOption[];
  /** Posted balance per account id, in the account's own unit. */
  balances?: Record<string, string>;
  today: string;
  /** Called once a deposit is saved — the sheet around the form closes. */
  onSaved?: () => void;
}) {
  const accounts = useMemo(() => suppliedAccounts.filter(isTomanBankAccount), [suppliedAccounts]);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createDepositAction, null);
  const [kind, setKind] = useState<"bank" | "fund">("bank");

  // Bank deposit catalog state
  const [bankQuery, setBankQuery] = useState("");
  const [selectedBankId, setSelectedBankId] = useState<string>("");
  const [bankCategory, setBankCategory] = useState<"all" | BankDepositCategory>("all");
  const [selectedDepositTypeId, setSelectedDepositTypeId] = useState<string>("");

  // Fixed-income fund catalog state
  const [fundQuery, setFundQuery] = useState("");
  const [fundMode, setFundMode] = useState<"all" | FundPayoutMode>("all");
  const [selectedFundSymbol, setSelectedFundSymbol] = useState<string>("");

  // Core form fields
  const [title, setTitle] = useState("");
  const [institution, setInstitution] = useState("");
  const [principal, setPrincipal] = useState("");
  const [rate, setRate] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [maturityDate, setMaturityDate] = useState("");
  const [accountId, setAccountId] = useState(accounts.length === 1 ? accounts[0].id : "");
  const [payoutId, setPayoutId] = useState("");

  const [handled, setHandled] = useState(state);
  if (state !== handled) {
    setHandled(state);
    if (state?.ok) {
      setTitle("");
      setInstitution("");
      setPrincipal("");
      setRate("");
      setMaturityDate("");
      setSelectedBankId("");
      setSelectedDepositTypeId("");
      setSelectedFundSymbol("");
    }
  }

  useEffect(() => {
    if (state?.ok) onSaved?.();
  }, [state, onSaved]);

  const filteredBanks = useMemo(() => {
    const q = normFa(bankQuery);
    if (!q) return DEPOSIT_BANKS;
    return DEPOSIT_BANKS.filter((b) => normFa(b.name).includes(q));
  }, [bankQuery]);

  const filteredDepositTypes = useMemo(() => {
    if (bankCategory === "all") return BANK_DEPOSIT_TYPES;
    return BANK_DEPOSIT_TYPES.filter((t) => t.category === bankCategory);
  }, [bankCategory]);

  const filteredFunds = useMemo(() => {
    const q = normFa(fundQuery);
    return FIXED_INCOME_FUNDS.filter((f) => {
      if (fundMode !== "all" && f.payoutMode !== fundMode) return false;
      if (!q) return true;
      return normFa(f.symbol).includes(q) || normFa(f.name).includes(q) || normFa(f.manager).includes(q);
    });
  }, [fundQuery, fundMode]);

  const selectedDepositType = useMemo(
    () => BANK_DEPOSIT_TYPES.find((t) => t.id === selectedDepositTypeId) ?? null,
    [selectedDepositTypeId],
  );

  const selectedFund = useMemo(
    () => FIXED_INCOME_FUNDS.find((f) => f.symbol === selectedFundSymbol) ?? null,
    [selectedFundSymbol],
  );

  const activeTone =
    kind === "fund"
      ? selectedFund?.tone ?? "#2d64b3"
      : selectedDepositType?.tone ?? "#0f8a7c";

  function handleKindChange(nextKind: "bank" | "fund") {
    setKind(nextKind);
    setTitle("");
    setInstitution("");
    setRate("");
    setMaturityDate("");
    setSelectedBankId("");
    setSelectedDepositTypeId("");
    setSelectedFundSymbol("");
  }

  function handleSelectBank(bankId: string, bankName: string) {
    setSelectedBankId(bankId);
    setInstitution(bankName);
    if (selectedDepositType) {
      setTitle(`${selectedDepositType.label} — ${bankName}`);
    }
  }

  function handleSelectDepositType(opt: BankDepositTypeOption) {
    setSelectedDepositTypeId(opt.id);
    const bankName = DEPOSIT_BANKS.find((b) => b.id === selectedBankId)?.name || institution.trim();
    setTitle(bankName ? `${opt.label} — ${bankName}` : opt.label);
    setRate(opt.defaultRate);
    if (opt.termMonths && startDate) {
      setMaturityDate(addMonthsIso(startDate, opt.termMonths));
    } else {
      setMaturityDate("");
    }
  }

  function handleSelectFund(fund: FixedIncomeFundOption) {
    setSelectedFundSymbol(fund.symbol);
    setTitle(`${fund.name} (${fund.symbol})`);
    setInstitution(fund.manager);
    setRate(fund.estimatedRate);
    setMaturityDate("");
  }

  const rateNum = Number(normalizeNumericInput(rate, { decimal: true }));
  const principalNum = Number(principal);
  const monthly = principalNum > 0 && rateNum > 0 && rateNum <= 100 ? Math.round((principalNum * rateNum) / 1200) : 0;
  const yearly = monthly * 12;
  const payoutOptions = accounts.filter((a) => a.toman);
  const effectivePayout = payoutId || (accounts.find((a) => a.id === accountId)?.toman ? accountId : "");
  const ready =
    title.trim().length > 0 &&
    monthly > 0 &&
    !!startDate &&
    !!accountId &&
    !!effectivePayout &&
    (!maturityDate || maturityDate > startDate);

  return (
    <form action={action} className="depf-root" style={{ ["--depf-tone" as string]: activeTone } as CSSProperties}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="payoutAccountId" value={effectivePayout} />

      {/* ── بخش ۱: انتخاب نوع سپرده یا صندوق ── */}
      <section className="depf-section depf-section-tinted">
        <div className="depf-sec-head">
          <span className="depf-step num">۱</span>
          <div>
            <h3 className="depf-sec-title">نوع سپرده یا صندوق</h3>
            <p className="depf-sec-sub">سپرده‌های بانکی با سود ماهانه یا صندوق‌های درآمد ثابت بورسی را انتخاب کنید.</p>
          </div>
        </div>

        <div className="depf-kind-grid" role="group" aria-label="نوع سپرده">
          <button
            type="button"
            className="depf-kind-card"
            style={{ ["--kind-tone" as string]: "#0f8a7c" } as CSSProperties}
            data-on={kind === "bank" || undefined}
            aria-pressed={kind === "bank"}
            onClick={() => handleKindChange("bank")}
          >
            <span className="depf-kind-icon" aria-hidden="true">
              <Icon name="accounts" size={18} />
            </span>
            <span className="depf-kind-copy">
              <b>سپرده‌ی بانکی</b>
              <small>کوتاه‌مدت، بلندمدت ۱ تا ۳ ساله، گواهی سپرده و طرح‌دار</small>
            </span>
            {kind === "bank" && (
              <span className="depf-kind-check" aria-hidden="true">
                <Icon name="check" size={11} />
              </span>
            )}
          </button>

          <button
            type="button"
            className="depf-kind-card"
            style={{ ["--kind-tone" as string]: "#2d64b3" } as CSSProperties}
            data-on={kind === "fund" || undefined}
            aria-pressed={kind === "fund"}
            onClick={() => handleKindChange("fund")}
          >
            <span className="depf-kind-icon" aria-hidden="true">
              <Icon name="pie" size={18} />
            </span>
            <span className="depf-kind-copy">
              <b>صندوق درآمد ثابت بورسی</b>
              <small>صندوق‌های با تقسیم سود ماهانه یا انباشت روزشمار</small>
            </span>
            {kind === "fund" && (
              <span className="depf-kind-check" aria-hidden="true">
                <Icon name="check" size={11} />
              </span>
            )}
          </button>
        </div>
      </section>

      {/* ── بخش ۲: کاتالوگ بانک و نوع سپرده / جستجوی صندوق درآمد ثابت ── */}
      {kind === "bank" ? (
        <section className="depf-section">
          <div className="depf-sec-head">
            <span className="depf-step num">۲</span>
            <div>
              <h3 className="depf-sec-title">بانک و نوع سپرده</h3>
              <p className="depf-sec-sub">انتخاب بانک و طرح سپرده، نام و نرخ سود پیشنهادی را خودکار پر می‌کند.</p>
            </div>
          </div>

          <div className="depf-search-wrap">
            <Icon name="search" size={15} />
            <input
              type="search"
              className="field"
              value={bankQuery}
              onChange={(e) => setBankQuery(e.target.value)}
              placeholder="جستجوی نام بانک (مثلاً ملت، پاسارگاد، بلوبانک…)"
              aria-label="جستجوی بانک"
            />
          </div>

          <div className="depf-bank-strip" role="list" aria-label="فهرست بانک‌ها">
            {filteredBanks.map((bank) => {
              const on = selectedBankId === bank.id;
              return (
                <button
                  key={bank.id}
                  type="button"
                  className="depf-bank-chip"
                  data-on={on || undefined}
                  onClick={() => handleSelectBank(bank.id, bank.name)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bank.logo} alt="" width={20} height={20} className="depf-bank-logo" />
                  <span>{bank.name}</span>
                </button>
              );
            })}
          </div>

          <div className="depf-filter-pills" role="tablist" aria-label="دسته‌بندی سپرده بانکی">
            {BANK_CAT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="depf-filter-pill"
                data-on={bankCategory === tab.id || undefined}
                onClick={() => setBankCategory(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="depf-catalog-grid">
            {filteredDepositTypes.map((opt) => {
              const on = selectedDepositTypeId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className="depf-type-card"
                  style={{ ["--item-tone" as string]: opt.tone } as CSSProperties}
                  data-on={on || undefined}
                  onClick={() => handleSelectDepositType(opt)}
                >
                  <div className="depf-type-top">
                    <span className="depf-type-cat">{opt.categoryLabel}</span>
                    <span className="depf-type-rate num">{opt.rateRangeLabel}</span>
                  </div>
                  <b className="depf-type-title">{opt.label}</b>
                  <small className="depf-type-hint">{opt.hint}</small>
                </button>
              );
            })}
          </div>

          {selectedDepositType && !selectedDepositType.hasMonthlyInterest && (
            <p className="depf-warn-box">
              <Icon name="info" size={15} />
              <span>
                حساب‌های قرض‌الحسنه به‌طور معمول <b>۰٪ سود نقدی</b> دارند و یادآور سود ماهانه برای آن‌ها ساخته نمی‌شود. اگر طرح ویژه‌ای با سود ماهانه دارید، نرخ را در بخش بعد وارد کنید؛ در غیر این صورت حساب قرض‌الحسنه در بخش «حساب‌ها» کافی است.
              </span>
            </p>
          )}
        </section>
      ) : (
        <section className="depf-section">
          <div className="depf-sec-head">
            <span className="depf-step num">۲</span>
            <div>
              <h3 className="depf-sec-title">جستجو و انتخاب صندوق درآمد ثابت</h3>
              <p className="depf-sec-sub">نماد یا نام صندوق بورسی را جستجو و انتخاب کنید تا نرخ و مشخصات آن پر شود.</p>
            </div>
          </div>

          <div className="depf-search-wrap">
            <Icon name="search" size={15} />
            <input
              type="search"
              className="field"
              value={fundQuery}
              onChange={(e) => setFundQuery(e.target.value)}
              placeholder="جستجوی نماد یا نام صندوق (مثلاً کمند، همای، افران، اعتماد…)"
              aria-label="جستجوی صندوق درآمد ثابت"
            />
          </div>

          <div className="depf-filter-pills" role="tablist" aria-label="نوع پرداخت سود صندوق">
            {FUND_MODE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="depf-filter-pill"
                data-on={fundMode === tab.id || undefined}
                onClick={() => setFundMode(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredFunds.length > 0 ? (
            <div className="depf-fund-grid" role="list" aria-label="فهرست صندوق‌های درآمد ثابت">
              {filteredFunds.map((fund) => {
                const on = selectedFundSymbol === fund.symbol;
                return (
                  <button
                    key={fund.symbol}
                    type="button"
                    className="depf-fund-card"
                    style={{ ["--item-tone" as string]: fund.tone } as CSSProperties}
                    data-on={on || undefined}
                    onClick={() => handleSelectFund(fund)}
                  >
                    <div className="depf-fund-top">
                      <span className="depf-fund-symbol">{fund.symbol}</span>
                      <span className="depf-fund-rate num">~{formatPct(fund.estimatedRate, 0)}</span>
                    </div>
                    <b className="depf-fund-name">{fund.name}</b>
                    <div className="depf-fund-foot">
                      <span className="depf-fund-manager">{fund.manager}</span>
                      <span className="depf-fund-mode" data-mode={fund.payoutMode}>
                        {fund.payoutMode === "monthly" ? "سود نقدی ماهانه" : "انباشت در قیمت"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="depf-empty-search">
              صندوقی با عبارت «{fundQuery}» در فهرست پیدا نشد؛ می‌توانید نام آن را مستقیماً در بخش بعد وارد کنید.
            </p>
          )}
        </section>
      )}

      {/* ── بخش ۳: مشخصات مالی و نرخ سود ── */}
      <section className="depf-section depf-section-tinted">
        <div className="depf-sec-head">
          <span className="depf-step num">۳</span>
          <div>
            <h3 className="depf-sec-title">مشخصات، مبلغ و نرخ سود</h3>
            <p className="depf-sec-sub">رقم سود ماهانه بر اساس اصل سرمایه و نرخ سالانه محاسبه و یادآوری می‌شود.</p>
          </div>
        </div>

        <div className="depf-two-col">
          <div>
            <label className="label" htmlFor="deposit-title">
              نام سپرده یا صندوق
            </label>
            <input
              id="deposit-title"
              name="title"
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === "bank" ? "مثلاً سپرده بلندمدت یک‌ساله" : "مثلاً صندوق کمند کاریزما"}
              maxLength={120}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="deposit-institution">
              {kind === "bank" ? "بانک (اختیاری)" : "نام سبدگردان یا کارگزاری (اختیاری)"}
            </label>
            <input
              id="deposit-institution"
              name="institution"
              className="field"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder={kind === "bank" ? "مثلاً بانک ملت" : "مثلاً سبدگردان کاریزما"}
              maxLength={80}
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="deposit-principal">
            مبلغ اصل (تومان)
          </label>
          <AmountInput
            id="deposit-principal"
            name="principalToman"
            value={principal}
            onValueChange={setPrincipal}
            placeholder="۰"
            className="field num"
            unit="toman"
          />
        </div>

        <label className="depf-lock-box">
          <input type="checkbox" name="restrictsAccountBalance" />
          <span>
            اصل این سپرده در موجودی همین حساب لحاظ شده و فعلاً قابل برداشت نیست؛ از پول قابل خرج در پیش‌بینی کم شود.
          </span>
        </label>

        <div>
          <label className="label" htmlFor="deposit-rate">
            نرخ سود سالانه (٪)
          </label>
          <input
            id="deposit-rate"
            name="annualRate"
            className="field num"
            inputMode="decimal"
            dir="ltr"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            placeholder={kind === "bank" ? "20.5" : "32"}
            required
          />
          {monthly > 0 && (
            <div className="depf-yield-preview">
              <div>
                <span>سود ماهانهٔ تخمینی</span>
                <b className="num">{formatMoney(String(monthly), "IRT")}</b>
              </div>
              <div>
                <span>جمع سود یک‌ساله</span>
                <b className="num">{formatMoney(String(yearly), "IRT")}</b>
              </div>
            </div>
          )}
        </div>

        <div className="depf-two-col">
          <DualDateInput
            name="startDate"
            value={startDate}
            onChange={setStartDate}
            label="تاریخ شروع (روز واریز سود هر ماه)"
            required
            showGregorian={false}
          />
          <DualDateInput
            name="maturityDate"
            value={maturityDate}
            onChange={setMaturityDate}
            label="تاریخ سررسید (اختیاری)"
            showGregorian={false}
          />
        </div>
      </section>

      {/* ── بخش ۴: حساب‌های مرتبط و ثبت ── */}
      <section className="depf-section">
        <div className="depf-sec-head">
          <span className="depf-step num">۴</span>
          <div>
            <h3 className="depf-sec-title">حساب‌های مرتبط و ثبت نهایی</h3>
            <p className="depf-sec-sub">حساب مبدأ و حساب واریز سود ماهانه را مشخص کنید.</p>
          </div>
        </div>

        <AccountPicker
          label={kind === "bank" ? "حساب بانکی سپرده" : "حساب بانکی مرتبط با صندوق"}
          empty={<p className="muted text-sm">برای ثبت سپرده، ابتدا از بخش حساب‌ها یک حساب بانکی اضافه کنید.</p>}
          name="accountId"
          value={accountId}
          options={accounts}
          balances={balances}
          onChange={setAccountId}
        />

        <AccountPicker
          label="سود ماهانه به کدام حساب واریز می‌شود؟"
          placeholder="انتخاب حساب بانکی"
          value={effectivePayout}
          options={payoutOptions}
          balances={balances}
          onChange={setPayoutId}
        />

        <div>
          <label className="label" htmlFor="deposit-note">
            یادداشت (اختیاری)
          </label>
          <input
            id="deposit-note"
            name="note"
            className="field"
            placeholder="مثلاً شماره قرارداد یا شرط برداشت…"
            maxLength={500}
          />
        </div>

        {state && (
          <p className={`depf-status ${state.ok ? "is-ok" : ""}`} role={state.ok ? "status" : "alert"}>
            {state.message}
          </p>
        )}

        <button type="submit" className="btn btn-primary w-full depf-submit disabled:opacity-40" disabled={pending || !ready}>
          {pending ? "در حال ثبت…" : `ثبت ${kind === "fund" ? "صندوق" : "سپرده"} و زمان‌بندی سود (${toFaDigits("۴")} مرحله)`}
        </button>

        <p className="depf-foot-hint">
          اصل پول را قبلاً در حساب ثبت کرده‌اید؛ اینجا فقط سود ماهانه زمان‌بندی می‌شود و هر ماه با یک ضربه ثبت می‌کنید.
        </p>
      </section>
    </form>
  );
}
