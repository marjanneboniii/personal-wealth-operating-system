"use client";

import { useState, useTransition } from "react";
import {
  createSubscriptionAction,
  deleteSubscriptionAction,
  toggleSubscriptionAction,
  updateSubscriptionAction,
} from "@/app/actions/subscriptions";
import {
  PRESET_SUBSCRIPTION_SERVICES,
  SUBSCRIPTION_CYCLE_LABELS,
  type SubscriptionCycle,
} from "@/features/subscriptions/catalog";
import type { IntermediaryRow, SubscriptionRow } from "@/features/subscriptions/service";
import { IntermediaryLogo, SubscriptionServiceLogo } from "./SubscriptionLogos";
import Icon from "@/components/ui/Icon";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { faCount, formatJalaliIso, formatMoney } from "@/lib/format";

type AccountSimple = {
  id: string;
  name: string;
  symbol: string | null;
};

type Props = {
  initialSubscriptions: SubscriptionRow[];
  intermediaries: IntermediaryRow[];
  accounts: AccountSimple[];
  today: string;
};

export default function SubscriptionsManager({
  initialSubscriptions,
  intermediaries,
  accounts,
  today,
}: Props) {
  const [items, setItems] = useState<SubscriptionRow[]>(initialSubscriptions);
  const [filter, setFilter] = useState<"active" | "inactive" | "all">("all");
  const [editing, setEditing] = useState<SubscriptionRow | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Form state
  const [serviceSlug, setServiceSlug] = useState("chatgpt-plus");
  const [customName, setCustomName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<"USD" | "IRT">("USD");
  const [cycle, setCycle] = useState<SubscriptionCycle>("monthly");
  const [startDate, setStartDate] = useState(today);
  const [nextRenewalDate, setNextRenewalDate] = useState("");
  const [paymentAccountId, setPaymentAccountId] = useState("");
  const [intermediaryId, setIntermediaryId] = useState("");
  const [customIntermediaryName, setCustomIntermediaryName] = useState("");

  const resetForm = () => {
    setEditing(null);
    setServiceSlug("chatgpt-plus");
    setCustomName("");
    setAmount("");
    setCurrency("USD");
    setCycle("monthly");
    setStartDate(today);
    setNextRenewalDate("");
    setPaymentAccountId("");
    setIntermediaryId("");
    setCustomIntermediaryName("");
  };

  const openEdit = (row: SubscriptionRow) => {
    setEditing(row);
    setServiceSlug(row.serviceSlug ?? "custom");
    setCustomName(row.serviceSlug ? "" : row.serviceName);
    setAmount(row.amount);
    setCurrency(row.currency);
    setCycle(row.cycle);
    setStartDate(row.startDate ?? today);
    setNextRenewalDate(row.nextRenewalDate ?? "");
    setPaymentAccountId(row.paymentAccountId ?? "");
    setIntermediaryId(row.intermediaryId ?? "");
    setCustomIntermediaryName("");
    setShowForm(true);
    setFeedback(null);
  };

  const filtered = items.filter((i) =>
    filter === "active" ? i.isActive : filter === "inactive" ? !i.isActive : true,
  );
  const activeCount = items.filter((i) => i.isActive).length;
  const inactiveCount = items.length - activeCount;

  const handleSave = () => {
    const preset = PRESET_SUBSCRIPTION_SERVICES.find((s) => s.slug === serviceSlug);
    const serviceName = serviceSlug === "custom" ? customName.trim() : (preset?.nameFa ?? customName.trim());
    if (!serviceName || !amount.trim()) {
      setFeedback({ ok: false, text: "نام سرویس و مبلغ را وارد کنید." });
      return;
    }

    startTransition(async () => {
      const payload = {
        serviceSlug: serviceSlug === "custom" ? null : serviceSlug,
        serviceName,
        amount: amount.trim(),
        currency,
        cycle,
        startDate: startDate || null,
        nextRenewalDate: nextRenewalDate || null,
        paymentAccountId: paymentAccountId || null,
        intermediaryId: intermediaryId === "custom" ? null : intermediaryId || null,
        customIntermediaryName: intermediaryId === "custom" ? customIntermediaryName.trim() : null,
      };
      const res = editing
        ? await updateSubscriptionAction(editing.id, payload)
        : await createSubscriptionAction(payload);

      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setShowForm(false);
        resetForm();
        window.location.reload();
      }
    });
  };

  const handleToggle = (row: SubscriptionRow) => {
    startTransition(async () => {
      const res = await toggleSubscriptionAction(row.id, !row.isActive);
      if (res.ok) {
        setItems((prev) => prev.map((it) => (it.id === row.id ? { ...it, isActive: !it.isActive } : it)));
      }
      setFeedback({ ok: res.ok, text: res.message });
    });
  };

  const handleDelete = (row: SubscriptionRow) => {
    startTransition(async () => {
      const res = await deleteSubscriptionAction(row.id);
      if (res.ok) {
        setItems((prev) => prev.filter((it) => it.id !== row.id));
      }
      setFeedback({ ok: res.ok, text: res.message });
    });
  };

  return (
    <section className="space-y-3" aria-label="مدیریت اشتراک‌های دیجیتال">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="فیلتر اشتراک‌ها">
          <button
            type="button"
            className="btn btn-soft !min-h-8 !px-3 text-xs"
            data-active={filter === "all" ? "true" : undefined}
            onClick={() => setFilter("all")}
          >
            همه ({faCount(items.length)})
          </button>
          <button
            type="button"
            className="btn btn-soft !min-h-8 !px-3 text-xs"
            data-active={filter === "active" ? "true" : undefined}
            onClick={() => setFilter("active")}
          >
            فعال ({faCount(activeCount)})
          </button>
          <button
            type="button"
            className="btn btn-soft !min-h-8 !px-3 text-xs"
            data-active={filter === "inactive" ? "true" : undefined}
            onClick={() => setFilter("inactive")}
          >
            غیرفعال ({faCount(inactiveCount)})
          </button>
        </div>

        <button
          type="button"
          className="btn btn-primary !min-h-8 !px-3 text-xs"
          onClick={() => {
            resetForm();
            setShowForm((v) => !v);
            setFeedback(null);
          }}
        >
          <Icon name={showForm ? "x" : "plus"} size={14} />
          <span>{showForm ? "بستن" : "افزودن اشتراک"}</span>
        </button>
      </div>

      {feedback && (
        <p
          className="text-xs px-3 py-2 rounded-lg"
          style={{
            background: feedback.ok ? "var(--positive-soft, #e8f7f1)" : "var(--negative-soft, #fdecec)",
            color: feedback.ok ? "var(--positive)" : "var(--negative)",
          }}
          role="status"
        >
          {feedback.text}
        </p>
      )}

      {showForm && (
        <div className="card p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="muted">سرویس اشتراکی</span>
              <select
                className="field"
                value={serviceSlug}
                onChange={(e) => {
                  setServiceSlug(e.target.value);
                  const found = PRESET_SUBSCRIPTION_SERVICES.find((s) => s.slug === e.target.value);
                  if (found) setCurrency(found.defaultCurrency);
                }}
              >
                {PRESET_SUBSCRIPTION_SERVICES.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.nameFa}
                  </option>
                ))}
                <option value="custom">سرویس دلخواه…</option>
              </select>
            </label>

            {serviceSlug === "custom" && (
              <label className="space-y-1 text-xs">
                <span className="muted">نام سرویس (فارسی)</span>
                <input
                  className="field"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="نام اشتراک"
                  maxLength={100}
                />
              </label>
            )}

            <label className="space-y-1 text-xs">
              <span className="muted">مبلغ</span>
              <input
                className="field num"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={currency === "USD" ? "20" : "500000"}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="muted">واحد پول</span>
              <select className="field" value={currency} onChange={(e) => setCurrency(e.target.value as "USD" | "IRT")}>
                <option value="USD">دلار</option>
                <option value="IRT">تومان</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="muted">دوره تمدید</span>
              <select className="field" value={cycle} onChange={(e) => setCycle(e.target.value as SubscriptionCycle)}>
                <option value="monthly">ماهانه</option>
                <option value="quarterly">سه‌ماهه</option>
                <option value="annual">سالانه</option>
              </select>
            </label>

            <div className="space-y-1 text-xs">
              <span className="muted">تاریخ تمدید بعدی</span>
              <JalaliDatePicker
                name="nextRenewalDate"
                ariaLabel="تاریخ تمدید بعدی"
                value={nextRenewalDate}
                onChange={setNextRenewalDate}
              />
            </div>

            <label className="space-y-1 text-xs">
              <span className="muted">روش پرداخت</span>
              <select
                className="field"
                value={paymentAccountId}
                onChange={(e) => setPaymentAccountId(e.target.value)}
              >
                <option value="">انتخاب حساب (اختیاری)</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="muted">واسطه پرداخت</span>
              <select
                className="field"
                value={intermediaryId}
                onChange={(e) => setIntermediaryId(e.target.value)}
              >
                <option value="">پرداخت مستقیم (بدون واسطه)</option>
                {intermediaries.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nameFa}
                  </option>
                ))}
                <option value="custom">واسطه جدید…</option>
              </select>
            </label>

            {intermediaryId === "custom" && (
              <label className="space-y-1 text-xs">
                <span className="muted">نام واسطه (فارسی)</span>
                <input
                  className="field"
                  value={customIntermediaryName}
                  onChange={(e) => setCustomIntermediaryName(e.target.value)}
                  placeholder="نام فروشگاه واسطه"
                  maxLength={80}
                />
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              className="btn btn-ghost !min-h-8 text-xs"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
            >
              انصراف
            </button>
            <button
              type="button"
              className="btn btn-primary !min-h-8 !px-4 text-xs"
              disabled={pending}
              onClick={handleSave}
            >
              {pending ? "در حال ذخیره…" : editing ? "ذخیره تغییرات" : "ثبت اشتراک"}
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="card p-5 text-center text-xs muted">
          اشتراکی در این بخش ثبت نشده است.
        </div>
      ) : (
        <ul className="card list-card" role="list">
          {filtered.map((row) => {
            const amountLabel =
              row.currency === "USD" ? formatMoney(row.amount, "USD") : formatMoney(row.amount, "IRT");
            const remainingLabel =
              row.daysRemaining === null
                ? null
                : row.daysRemaining < 0
                  ? `${faCount(Math.abs(row.daysRemaining))} روز گذشته`
                  : row.daysRemaining === 0
                    ? "تمدید امروز"
                    : `${faCount(row.daysRemaining)} روز مانده`;

            return (
              <li key={row.id} className="list-row flex flex-wrap items-center gap-3 py-3 px-4">
                <SubscriptionServiceLogo
                  slug={row.serviceSlug}
                  name={row.serviceName}
                  logoUrl={row.logoUrl}
                  size={34}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-[length:var(--fs-sm)] font-semibold">
                      {row.serviceName}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        background: row.isActive ? "var(--positive-soft, #e8f7f1)" : "var(--surface-muted, #f1f5f9)",
                        color: row.isActive ? "var(--positive)" : "var(--text-3)",
                      }}
                    >
                      {row.isActive ? "فعال" : "غیرفعال"}
                    </span>
                    {row.renewalDueSoon && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{ background: "var(--warning-soft, #fef6e7)", color: "var(--warning)" }}
                      >
                        یادآوری تمدید
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[length:var(--fs-xs)] muted">
                    <span>{SUBSCRIPTION_CYCLE_LABELS[row.cycle]}</span>
                    {row.nextRenewalDate && (
                      <span className="num">تمدید: {formatJalaliIso(row.nextRenewalDate)}</span>
                    )}
                    {remainingLabel && <span className="num">{remainingLabel}</span>}
                    {row.intermediaryName && (
                      <span className="inline-flex items-center gap-1">
                        <IntermediaryLogo
                          slug={row.intermediarySlug}
                          name={row.intermediaryName}
                          logoUrl={row.intermediaryLogoUrl}
                          size={16}
                        />
                        <span>{row.intermediaryName}</span>
                      </span>
                    )}
                    {row.paymentAccountName && <span>{row.paymentAccountName}</span>}
                  </div>
                </div>

                <div className="shrink-0 text-left">
                  <p className="num money-nowrap text-[length:var(--fs-sm)] font-semibold" dir="rtl">
                    {amountLabel}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    className="icon-btn"
                    title="ویرایش"
                    aria-label={`ویرایش ${row.serviceName}`}
                    disabled={pending}
                    onClick={() => openEdit(row)}
                  >
                    <Icon name="note" size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={row.isActive ? "غیرفعال کردن" : "فعال کردن"}
                    aria-label={row.isActive ? `غیرفعال کردن ${row.serviceName}` : `فعال کردن ${row.serviceName}`}
                    disabled={pending}
                    onClick={() => handleToggle(row)}
                  >
                    <Icon name={row.isActive ? "check" : "refresh"} size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="حذف"
                    aria-label={`حذف ${row.serviceName}`}
                    disabled={pending}
                    onClick={() => handleDelete(row)}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
