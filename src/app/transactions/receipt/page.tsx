import Link from "next/link";
import type { ReactNode } from "react";
import { ensureAuth } from "@/lib/authGuard";
import { getTransactionById } from "@/features/ledger/queries";
import { getEntryFxSnapshots } from "@/features/ledger/fxSnapshots";
import { EmptyState } from "@/components/ui/Card";
import Icon, { type IconName } from "@/components/ui/Icon";
import ReceiptAccountLogo from "@/components/transactions/ReceiptAccountLogo";
import DateTile from "@/components/ui/DateTile";
import FormattedMoney from "@/components/ui/FormattedMoney";
import { ReceiptCode, ReceiptPrint } from "@/components/transactions/ReceiptActions";
import { humanizeEntry, localizeStablecoinsInText, plainAccountName } from "@/lib/tx";
import { amountToWords } from "@/lib/numberToWords";
import { D } from "@/domain/decimal";
import { formatJalaliIso, formatMoney, jalaliWeekdayName, toFaDigits } from "@/lib/format";
import { iranHoliday } from "@/lib/iranHolidays";
import { getLatestUsdIrtRate } from "@/lib/fx";
import { getSubscriptionPaymentByEntryId } from "@/features/subscriptions/service";
import { SUBSCRIPTION_PAYMENT_KIND_LABELS } from "@/features/subscriptions/catalog";
import { IntermediaryLogo, SubscriptionServiceLogo } from "@/components/subscriptions/SubscriptionLogos";

export const dynamic = "force-dynamic";

export const metadata = { title: "رسید تراکنش" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const SOURCE_LABEL: Record<string, string> = { manual: "دستی", plan: "اجرا شده از برنامه", import: "درون‌ریزی" };

const TITLE_BY_TYPE: Record<string, string> = {
  expense: "هزینه ثبت شد",
  income: "درآمد ثبت شد",
  transfer: "انتقال ثبت شد",
  fx: "تبدیل ارز ثبت شد",
  debt_repayment: "بازپرداخت ثبت شد",
  installment: "قسط ثبت شد",
  buy: "خرید ثبت شد",
  sell: "فروش ثبت شد",
};

/** «پرداخت شد» ONLY applies to expenses and debt/installment repayments — never transfers, income, or FX conversions. */
const PAID_STAMP_TYPES = new Set(["expense", "debt_repayment", "installment"]);

type Status = "success" | "pending" | "failed";
const STATUS_ICON: Record<Status, IconName> = { success: "check", pending: "clock", failed: "x" };

/**
 * Iranian tracking number (شماره پیگیری / RRN):
 * Must be purely numeric and displayed in Persian digits.
 */
function toNumericTrackingCode(reference: string | null | undefined, entryId: string): string {
  const cleanRef = reference ? reference.replace(/\D/g, "") : "";
  if (cleanRef.length >= 6) return cleanRef;

  const hex = entryId.replace(/-/g, "");
  let hash = 0n;
  for (let i = 0; i < Math.min(hex.length, 12); i++) {
    hash = hash * 16n + BigInt(parseInt(hex[i], 16));
  }
  const digits = (hash % 9000000000n + 1000000000n).toString();
  return cleanRef ? `${cleanRef}${digits}`.slice(-10) : digits;
}

/** «۰۹:۱۲» at Tehran time — the moment the entry was committed. */
function tehranTime(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return toFaDigits(t);
}

/**
 * «رسید تراکنش» — Kashi 2.0 payment & movement receipt for Desktop Web, Mobile PWA & Print/PDF.
 */
export default async function ReceiptPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id ?? undefined;
  const sp = await searchParams;
  const id = typeof sp.id === "string" ? sp.id : "";
  const entry = id ? await getTransactionById(id, userId) : null;

  if (!entry) {
    return (
      <div className="receipt-page">
        <div className="card">
          <EmptyState
            icon="receipt"
            title="رسیدی با این شناسه پیدا نشد"
            action={
              <Link href="/transactions" className="btn btn-soft">
                بازگشت به تراکنش‌ها
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const [fxBy, fx, subPayment] = await Promise.all([
    getEntryFxSnapshots([entry.id]),
    getLatestUsdIrtRate(),
    getSubscriptionPaymentByEntryId(entry.id, userId).catch(() => null),
  ]);
  const snap = fxBy.get(entry.id) ?? null;
  const h = humanizeEntry(entry);
  const rate = fx.rate && D(fx.rate).gt(0) ? String(fx.rate) : null;

  const frozenToman = h.nativeIrt ?? (snap?.irtAmount && D(snap.irtAmount).gt(0) ? D(snap.irtAmount).toFixed(0) : null);
  const toman = frozenToman ?? (rate ? D(h.amountExact).mul(rate).toFixed(0) : null);
  const words = toman ? amountToWords(toman, "toman") : null;

  const status: Status = entry.status === "void" ? "failed" : entry.source === "import" && !entry.reviewed ? "pending" : "success";
  const title =
    status === "failed" ? "تراکنش ابطال شد" : status === "pending" ? "در انتظار بررسی" : (TITLE_BY_TYPE[entry.type] ?? "تراکنش ثبت شد");
  const description =
    status === "failed"
      ? "این سند با یک سند معکوس خنثی شده است و در گزارش‌ها حساب نمی‌شود."
      : status === "pending"
        ? "این تراکنش از پیامک یا فایل بانک آمده است و هنوز تأیید نشده."
        : localizeStablecoinsInText(entry.description);

  const stampLabel =
    status === "failed"
      ? "ابطال شد"
      : status === "pending"
        ? "در انتظار تأیید"
        : PAID_STAMP_TYPES.has(entry.type)
          ? "پرداخت شد"
          : null;

  const category = entry.categoryName ?? null;
  const numericCode = toNumericTrackingCode(entry.reference, entry.id);
  const faCode = toFaDigits(numericCode);
  const time = tehranTime(entry.createdAt);
  const holiday = iranHoliday(entry.entryDate);
  const weekday = jalaliWeekdayName(entry.entryDate);

  const rows: [string, ReactNode][] = [];
  const add = (label: string, value: ReactNode | null | undefined) => {
    if (value != null && value !== "") rows.push([label, value]);
  };
  const fromLine = entry.lines.find((l) => D(l.baseValue).lt(0));
  const toLine =
    entry.lines.find((l) => D(l.baseValue).gt(0) && l.accountType !== "expense") ??
    entry.lines.find((l) => D(l.baseValue).gt(0));

  add("نوع تراکنش", h.typeLabel);
  if (h.from) {
    const fromName = plainAccountName(h.from);
    const fromLabel = entry.type === "income" ? "منبع درآمد" : "حساب مبدأ";
    add(
      fromLabel,
      <span className="receipt-account">
        <ReceiptAccountLogo accountName={fromName} symbol={fromLine?.symbol} size={30} entryType={entry.type} />
        <span className="receipt-account-name">{fromName}</span>
      </span>,
    );
  }
  if (entry.type === "expense" || entry.type === "installment" || entry.type === "debt_repayment") {
    add("بابت", localizeStablecoinsInText(entry.description) || entry.categoryName || null);
    if (entry.categoryName) add("دسته", entry.categoryName);
    if (subPayment) {
      add(
        "سرویس اشتراکی",
        <span className="receipt-account">
          <SubscriptionServiceLogo slug={subPayment.serviceSlug} name={subPayment.serviceName} size={22} />
          <span className="receipt-account-name">{subPayment.serviceName}</span>
        </span>,
      );
      add("نوع اشتراک", SUBSCRIPTION_PAYMENT_KIND_LABELS[subPayment.paymentKind]);
      if (subPayment.intermediaryName) {
        add(
          "واسطه پرداخت",
          <span className="receipt-account">
            <IntermediaryLogo
              slug={subPayment.intermediarySlug}
              name={subPayment.intermediaryName}
              logoUrl={subPayment.intermediaryLogoUrl}
              size={22}
            />
            <span className="receipt-account-name">{subPayment.intermediaryName}</span>
          </span>,
        );
      }
    }
  } else {
    if (h.to) {
      const toName = plainAccountName(h.to);
      add(
        "به حساب",
        <span className="receipt-account">
          <ReceiptAccountLogo accountName={toName} symbol={toLine?.symbol} size={30} entryType={entry.type} />
          <span className="receipt-account-name">{toName}</span>
        </span>,
      );
    }
    add("دسته", category);
  }
  const displayFeeToman =
    h.feeToman ?? (h.feeBase && (snap?.fxRate || rate) ? D(h.feeBase).mul(snap?.fxRate || rate!).toFixed(0) : null);
  if (displayFeeToman) {
    if (h.grossToman) {
      add(
        entry.type === "fx" || entry.type === "sell" ? "فروش ناخالص" : "برداشت از مبدأ",
        <FormattedMoney value={formatMoney(h.grossToman, "IRT")} />,
      );
    }
    add(
      "کارمزد کسرشده",
      <span className="num" dir="rtl" style={{ color: "var(--negative)" }}>
        <FormattedMoney value={formatMoney(displayFeeToman, "IRT")} />
      </span>,
    );
    if (h.grossToman && h.nativeIrt) {
      add(
        "خالص دریافتی",
        <span className="num" dir="rtl" style={{ color: "var(--positive)" }}>
          <FormattedMoney value={formatMoney(h.nativeIrt, "IRT")} />
        </span>,
      );
    }
  }
  add("مقدار", h.qtyLabel ? <span className="num" dir="rtl">{h.qtyLabel}</span> : null);
  add("معادل دلاری", <FormattedMoney value={formatMoney(h.amount)} />);
  add("نرخ زمان ثبت", snap ? <FormattedMoney value={formatMoney(snap.fxRate, "IRT")} /> : null);
  add("منبع ثبت", SOURCE_LABEL[entry.source] ?? entry.source);
  add("شماره پیگیری", <ReceiptCode value={numericCode} label={faCode} />);

  return (
    <div className="receipt-page">
      <div className="receipt-toolbar">
        <Link href="/transactions" className="btn btn-ghost">
          <Icon name="chevronRight" size={16} />
          بازگشت به تراکنش‌ها
        </Link>
      </div>

      <section className="receipt" data-status={status} aria-labelledby="receipt-title">
        <header className="receipt-head">
          <div className="receipt-topbar">
            <span className="receipt-type-pill">{h.typeLabel}</span>
            {stampLabel && (
              <span className="receipt-stamp" aria-hidden="true">
                {stampLabel}
              </span>
            )}
          </div>

          <span className="receipt-icon" aria-hidden="true">
            <Icon name={STATUS_ICON[status]} size={26} />
          </span>
          <h1 id="receipt-title" className="receipt-title">
            {title}
          </h1>
          {description && <p className="receipt-desc">{description}</p>}

          <div className="receipt-amount-box">
            <p className="receipt-amount money-nowrap">
              {toman && !frozenToman && <span className="receipt-approx">≈</span>}
              <FormattedMoney value={toman ? formatMoney(toman, "IRT") : formatMoney(h.amount)} />
            </p>
            {words && <p className="receipt-words">{words}</p>}
          </div>
        </header>

        <div className="receipt-body">
          <div className="receipt-date-strip">
            <DateTile iso={entry.entryDate} size="sm" className="receipt-tile" />
            <div className="receipt-date-meta">
              <span className="receipt-date-label">تاریخ و زمان ثبت</span>
              <strong className="receipt-date-val">
                <span>{weekday}، </span>
                <bdi className="num" dir="ltr">
                  {formatJalaliIso(entry.entryDate)}
                </bdi>
              </strong>
              {time && (
                <span className="receipt-date-time">
                  ساعت{" "}
                  <bdi className="num" dir="ltr">
                    {time}
                  </bdi>
                </span>
              )}
            </div>
          </div>

          <dl className="receipt-rows">
            {rows.map(([label, value]) => (
              <div key={label} className="receipt-row">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {holiday && holiday.name !== "جمعه" && <p className="receipt-note">این روز تعطیل رسمی است: {holiday.name}</p>}
        {entry.tags.length > 0 && (
          <div className="receipt-tags">
            {entry.tags.map((t) => (
              <span key={t} className="receipt-tag-chip">
                #{t}
              </span>
            ))}
          </div>
        )}

        <div className="receipt-actions">
          <ReceiptPrint />
          {status !== "failed" && ["expense", "income", "transfer"].includes(entry.type) && (
            <Link href={`/new?repeat=${entry.id}`} className="btn btn-soft">
              <Icon name="refresh" size={16} />
              تکرار
            </Link>
          )}
          <Link href={`/new?type=${entry.type === "income" ? "income" : "expense"}`} className="btn btn-primary">
            <Icon name="plus" size={16} />
            ثبت تراکنش جدید
          </Link>
        </div>
      </section>
    </div>
  );
}
