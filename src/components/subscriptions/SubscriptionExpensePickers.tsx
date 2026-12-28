"use client";

/**
 * بازطراحی رنگی و حرفه‌ای انتخاب «سرویس اشتراکی» و «واسطه پرداخت» در فرم ثبت هزینه.
 *
 * - باز کردن Sheet جستجوپذیر با لوگوهای کوچک‌تر و تمیز در پس‌زمینهٔ رنگی هماهنگ با برند هر پلتفرم
 * - فقط در فرم ثبت هزینه استفاده می‌شود؛ لیست تراکنش‌ها (`/transactions`) تغییری نمی‌کند.
 */
import { useMemo, useState } from "react";
import Icon from "@/components/ui/Icon";
import Sheet from "@/components/ui/Sheet";
import {
  PRESET_SUBSCRIPTION_SERVICES,
  SUBSCRIPTION_CYCLE_LABELS,
  findPresetIntermediaryBySlug,
  findPresetServiceBySlug,
  type SubscriptionCycle,
  type SubscriptionPaymentKind,
} from "@/features/subscriptions/catalog";
import type { IntermediaryRow } from "@/features/subscriptions/service";
import { IntermediaryLogo, SubscriptionServiceLogo } from "./SubscriptionLogos";

const CYCLE_OPTIONS: Array<{ key: SubscriptionCycle; tone: string }> = [
  { key: "monthly", tone: "#0f8a7c" },
  { key: "quarterly", tone: "#2563eb" },
  { key: "annual", tone: "#7c3aed" },
];

function normSearch(s: string): string {
  return s
    .replace(/[\u200c\s]+/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .toLowerCase();
}

export function SubscriptionExpenseSection({
  isUsdInput,
  intermediaries,
  subServiceSlug,
  setSubServiceSlug,
  subCustomServiceName,
  setSubCustomServiceName,
  subPaymentKind,
  setSubPaymentKind,
  subIntermediaryId,
  setSubIntermediaryId,
  subCustomIntermediaryName,
  setSubCustomIntermediaryName,
  subSync,
  setSubSync,
  subCycle,
  setSubCycle,
}: {
  isUsdInput: boolean;
  intermediaries: IntermediaryRow[];
  subServiceSlug: string;
  setSubServiceSlug: (v: string) => void;
  subCustomServiceName: string;
  setSubCustomServiceName: (v: string) => void;
  subPaymentKind: SubscriptionPaymentKind;
  setSubPaymentKind: (v: SubscriptionPaymentKind) => void;
  subIntermediaryId: string;
  setSubIntermediaryId: (v: string) => void;
  subCustomIntermediaryName: string;
  setSubCustomIntermediaryName: (v: string) => void;
  subSync: boolean;
  setSubSync: (v: boolean) => void;
  subCycle: SubscriptionCycle;
  setSubCycle: (v: SubscriptionCycle) => void;
}) {
  const [serviceSheetOpen, setServiceSheetOpen] = useState(false);
  const [serviceQuery, setServiceQuery] = useState("");
  const [interSheetOpen, setInterSheetOpen] = useState(false);
  const [interQuery, setInterQuery] = useState("");

  const selectedPreset = useMemo(() => findPresetServiceBySlug(subServiceSlug), [subServiceSlug]);
  const selectedIntermediary = useMemo(
    () => intermediaries.find((i) => i.id === subIntermediaryId) ?? null,
    [intermediaries, subIntermediaryId],
  );
  const selectedInterPreset = useMemo(
    () => findPresetIntermediaryBySlug(selectedIntermediary?.slug),
    [selectedIntermediary],
  );

  const filteredServices = useMemo(() => {
    const q = normSearch(serviceQuery);
    if (!q) return [...PRESET_SUBSCRIPTION_SERVICES];
    return PRESET_SUBSCRIPTION_SERVICES.filter(
      (s) => normSearch(s.nameFa).includes(q) || normSearch(s.slug).includes(q),
    );
  }, [serviceQuery]);

  const filteredIntermediaries = useMemo(() => {
    const q = normSearch(interQuery);
    if (!q) return intermediaries;
    return intermediaries.filter(
      (i) => normSearch(i.nameFa).includes(q) || normSearch(i.slug ?? "").includes(q),
    );
  }, [intermediaries, interQuery]);

  const serviceAccent = selectedPreset?.accentColor ?? (subServiceSlug === "custom" ? "#7c3aed" : "#64748b");
  const serviceBg = selectedPreset?.bgColor ?? (subServiceSlug === "custom" ? "#f5f3ff" : "var(--surface-sunken, #f8fafc)");
  const interAccent = selectedInterPreset?.accentColor ?? (subIntermediaryId === "custom" ? "#0284c7" : "#0f8a7c");
  const interBg = selectedInterPreset?.bgColor ?? (subIntermediaryId === "custom" ? "#f0f9ff" : "var(--surface-sunken, #f8fafc)");

  return (
    <div className="space-y-3.5">
      {/* ── Colorful segmented toggle: New vs Renewal ── */}
      <div
        className="grid grid-cols-2 gap-1.5 rounded-[14px] p-1"
        style={{ background: "var(--surface-sunken, #f1f5f9)", border: "1px solid var(--border)" }}
        role="radiogroup"
        aria-label="نوع پرداخت اشتراک"
      >
        {(
          [
            { key: "new", label: "خرید اشتراک جدید", icon: "plus" as const, accent: "#7c3aed", bg: "#f5f3ff" },
            { key: "renewal", label: "تمدید اشتراک موجود", icon: "refresh" as const, accent: "#0f8a7c", bg: "#ecfdf5" },
          ] as const
        ).map((item) => {
          const active = subPaymentKind === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSubPaymentKind(item.key)}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-xs font-semibold transition-all"
              style={
                active
                  ? {
                      background: "#ffffff",
                      color: item.accent,
                      border: `1.5px solid ${item.accent}45`,
                      boxShadow: `0 2px 8px ${item.accent}1a`,
                    }
                  : {
                      background: "transparent",
                      color: "var(--muted)",
                      border: "1.5px solid transparent",
                    }
              }
            >
              <span
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                style={{ background: active ? item.bg : "transparent", color: active ? item.accent : "var(--muted)" }}
                aria-hidden="true"
              >
                <Icon name={item.icon} size={12} strokeWidth={2.5} />
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── Service picker trigger ── */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium muted">سرویس اشتراکی</span>
        <button
          type="button"
          onClick={() => {
            setServiceQuery("");
            setServiceSheetOpen(true);
          }}
          className="flex min-h-[52px] w-full items-center gap-2.5 rounded-[14px] px-3 py-2 text-right transition-all hover:opacity-95"
          style={{
            background: subServiceSlug ? serviceBg : "var(--surface)",
            border: `1.5px solid ${subServiceSlug ? `${serviceAccent}45` : "var(--border)"}`,
            boxShadow: subServiceSlug ? `0 2px 10px ${serviceAccent}12` : "none",
          }}
        >
          {subServiceSlug ? (
            <SubscriptionServiceLogo
              slug={subServiceSlug === "custom" ? null : subServiceSlug}
              name={subServiceSlug === "custom" ? subCustomServiceName || "سرویس دلخواه" : selectedPreset?.nameFa}
              size={26}
            />
          ) : (
            <span
              className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg"
              style={{ background: "#f5f3ff", color: "#7c3aed", border: "1px solid #7c3aed22" }}
              aria-hidden="true"
            >
              <Icon name="layers" size={14} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span
              className="block truncate text-sm font-semibold"
              style={{ color: subServiceSlug ? serviceAccent : "var(--ink)" }}
            >
              {selectedPreset?.nameFa ??
                (subServiceSlug === "custom"
                  ? subCustomServiceName.trim() || "سرویس دلخواه"
                  : "انتخاب سرویس اشتراکی…")}
            </span>
            <span className="block truncate text-[11px]" style={{ color: "var(--muted)" }}>
              {selectedPreset
                ? "برای تغییر پلتفرم لمس کنید"
                : subServiceSlug === "custom"
                  ? "نام سرویس را در کادر پایین وارد کنید"
                  : "چت‌جی‌پی‌تی، کلاد، گوگل ای‌آی، نتفلیکس و…"}
            </span>
          </span>
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{ background: subServiceSlug ? `${serviceAccent}14` : "var(--surface-sunken, #f1f5f9)", color: subServiceSlug ? serviceAccent : "var(--muted)" }}
            aria-hidden="true"
          >
            <Icon name="chevronLeft" size={14} />
          </span>
        </button>

        {subServiceSlug === "custom" && (
          <input
            className="field text-xs"
            value={subCustomServiceName}
            onChange={(e) => setSubCustomServiceName(e.target.value)}
            placeholder="نام سرویس دلخواه (مثلاً اسپاتیفای)"
            maxLength={100}
            autoFocus
          />
        )}
      </div>

      {/* ── Payment Intermediary picker trigger (for bank/Toman payments only) ── */}
      {!isUsdInput && (
        <div className="space-y-1.5">
          <span className="block text-xs font-medium muted">واسطه پرداخت</span>
          <button
            type="button"
            onClick={() => {
              setInterQuery("");
              setInterSheetOpen(true);
            }}
            className="flex min-h-[52px] w-full items-center gap-2.5 rounded-[14px] px-3 py-2 text-right transition-all hover:opacity-95"
            style={{
              background: subIntermediaryId ? interBg : "var(--surface)",
              border: `1.5px solid ${subIntermediaryId ? `${interAccent}45` : "var(--border)"}`,
              boxShadow: subIntermediaryId ? `0 2px 10px ${interAccent}12` : "none",
            }}
          >
            {selectedIntermediary ? (
              <IntermediaryLogo
                slug={selectedIntermediary.slug}
                name={selectedIntermediary.nameFa}
                logoUrl={selectedIntermediary.logoUrl}
                size={24}
              />
            ) : subIntermediaryId === "custom" ? (
              <span
                className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-md"
                style={{ background: "#e0f2fe", color: "#0284c7", border: "1px solid #0284c726" }}
                aria-hidden="true"
              >
                <Icon name="plus" size={13} strokeWidth={2.5} />
              </span>
            ) : (
              <span
                className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-md"
                style={{ background: "#ecfdf5", color: "#0f8a7c", border: "1px solid #0f8a7c24" }}
                aria-hidden="true"
              >
                <Icon name="wallet" size={13} />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span
                className="block truncate text-sm font-semibold"
                style={{ color: subIntermediaryId ? interAccent : "var(--ink)" }}
              >
                {selectedIntermediary?.nameFa ??
                  (subIntermediaryId === "custom"
                    ? subCustomIntermediaryName.trim() || "واسطه جدید"
                    : "پرداخت مستقیم (بدون واسطه)")}
              </span>
              <span className="block truncate text-[11px]" style={{ color: "var(--muted)" }}>
                {selectedIntermediary
                  ? "برای تغییر یا حذف واسطه لمس کنید"
                  : subIntermediaryId === "custom"
                    ? "نام فروشگاه واسطه را پایین وارد کنید"
                    : "انتخاب جمینو شاپ، ایرانیکارت یا واسطه جدید"}
              </span>
            </span>
            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ background: subIntermediaryId ? `${interAccent}14` : "var(--surface-sunken, #f1f5f9)", color: subIntermediaryId ? interAccent : "var(--muted)" }}
              aria-hidden="true"
            >
              <Icon name="chevronLeft" size={14} />
            </span>
          </button>

          {subIntermediaryId === "custom" && (
            <input
              className="field text-xs"
              value={subCustomIntermediaryName}
              onChange={(e) => setSubCustomIntermediaryName(e.target.value)}
              placeholder="نام فروشگاه واسطه (فارسی)"
              maxLength={80}
              autoFocus
            />
          )}
        </div>
      )}

      {/* ── Sync to subscriptions manager & cycle pills ── */}
      {subServiceSlug && (
        <div
          className="space-y-2.5 rounded-[14px] p-3"
          style={{
            background: subSync ? "#f0fdfa" : "var(--surface-sunken, #f8fafc)",
            border: `1px solid ${subSync ? "#0f8a7c40" : "var(--border)"}`,
          }}
        >
          <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium">
            <span className="flex items-center gap-2">
              <span
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                style={{ background: subSync ? "#0f8a7c" : "#e2e8f0", color: subSync ? "#fff" : "#64748b" }}
                aria-hidden="true"
              >
                <Icon name="calendar" size={13} />
              </span>
              <span>افزودن / به‌روزرسانی در مدیریت اشتراک‌ها</span>
            </span>
            <input
              type="checkbox"
              checked={subSync}
              onChange={(e) => setSubSync(e.target.checked)}
              className="h-4 w-4 accent-[#0f8a7c]"
            />
          </label>
          {subSync && (
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="دوره تمدید">
              {CYCLE_OPTIONS.map((c) => {
                const active = subCycle === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSubCycle(c.key)}
                    className="min-h-8 rounded-lg px-2 text-xs font-semibold transition-all"
                    style={
                      active
                        ? {
                            background: c.tone,
                            color: "#fff",
                            border: `1px solid ${c.tone}`,
                            boxShadow: `0 2px 6px ${c.tone}33`,
                          }
                        : {
                            background: "#fff",
                            color: "var(--muted)",
                            border: "1px solid var(--border)",
                          }
                    }
                  >
                    {SUBSCRIPTION_CYCLE_LABELS[c.key]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Service Selection Sheet ── */}
      <Sheet open={serviceSheetOpen} onClose={() => setServiceSheetOpen(false)} title="انتخاب سرویس اشتراکی" wide>
        <div className="space-y-3 p-4">
          <label className="catalog-search w-full">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={serviceQuery}
              onChange={(e) => setServiceQuery(e.target.value)}
              placeholder="جست‌وجوی سرویس: چت‌جی‌پی‌تی، کلاد، گوگل، نتفلیکس…"
              aria-label="جست‌وجوی سرویس اشتراکی"
              autoFocus
            />
            {serviceQuery && (
              <button
                type="button"
                className="catalog-search-clear"
                aria-label="پاک کردن جست‌وجو"
                onClick={() => setServiceQuery("")}
              >
                <Icon name="x" size={13} />
              </button>
            )}
          </label>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="فهرست سرویس‌های اشتراکی">
            {filteredServices.map((s) => {
              const active = subServiceSlug === s.slug;
              return (
                <button
                  key={s.slug}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setSubServiceSlug(s.slug);
                    setServiceSheetOpen(false);
                  }}
                  className="group relative flex items-center gap-2 rounded-[14px] px-2.5 py-2.5 text-right transition-all"
                  style={{
                    background: active ? s.bgColor : "#ffffff",
                    border: `1.5px solid ${active ? s.accentColor : `${s.accentColor}28`}`,
                    boxShadow: active ? `0 3px 12px ${s.accentColor}22` : "0 1px 2px rgba(15,23,42,0.03)",
                  }}
                >
                  <SubscriptionServiceLogo slug={s.slug} name={s.nameFa} size={24} />
                  <span
                    className="min-w-0 flex-1 truncate text-xs font-semibold"
                    style={{ color: active ? s.accentColor : "var(--ink)" }}
                  >
                    {s.nameFa}
                  </span>
                  {active && (
                    <span
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                      style={{ background: s.accentColor, color: "#fff" }}
                      aria-hidden="true"
                    >
                      <Icon name="check" size={10} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              role="radio"
              aria-checked={subServiceSlug === "custom"}
              onClick={() => {
                setSubServiceSlug("custom");
                setServiceSheetOpen(false);
              }}
              className="flex items-center gap-2 rounded-[14px] px-2.5 py-2.5 text-right transition-all"
              style={{
                background: subServiceSlug === "custom" ? "#f5f3ff" : "#faf5ff",
                border: `1.5px dashed ${subServiceSlug === "custom" ? "#7c3aed" : "#7c3aed55"}`,
              }}
            >
              <span
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                style={{ background: "#ede9fe", color: "#7c3aed" }}
                aria-hidden="true"
              >
                <Icon name="plus" size={13} strokeWidth={2.5} />
              </span>
              <span className="min-w-0 flex-1 truncate text-xs font-semibold" style={{ color: "#6d28d9" }}>
                سرویس دلخواه…
              </span>
            </button>
          </div>

          {filteredServices.length === 0 && (
            <p className="muted py-3 text-center text-xs">
              سرویسی با این نام پیدا نشد؛ می‌توانید گزینهٔ «سرویس دلخواه…» را انتخاب کنید.
            </p>
          )}

          {subServiceSlug && (
            <button
              type="button"
              className="btn btn-ghost w-full !min-h-9 text-xs"
              onClick={() => {
                setSubServiceSlug("");
                setServiceSheetOpen(false);
              }}
            >
              حذف انتخاب سرویس
            </button>
          )}
        </div>
      </Sheet>

      {/* ── Intermediary Selection Sheet ── */}
      {!isUsdInput && (
        <Sheet open={interSheetOpen} onClose={() => setInterSheetOpen(false)} title="انتخاب واسطه پرداخت">
          <div className="space-y-3 p-4">
            <label className="catalog-search w-full">
              <Icon name="search" size={16} />
              <input
                type="search"
                value={interQuery}
                onChange={(e) => setInterQuery(e.target.value)}
                placeholder="جست‌وجوی واسطه: جمینو شاپ، ایرانیکارت…"
                aria-label="جست‌وجوی واسطه پرداخت"
                autoFocus
              />
              {interQuery && (
                <button
                  type="button"
                  className="catalog-search-clear"
                  aria-label="پاک کردن جست‌وجو"
                  onClick={() => setInterQuery("")}
                >
                  <Icon name="x" size={13} />
                </button>
              )}
            </label>

            <div className="space-y-2" role="radiogroup" aria-label="فهرست واسطه‌های پرداخت">
              <button
                type="button"
                role="radio"
                aria-checked={!subIntermediaryId}
                onClick={() => {
                  setSubIntermediaryId("");
                  setInterSheetOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-right transition-all"
                style={{
                  background: !subIntermediaryId ? "#ecfdf5" : "#fff",
                  border: `1.5px solid ${!subIntermediaryId ? "#0f8a7c" : "var(--border)"}`,
                }}
              >
                <span
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                  style={{ background: "#d1fae5", color: "#0f8a7c" }}
                  aria-hidden="true"
                >
                  <Icon name="wallet" size={13} />
                </span>
                <span className="min-w-0 flex-1 text-xs font-semibold" style={{ color: !subIntermediaryId ? "#0f8a7c" : "var(--ink)" }}>
                  پرداخت مستقیم (بدون واسطه)
                </span>
                {!subIntermediaryId && (
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#0f8a7c] text-white" aria-hidden="true">
                    <Icon name="check" size={10} strokeWidth={3} />
                  </span>
                )}
              </button>

              {filteredIntermediaries.map((i) => {
                const preset = findPresetIntermediaryBySlug(i.slug);
                const accent = preset?.accentColor ?? "#0284c7";
                const bg = preset?.bgColor ?? "#f0f9ff";
                const active = subIntermediaryId === i.id;
                return (
                  <button
                    key={i.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setSubIntermediaryId(i.id);
                      setInterSheetOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-right transition-all"
                    style={{
                      background: active ? bg : "#fff",
                      border: `1.5px solid ${active ? accent : `${accent}2c`}`,
                      boxShadow: active ? `0 3px 10px ${accent}1e` : "none",
                    }}
                  >
                    <IntermediaryLogo slug={i.slug} name={i.nameFa} logoUrl={i.logoUrl} size={24} />
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold" style={{ color: active ? accent : "var(--ink)" }}>
                      {i.nameFa}
                    </span>
                    {active && (
                      <span
                        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white"
                        style={{ background: accent }}
                        aria-hidden="true"
                      >
                        <Icon name="check" size={10} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                role="radio"
                aria-checked={subIntermediaryId === "custom"}
                onClick={() => {
                  setSubIntermediaryId("custom");
                  setInterSheetOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-right transition-all"
                style={{
                  background: subIntermediaryId === "custom" ? "#f0f9ff" : "#f8fafc",
                  border: `1.5px dashed ${subIntermediaryId === "custom" ? "#0284c7" : "#0284c755"}`,
                }}
              >
                <span
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                  style={{ background: "#e0f2fe", color: "#0284c7" }}
                  aria-hidden="true"
                >
                  <Icon name="plus" size={13} strokeWidth={2.5} />
                </span>
                <span className="min-w-0 flex-1 text-xs font-semibold" style={{ color: "#0369a1" }}>
                  افزودن واسطه جدید…
                </span>
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
