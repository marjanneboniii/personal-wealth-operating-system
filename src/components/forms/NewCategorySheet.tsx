"use client";

/**
 * «دسته جدید» — the one place the transaction form asks for a name.
 *
 * A dashed «+ دسته جدید» tile at the end of a group's tiles opens this sheet:
 *
 *   • the group it goes into, with the group's own icon and colour;
 *   • a live preview of the tile exactly as it will appear in the grid;
 *   • ready-made names for that group (one tap fills the field), so most
 *     people never type — only names the group does not have yet are offered;
 *   • a duplicate check: a name the group already has is offered as
 *     «انتخاب همان» instead of being created twice;
 *   • save → the category is created, selected and the sheet closes.
 *
 * Writes through `createCategoryAction` (expense and income trees alike); the
 * caller adds the returned leaf to its list.
 */
import { useEffect, useState, useTransition } from "react";
import { createCategoryAction, createExpenseGroupAction, guessCategoryLookAction } from "@/app/actions";
import type { GuessedCategoryAppearance } from "@/features/categories/aiLogo";
import { solidFor } from "@/lib/toneColors";
import Icon, { type IconName } from "@/components/ui/Icon";
import Sheet from "@/components/ui/Sheet";
import { faCount } from "@/lib/format";
import { ExpenseLogo, resolveExpenseVisual } from "./ExpenseLogo";
import type { CategoryGroupOption } from "./TransactionForm";

const MAX = 40;

/** Common names per group code — offered only when the group lacks them. */
const SUGGESTIONS: Record<string, string[]> = {
  FOD: ["لبنیات", "شیرینی و دسر", "قهوه و چای", "غذای آماده"],
  HSG: ["ودیعه و کمیسیون", "اسباب‌کشی", "سمپاشی", "بیمه ساختمان"],
  BIL: ["بسته اینترنت ثابت", "قبض تلفن", "شارژ فاضلاب", "عوارض پسماند"],
  KTC: ["اسپرسوساز", "سرویس چاقو", "کتری و قوری", "تخته گوشت و نظم‌دهنده"],
  ELC: ["چراغ مطالعه", "ریسه و نور مخفی", "سه راهی برق", "کلید لمسی"],
  DIG: ["کابل شارژ تایپ‌سی", "هارد اکسترنال", "کیبورد و ماوس", "گلس و قاب گوشی"],
  TRN: ["کارت پارک حاشیه‌ای", "عوارض آزادراه", "قسط خودرو", "اسنپ‌باکس و پیک"],
  HYG: ["عطر و ادکلن", "کرم و ضدآفتاب", "دستمال و پوشک"],
  BTY: ["اکستنشن مژه", "ماساژ", "تاتو", "بوتاکس و فیلر"],
  CLT: ["لباس ورزشی", "لباس زیر", "کیف و کفش مدرسه"],
  HLT: ["سونوگرافی", "واکسن", "سمعک", "طب سنتی"],
  ENT: ["پارک و شهربازی", "موزه و نمایشگاه", "کمپ و طبیعت‌گردی"],
  COM: ["اشتراک VPN", "فضای ابری", "لوازم جانبی گوشی"],
  FAM: ["پرستار کودک", "اسباب‌بازی", "سالگرد ازدواج"],
  INS: ["بیمه مسافرتی", "بیمه مسئولیت", "بیمه تجهیزات الکترونیکی"],
  FIN: ["کارمزد کارت به کارت", "حق عضویت صندوق", "هزینه صدور کارت"],
  EDU: ["کلاس کنکور", "کلاس موسیقی", "کلاس ورزشی کودک"],
  WRK: ["اجاره دفتر", "لباس کار", "تبلیغات"],
  TAX: ["عوارض خروج از کشور", "هزینه گذرنامه", "کارشناسی رسمی"],
  SOC: ["هدیه عروسی", "کمک به همکار", "زکات"],
  MSC: ["گم‌شدن یا خسارت", "جریمه دیرکرد"],
  "INC-SAL": ["حق مأموریت", "حق شیفت"],
  "INC-BIZ": ["فروش آنلاین", "تبلیغات", "تعمیرات"],
  "INC-INV": ["سود طلا", "سود صندوق سهامی"],
  "INC-PEN": ["مستمری فرزند"],
  "INC-SUP": ["کمک‌هزینه ازدواج", "وام قرض‌الحسنه فامیلی"],
  "INC-OTH": ["عیدی فامیلی", "بازپرداخت هزینه"],
};

/** One spelling for Persian names typed on different keyboards. */
export const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, " ").trim().toLowerCase();

export function NewCategoryTile({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="txr-tile txr-tile-new" onClick={onClick}>
      <span className="txr-tile-icon" aria-hidden="true">
        <Icon name="plus" size={18} />
      </span>
      <span className="txr-tile-label">دسته جدید</span>
    </button>
  );
}

export default function NewCategorySheet({
  open,
  onClose,
  group,
  look,
  noun = "دسته",
  onCreated,
  onPickExisting,
}: {
  open: boolean;
  onClose: () => void;
  group: CategoryGroupOption;
  look: { icon: IconName; color: string };
  /** «دسته» for expenses, «منبع» for income. */
  noun?: string;
  onCreated: (leaf: CategoryGroupOption["children"][number]) => void;
  onPickExisting: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  const trimmed = name.trim();
  const existing = trimmed ? group.children.find((c) => norm(c.name) === norm(trimmed)) ?? null : null;
  const taken = new Set(group.children.map((c) => norm(c.name)));
  const ideas = (SUGGESTIONS[group.code] ?? []).filter((s) => !taken.has(norm(s)));
  const canSave = !!trimmed && !existing && !saving;

  const close = () => {
    setName("");
    setError("");
    onClose();
  };

  const save = () => {
    if (!canSave) return;
    startSaving(async () => {
      const res = await createCategoryAction({ name: trimmed, parentId: group.id });
      if (!res.ok || !res.id) {
        setError(res.message || `افزودن ${noun} انجام نشد`);
        return;
      }
      onCreated({ id: res.id, code: "", name: trimmed, nature: "cash", description: null });
      close();
    });
  };

  const isExpense = noun === "دسته";
  const autoVisual = isExpense ? resolveExpenseVisual("", trimmed, group.code, look.color) : null;
  const activeColor = autoVisual?.color ?? look.color;
  const { solid, on } = solidFor(activeColor);

  return (
    <Sheet open={open} onClose={close} title={`${noun} جدید`}>
      <div className="ncat" style={{ "--tile": activeColor, "--tx": activeColor, "--tx-solid": solid, "--tx-on": on } as React.CSSProperties}>
        <div className="ncat-group">
          {isExpense ? (
            <ExpenseLogo categoryCode={group.code} groupCode={group.code} categoryName={group.name} customColor={look.color} size={38} variant="tile" />
          ) : (
            <span className="txr-tile-icon" aria-hidden="true">
              <Icon name={look.icon} size={18} />
            </span>
          )}
          <span className="ncat-group-text">
            <span className="txr-sub">در گروه</span>
            <b>{group.name}</b>
          </span>
        </div>

        {/* How the new tile will look in the grid. */}
        <div className="ncat-preview" aria-hidden="true">
          <span className="txr-tile" data-on>
            <span className="txr-tick">
              <Icon name="check" size={10} strokeWidth={3} />
            </span>
            {isExpense ? (
              <ExpenseLogo categoryCode="" groupCode={group.code} categoryName={trimmed} customColor={look.color} size={42} variant="tile" />
            ) : (
              <span className="txr-tile-icon">
                <Icon name={look.icon} size={18} />
              </span>
            )}
            <span className="txr-tile-label">{trimmed || `نام ${noun}`}</span>
          </span>
        </div>
        {isExpense && trimmed && (
          <p className="txr-sub txr-center">لوگو و رنگ اختصاصی بر اساس عنوان شناسایی شد</p>
        )}

        <label className="ncat-field">
          <span className="ncat-label">
            نام {noun}
            <span className="num">
              {faCount(name.length)} از {faCount(MAX)}
            </span>
          </span>
          <input
            className="field"
            value={name}
            maxLength={MAX}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={ideas[0] ? `مثلاً ${ideas[0]}` : `نام ${noun}`}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
          />
        </label>

        {ideas.length > 0 && (
          <div className="ncat-ideas">
            <span className="txr-sub">پیشنهاد — با یک لمس</span>
            <div className="txr-tags" role="group" aria-label="نام‌های پیشنهادی">
              {ideas.map((s) => (
                <button key={s} type="button" className="txr-tag" data-on={norm(s) === norm(name) || undefined} onClick={() => setName(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {existing && (
          <div className="txr-note ncat-exists" role="status">
            <span>«{existing.name}» در این گروه هست.</span>
            <button
              type="button"
              className="txr-link"
              onClick={() => {
                onPickExisting(existing.id);
                close();
              }}
            >
              انتخاب همان
            </button>
          </div>
        )}
        {error && (
          <p className="txr-note txr-note-warn" role="alert">
            {error}
          </p>
        )}

        <div className="ncat-actions">
          <button type="button" className="btn btn-ghost" onClick={close}>
            انصراف
          </button>
          <button type="button" className="txr-cta ncat-save" disabled={!canSave} onClick={save}>
            {saving ? "در حال افزودن…" : `افزودن و انتخاب`}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

const DEFAULT_GROUP_ICON: IconName = "cat-misc";
const DEFAULT_GROUP_COLOR = "#0d9488";

export function NewExpenseGroupSheet({
  open,
  onClose,
  existingGroups,
  onCreated,
  onPickExistingGroup,
}: {
  open: boolean;
  onClose: () => void;
  existingGroups: CategoryGroupOption[];
  onCreated: (group: CategoryGroupOption) => void;
  onPickExistingGroup: (groupId: string) => void;
}) {
  const [name, setName] = useState("");
  const [look, setLook] = useState<GuessedCategoryAppearance | null>(null);
  const [guessing, setGuessing] = useState(false);
  const [selectedSubs, setSelectedSubs] = useState<string[]>([]);
  const [customSub, setCustomSub] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  const trimmed = name.trim();
  const existing = trimmed ? existingGroups.find((g) => norm(g.name) === norm(trimmed)) ?? null : null;
  const canSave = !!trimmed && !existing && !saving;

  useEffect(() => {
    if (!open || trimmed.length < 2 || existing) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setGuessing(true);
      void guessCategoryLookAction(trimmed)
        .then((res) => {
          if (cancelled || !res.ok || !res.look) return;
          setLook(res.look);
          setSelectedSubs(res.look.suggestions);
        })
        .catch(() => {
          /* fallback preview remains active */
        })
        .finally(() => {
          if (!cancelled) setGuessing(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, trimmed, existing]);

  const close = () => {
    setName("");
    setLook(null);
    setGuessing(false);
    setSelectedSubs([]);
    setCustomSub("");
    setError("");
    onClose();
  };

  const toggleSub = (sub: string) => {
    setSelectedSubs((prev) =>
      prev.some((x) => norm(x) === norm(sub))
        ? prev.filter((x) => norm(x) !== norm(sub))
        : [...prev, sub],
    );
  };

  const addCustomSub = () => {
    const clean = customSub.trim();
    if (!clean) return;
    if (!selectedSubs.some((x) => norm(x) === norm(clean))) {
      setSelectedSubs((prev) => [...prev, clean]);
    }
    setCustomSub("");
  };

  const previewIcon = look?.icon ?? DEFAULT_GROUP_ICON;
  const previewColor = look?.color ?? DEFAULT_GROUP_COLOR;
  const { solid, on } = solidFor(previewColor);

  const save = () => {
    if (!canSave) return;
    const pendingCustom = customSub.trim();
    const initialSubs =
      pendingCustom && !selectedSubs.some((x) => norm(x) === norm(pendingCustom))
        ? [...selectedSubs, pendingCustom]
        : selectedSubs;

    startSaving(async () => {
      const res = await createExpenseGroupAction({
        name: trimmed,
        initialSubcategories: initialSubs,
        icon: previewIcon,
        color: previewColor,
      });
      if (!res.ok || !res.group) {
        setError(res.message || "افزودن گروه هزینه انجام نشد");
        return;
      }
      onCreated(res.group);
      close();
    });
  };

  const allIdeaChips = Array.from(
    new Set([...(look?.suggestions ?? []), ...selectedSubs]),
  );

  return (
    <Sheet open={open} onClose={close} title="گروه هزینه جدید">
      <div
        className="ncat"
        style={
          {
            "--tile": previewColor,
            "--tx": previewColor,
            "--tx-solid": solid,
            "--tx-on": on,
            "--ai-color": previewColor,
          } as React.CSSProperties
        }
      >
        <div className="exp-cat-ai-preview">
          <span className="exp-cat-ai-badge" aria-hidden="true">
            <Icon name={previewIcon} size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <b className="block truncate text-[length:var(--fs-sm)] text-[color:var(--text)]">
              {trimmed || "نام گروه هزینه جدید"}
            </b>
            <span className="txr-sub block">
              {guessing
                ? "هوش مصنوعی در حال انتخاب لوگو و رنگ اختصاصی…"
                : look?.byAi
                  ? "لوگو و رنگ اختصاصی با هوش مصنوعی انتخاب شد"
                  : "لوگو و رنگ اختصاصی بر اساس نام گروه"}
            </span>
          </div>
        </div>

        <label className="ncat-field">
          <span className="ncat-label">
            نام گروه هزینه
            <span className="num">
              {faCount(name.length)} از {faCount(MAX)}
            </span>
          </span>
          <input
            className="field"
            value={name}
            maxLength={MAX}
            autoComplete="off"
            enterKeyHint="done"
            placeholder="مثلاً: حیوانات خانگی، باشگاه و ورزش، کافه…"
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
          />
        </label>

        {allIdeaChips.length > 0 && (
          <div className="ncat-ideas">
            <span className="txr-sub">زیرمجموعه‌های پیشنهادی (با لمس انتخاب یا حذف کنید)</span>
            <div className="txr-tags" role="group" aria-label="زیرمجموعه‌های پیشنهادی">
              {allIdeaChips.map((s) => {
                const isOn = selectedSubs.some((x) => norm(x) === norm(s));
                return (
                  <button
                    key={s}
                    type="button"
                    className="txr-tag"
                    data-on={isOn || undefined}
                    onClick={() => toggleSub(s)}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="ncat-field">
          <span className="ncat-label">افزودن زیرمجموعه دلخواه (اختیاری)</span>
          <div className="flex gap-2">
            <input
              className="field min-w-0 flex-1"
              value={customSub}
              maxLength={MAX}
              autoComplete="off"
              placeholder="مثلاً: شهریه ماهانه"
              onChange={(e) => setCustomSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomSub();
                }
              }}
            />
            <button
              type="button"
              className="btn btn-soft shrink-0"
              disabled={!customSub.trim()}
              onClick={addCustomSub}
            >
              افزودن
            </button>
          </div>
        </div>

        {existing && (
          <div className="txr-note ncat-exists" role="status">
            <span>گروه «{existing.name}» از قبل وجود دارد.</span>
            <button
              type="button"
              className="txr-link"
              onClick={() => {
                onPickExistingGroup(existing.id);
                close();
              }}
            >
              انتخاب همان
            </button>
          </div>
        )}

        {error && (
          <p className="txr-note txr-note-warn" role="alert">
            {error}
          </p>
        )}

        <div className="ncat-actions">
          <button type="button" className="btn btn-ghost" onClick={close}>
            انصراف
          </button>
          <button type="button" className="txr-cta ncat-save" disabled={!canSave} onClick={save}>
            {saving ? "در حال ساخت گروه…" : "ساخت گروه و باز کردن"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
