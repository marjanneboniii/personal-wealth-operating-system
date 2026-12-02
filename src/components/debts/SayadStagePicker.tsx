"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Icon, { type IconName } from "@/components/ui/Icon";
import Sheet from "@/components/ui/Sheet";
import { BankLogo } from "@/components/ui/IranLogo";
import { updateChequeSayadStageAction } from "@/app/actions/purchaseCase";
import { SAYAD_STAGE_LABELS, type SayadChequeStage } from "@/features/budgets/purchaseCaseTypes";
import { formatJalaliIso, formatMoney } from "@/lib/format";

export type SayadStageMeta = {
  stage: SayadChequeStage;
  hint: string;
  icon: IconName;
  /** Light Kashi 2.0 pastel plate colors */
  bg: string;
  border: string;
  ink: string;
  soft: string;
};

export const SAYAD_STAGE_OPTIONS: SayadStageMeta[] = [
  {
    stage: "registered_local",
    hint: "فقط در توازن ثبت شد",
    icon: "note",
    bg: "#ecfeff",
    border: "#67e8f9",
    ink: "#0e7490",
    soft: "#cffafe",
  },
  {
    stage: "awaiting_sayad_registration",
    hint: "نیاز به ثبت در بانک",
    icon: "clock",
    bg: "#fffbeb",
    border: "#fcd34d",
    ink: "#b45309",
    soft: "#fef3c7",
  },
  {
    stage: "registered_in_sayad",
    hint: "ثبت سامانه انجام شد",
    icon: "shield",
    bg: "#eff6ff",
    border: "#93c5fd",
    ink: "#1d4ed8",
    soft: "#dbeafe",
  },
  {
    stage: "delivered_to_payee",
    hint: "برگه تحویل گیرنده شد",
    icon: "send",
    bg: "#fff7ed",
    border: "#fdba74",
    ink: "#c2410c",
    soft: "#ffedd5",
  },
  {
    stage: "awaiting_payee_confirmation",
    hint: "منتظر تأیید گیرنده",
    icon: "refresh",
    bg: "#fefce8",
    border: "#facc15",
    ink: "#a16207",
    soft: "#fef08a",
  },
  {
    stage: "confirmed_by_payee",
    hint: "گیرنده در صیاد تأیید کرد",
    icon: "check-circle",
    bg: "#f0fdfa",
    border: "#5eead4",
    ink: "#0f766e",
    soft: "#ccfbf1",
  },
  {
    stage: "awaiting_due_date",
    hint: "آماده پاس شدن در سررسید",
    icon: "calendar",
    bg: "#f0fdf4",
    border: "#86efac",
    ink: "#15803d",
    soft: "#dcfce7",
  },
];

export function getSayadStageMeta(stage?: string | null): SayadStageMeta {
  return (
    SAYAD_STAGE_OPTIONS.find((o) => o.stage === stage) ?? SAYAD_STAGE_OPTIONS[0]!
  );
}

/** Can the user still update Sayad registration stage in «دفتر چک‌ها»? */
export function canUpdateSayadStage(status: string, sayadStage?: string | null): boolean {
  if (status !== "pending") return false;
  return sayadStage !== "awaiting_due_date";
}

export default function SayadStagePicker({
  value,
  onChange,
  label = "وضعیت ثبت در سامانه صیاد",
}: {
  value: SayadChequeStage;
  onChange: (next: SayadChequeStage) => void;
  label?: string;
}) {
  const active = getSayadStageMeta(value);

  return (
    <div className="sayad-picker">
      <div className="sayad-picker-head">
        <span className="label m-0">{label}</span>
        <span
          className="sayad-active-pill"
          style={{
            ["--st-bg" as string]: active.soft,
            ["--st-border" as string]: active.border,
            ["--st-ink" as string]: active.ink,
          }}
        >
          <Icon name={active.icon} size={13} />
          <span>{SAYAD_STAGE_LABELS[active.stage]}</span>
        </span>
      </div>

      <div className="sayad-tile-grid" role="radiogroup" aria-label={label}>
        {SAYAD_STAGE_OPTIONS.map((opt) => {
          const on = opt.stage === value;
          return (
            <button
              key={opt.stage}
              type="button"
              role="radio"
              aria-checked={on}
              className="sayad-tile"
              data-on={on || undefined}
              style={{
                ["--st-bg" as string]: opt.bg,
                ["--st-soft" as string]: opt.soft,
                ["--st-border" as string]: opt.border,
                ["--st-ink" as string]: opt.ink,
              }}
              onClick={() => onChange(opt.stage)}
            >
              <span className="sayad-tile-icon" aria-hidden="true">
                <Icon name={opt.icon} size={15} />
              </span>
              <span className="sayad-tile-copy">
                <b>{SAYAD_STAGE_LABELS[opt.stage]}</b>
                <small>{opt.hint}</small>
              </span>
              <span className="sayad-tile-check" aria-hidden="true">
                {on && <Icon name="check" size={11} strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SayadStageUpdateSheet({
  open,
  onClose,
  cheque,
}: {
  open: boolean;
  onClose: () => void;
  cheque: {
    id: string;
    counterparty: string;
    direction: string;
    amountToman: string;
    dueDate: string;
    bankLabel: string;
    hasBankLogo: boolean;
    sayadStage?: string | null;
  } | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const initialStage = (cheque?.sayadStage && cheque.sayadStage in SAYAD_STAGE_LABELS
    ? cheque.sayadStage
    : "registered_local") as SayadChequeStage;
  const [stage, setStage] = useState<SayadChequeStage>(initialStage);
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open || !cheque) return null;

  const currentMeta = getSayadStageMeta(stage);

  const handleSave = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateChequeSayadStageAction(cheque.id, {
        sayadStage: stage,
        note: note.trim() || null,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        router.refresh();
        setTimeout(() => onClose(), 550);
      }
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title="به‌روزرسانی وضعیت ثبت در سامانه صیاد" wide>
      <div className="liq-sheet">
        {/* Bright Kashi 2.0 Cheque Context Summary */}
        <div
          className="sayad-sheet-summary"
          style={{
            ["--st-bg" as string]: currentMeta.bg,
            ["--st-soft" as string]: currentMeta.soft,
            ["--st-border" as string]: currentMeta.border,
            ["--st-ink" as string]: currentMeta.ink,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {cheque.hasBankLogo ? (
              <span className="chq-logo-plate">
                <BankLogo name={cheque.bankLabel} size={30} />
              </span>
            ) : (
              <span className="sayad-tile-icon">
                <Icon name={currentMeta.icon} size={18} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <b className="block text-[length:var(--fs-sm)] text-[var(--text)] truncate">
                {cheque.direction === "issued" ? "چک در وجه" : "چک از"} {cheque.counterparty}
              </b>
              <span className="block text-[length:var(--fs-xs)] text-[var(--text-3)] mt-0.5">
                {cheque.bankLabel || "چک صیادی"} · سررسید{" "}
                <span className="num">{formatJalaliIso(cheque.dueDate)}</span>
              </span>
            </div>
            <b className="num text-[length:var(--fs-sm)] font-extrabold shrink-0" dir="rtl">
              {formatMoney(String(Math.round(Number(cheque.amountToman) || 0)), "IRT")}
            </b>
          </div>
        </div>

        {feedback && (
          <div className="liq-banner" data-tone={feedback.ok ? "pos" : "neg"}>
            <Icon name={feedback.ok ? "check" : "info"} size={15} />
            <span>{feedback.text}</span>
          </div>
        )}

        <SayadStagePicker
          value={stage}
          onChange={setStage}
          label="مرحله جدید چک در سامانه صیاد را انتخاب کنید"
        />

        <label className="block">
          <span className="label">یادداشت پیگیری صیاد (اختیاری)</span>
          <input
            className="field"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثلاً در همراه بانک ثبت شد و گیرنده تأیید کرد…"
          />
        </label>

        {stage === "awaiting_due_date" && (
          <div className="sayad-final-hint">
            <Icon name="check-circle" size={15} />
            <span>
              با ثبت وضعیت «در انتظار سررسید»، چرخه ثبت صیاد این چک کامل می‌شود و آماده پاس شدن در تاریخ سررسید خواهد بود.
            </span>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-soft" onClick={onClose} disabled={pending}>
            انصراف
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
            disabled={pending}
          >
            {pending ? "در حال ذخیره…" : "ثبت وضعیت جدید صیاد"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
