"use client";

/**
 * ثبت هزینه — tap, tap, type the amount:
 *
 *   مبلغ        the one typed field, large and centred, with preset amounts
 *   برای چه؟    a search over every subcategory, then coloured group tiles
 *               (خوراک، مسکن، خودرو…); a group opens its subcategories as
 *               tiles in the same colour. Recent picks first. The last tile,
 *               «+ دسته جدید», opens NewCategorySheet. No tile shows an
 *               amount — a category says what, never how much.
 *   پرداخت از   the Toman bank/cash accounts — plus Sunrate virtual card ONLY
 *               when a subscription/digital-service category is selected.
 *   کی؟         امروز · دیروز · پریروز · تقویم
 *   شرح هزینه   optional; left empty, the description is filled in from the
 *               chosen category
 */
import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { D } from "@/domain/decimal";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import NewCategorySheet, { NewExpenseGroupSheet, norm } from "./NewCategorySheet";
import { ExpenseLogo, resolveExpenseVisual } from "./ExpenseLogo";
import { AccountTiles, AmountHero, DateChips, Presets, resolveExpenseGroupLook, TxCard } from "./txKit";
import type { AccountOption, CategoryGroupOption } from "./TransactionForm";
import {
  isSubscriptionCategoryCode,
  PRESET_SUBSCRIPTION_SERVICES,
  type SubscriptionCycle,
  type SubscriptionPaymentKind,
} from "@/features/subscriptions/catalog";
import type { IntermediaryRow } from "@/features/subscriptions/service";
import { IntermediaryLogo, SubscriptionServiceLogo } from "@/components/subscriptions/SubscriptionLogos";

const PRESET_AMOUNTS = [
  { label: "۱۰۰ هزار", value: "100000" },
  { label: "۵۰۰ هزار", value: "500000" },
  { label: "۱ میلیون", value: "1000000" },
  { label: "۲ میلیون", value: "2000000" },
  { label: "۵ میلیون", value: "5000000" },
  { label: "۱۰ میلیون", value: "10000000" },
];

const USD_PRESET_AMOUNTS = [
  { label: "۱۰ دلار", value: "10" },
  { label: "۲۰ دلار", value: "20" },
  { label: "۵۰ دلار", value: "50" },
  { label: "۱۰۰ دلار", value: "100" },
];

/** Recent picks fill at most one row of tiles on a phone. */
const RECENT_LIMIT = 6;
/** Search results: enough to scan, few enough to stay on one screen. */
const SEARCH_LIMIT = 12;

type Leaf = CategoryGroupOption["children"][number] & { group: CategoryGroupOption };

const lookOf = (g: CategoryGroupOption) => resolveExpenseGroupLook(g.code);

type Props = {
  groups: CategoryGroupOption[];
  parentId: string;
  categoryId: string;
  onPick: (parentId: string, categoryId: string) => void;
  /** A category made in «دسته جدید» — added to the group and selected. */
  onCreate: (parentId: string, leaf: CategoryGroupOption["children"][number]) => void;
  onDeleteCategory: (parentId: string, categoryId: string) => Promise<string | null>;
  onCreateGroup: (group: CategoryGroupOption) => void;
  recentCategoryIds: string[];
  amount: string;
  setAmount: (value: string) => void;
  previewUsd: string;
  amountUnit?: "IRT" | "USD";
  previewToman?: string;
  accounts: AccountOption[];
  balances: Record<string, string>;
  accountId: string;
  setAccountId: (id: string) => void;
  entryDate: string;
  setEntryDate: (iso: string) => void;
  today: string;
  description: string;
  setDescription: (value: string) => void;
  autoDescription: string;
  intermediaries?: IntermediaryRow[];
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
};

export default function ExpenseFields({
  groups,
  parentId,
  categoryId,
  onPick,
  onCreate,
  onDeleteCategory,
  onCreateGroup,
  recentCategoryIds,
  amount,
  setAmount,
  previewUsd,
  amountUnit = "IRT",
  previewToman = "",
  accounts,
  balances,
  accountId,
  setAccountId,
  entryDate,
  setEntryDate,
  today,
  description,
  setDescription,
  autoDescription,
  intermediaries = [],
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
}: Props) {
  const [browsing, setBrowsing] = useState(!categoryId);
  const [openGroupId, setOpenGroupId] = useState(parentId);
  const [adding, setAdding] = useState(false);
  const [addingGroup, setAddingGroup] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [query, setQuery] = useState("");

  const leaves = useMemo<Leaf[]>(() => groups.flatMap((g) => g.children.map((c) => ({ ...c, group: g }))), [groups]);
  const leafById = useMemo(() => new Map(leaves.map((l) => [l.id, l])), [leaves]);
  const selected = leafById.get(categoryId) ?? null;
  const recent = recentCategoryIds
    .map((id) => leafById.get(id))
    .filter((l): l is Leaf => !!l)
    .slice(0, RECENT_LIMIT);
  const openGroup = groups.find((g) => g.id === openGroupId) ?? null;
  const q = norm(query);
  const matches = q
    ? leaves
        .map((l) => ({ l, rank: norm(l.name).includes(q) ? 0 : norm(`${l.group.name} ${l.description ?? ""}`).includes(q) ? 1 : 2 }))
        .filter((m) => m.rank < 2)
        .sort((a, b) => a.rank - b.rank)
        .slice(0, SEARCH_LIMIT)
        .map((m) => m.l)
    : [];

  const pick = (leaf: Leaf) => {
    onPick(leaf.group.id, leaf.id);
    setOpenGroupId(leaf.group.id);
    setBrowsing(false);
    setQuery("");
  };

  const amountValue = amount ? D(amount) : null;
  const balanceRaw = accountId ? balances[accountId] : undefined;
  const overBalance = !!amountValue && !!balanceRaw && amountValue.gt(0) && amountValue.gt(D(balanceRaw));
  const isNonCash = selected?.nature === "non_cash";
  const isSubscriptionCat = !!selected && isSubscriptionCategoryCode(selected.code, selected.group.code);
  const isUsdInput = amountUnit === "USD";
  const selectedIntermediary = intermediaries.find((i) => i.id === subIntermediaryId) ?? null;

  return (
    <div className="txr-stack">
      {/* ── Amount ── */}
      <section className="txr-card">
        <AmountHero
          label="مبلغ هزینه"
          unit={isUsdInput ? "دلار" : "تومان"}
          foot={
            isUsdInput ? (
              previewToman ? <p className="txr-sub">≈ <span className="num">{formatMoney(previewToman, "IRT")}</span></p> : null
            ) : (
              previewUsd ? <p className="txr-sub">≈ <span className="num">{formatMoney(previewUsd, "USD")}</span></p> : null
            )
          }
        >
          <AmountInput
            id="expense-amount"
            value={amount}
            onValueChange={setAmount}
            placeholder="۰"
            className="txr-amount num"
            unit={isUsdInput ? "USD" : "toman"}
            inputMode={isUsdInput ? "decimal" : "numeric"}
            maxDecimals={isUsdInput ? 2 : 0}
            aria-label="مبلغ هزینه"
          />
        </AmountHero>
        <Presets items={isUsdInput ? USD_PRESET_AMOUNTS : PRESET_AMOUNTS} current={amount} onPick={setAmount} label="مبلغ‌های آماده" />
      </section>

      {/* ── Category ── */}
      <TxCard
        icon="layers"
        title="برای چه خرج کردید؟"
        aside={
          selected && (
            <button type="button" className="txr-link" onClick={() => setBrowsing((v) => !v)}>
              {browsing ? "بستن فهرست" : "تغییر دسته"}
            </button>
          )
        }
      >
        {selected && !browsing ? (
          <div className="exp-cat-picked-wrap">
            <button
              type="button"
              onClick={() => setBrowsing(true)}
              className="exp-cat-picked"
              style={{ "--tile": resolveExpenseVisual(selected.code, selected.name, selected.group.code, lookOf(selected.group).color).color } as React.CSSProperties}
            >
              <ExpenseLogo
                categoryCode={selected.code}
                categoryName={selected.name}
                groupCode={selected.group.code}
                customColor={lookOf(selected.group).color}
                size={36}
              />
              <span className="exp-cat-picked-copy">
                <b>{selected.name}</b>
                <span className="exp-cat-picked-group">{selected.group.name}</span>
              </span>
              <span className="exp-cat-picked-action">
                <Icon name="check" size={13} strokeWidth={2.5} />
                <span>تغییر</span>
              </span>
            </button>

            {recent.length > 1 && (
              <div className="exp-cat-quick-strip" role="group" aria-label="انتخاب سریع از پرکاربردها">
                {recent
                  .filter((l) => l.id !== selected.id)
                  .slice(0, 5)
                  .map((l) => {
                    const vis = resolveExpenseVisual(l.code, l.name, l.group.code, lookOf(l.group).color);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => pick(l)}
                        className="exp-cat-chip"
                        style={{ "--tile": vis.color } as React.CSSProperties}
                      >
                        <ExpenseLogo
                          categoryCode={l.code}
                          categoryName={l.name}
                          groupCode={l.group.code}
                          customColor={lookOf(l.group).color}
                          size={20}
                        />
                        <span>{l.name}</span>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        ) : openGroup ? (
          <div className="exp-cat-browser">
            <div className="exp-cat-group-bar" style={{ "--tile": lookOf(openGroup).color } as React.CSSProperties}>
              <button type="button" className="exp-cat-back-btn" onClick={() => setOpenGroupId("")}>
                <Icon name="arrow-start" size={15} />
                <span>همه گروه‌ها</span>
              </button>
              <div className="exp-cat-group-badge">
                <ExpenseLogo groupCode={openGroup.code} customColor={lookOf(openGroup).color} size={28} />
                <b>{openGroup.name}</b>
              </div>
            </div>

            {openGroup.description && <p className="txr-sub">{openGroup.description}</p>}
            {deleteError && (
              <p className="txr-note txr-note-warn" role="alert">
                {deleteError}
              </p>
            )}

            <div className="exp-cat-sublist" role="radiogroup" aria-label={`زیردسته‌های ${openGroup.name}`}>
              {openGroup.children.map((c) => {
                const isOn = c.id === categoryId;
                const vis = resolveExpenseVisual(c.code, c.name, openGroup.code, lookOf(openGroup).color);
                return (
                  <div key={c.id} className="exp-cat-leaf-row">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isOn}
                      data-on={isOn ? "true" : undefined}
                      style={{ "--tile": vis.color } as React.CSSProperties}
                      onClick={() => pick({ ...c, group: openGroup })}
                      className="exp-cat-row exp-cat-leaf"
                    >
                      <ExpenseLogo
                        categoryCode={c.code}
                        categoryName={c.name}
                        groupCode={openGroup.code}
                        customColor={lookOf(openGroup).color}
                        size={30}
                      />
                      <span className="exp-cat-row-copy">
                        <span className="exp-cat-row-name">{c.name}</span>
                        {c.nature === "non_cash" && <span className="exp-cat-row-badge">غیرنقدی</span>}
                      </span>
                      <span className="exp-cat-row-check" aria-hidden="true">
                        {isOn && <Icon name="check" size={12} strokeWidth={3} />}
                      </span>
                    </button>
                    {c.code !== "MSC-MISC" && (
                      <button
                        type="button"
                        className="exp-cat-leaf-del"
                        disabled={deletingId === c.id}
                        aria-label={`حذف ${c.name}`}
                        title={`حذف ${c.name}`}
                        onClick={async () => {
                          setDeleteError("");
                          setDeletingId(c.id);
                          try {
                            const err = await onDeleteCategory(openGroup.id, c.id);
                            if (err) setDeleteError(err);
                          } finally {
                            setDeletingId(null);
                          }
                        }}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    )}
                  </div>
                );
              })}

              <button type="button" onClick={() => setAdding(true)} className="exp-cat-add-row">
                <span className="exp-cat-add-ico" aria-hidden="true">
                  <Icon name="plus" size={15} />
                </span>
                <span>افزودن دسته جدید در «{openGroup.name}»</span>
              </button>
            </div>

            <NewCategorySheet
              open={adding}
              onClose={() => setAdding(false)}
              group={openGroup}
              look={lookOf(openGroup)}
              onCreated={(leaf) => {
                onCreate(openGroup.id, leaf);
                pick({ ...leaf, group: openGroup });
              }}
              onPickExisting={(id) => {
                const leaf = openGroup.children.find((c) => c.id === id);
                if (leaf) pick({ ...leaf, group: openGroup });
              }}
            />
          </div>
        ) : (
          <div className="exp-cat-browser">
            <div className="exp-cat-search-wrap">
              <label className="catalog-search flex-1">
                <Icon name="search" size={17} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="جست‌وجو: بنزین، سوپرمارکت، شارژ، کافه…"
                  aria-label="جست‌وجوی دستهٔ هزینه"
                />
                {query && (
                  <button
                    type="button"
                    className="catalog-search-clear"
                    aria-label="پاک کردن جست‌وجو"
                    onClick={() => setQuery("")}
                  >
                    <Icon name="x" size={13} />
                  </button>
                )}
              </label>
            </div>

            {q ? (
              matches.length > 0 ? (
                <div className="exp-cat-sublist" role="radiogroup" aria-label="نتیجهٔ جست‌وجو">
                  {matches.map((l) => {
                    const isOn = l.id === categoryId;
                    const vis = resolveExpenseVisual(l.code, l.name, l.group.code, lookOf(l.group).color);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        role="radio"
                        aria-checked={isOn}
                        data-on={isOn ? "true" : undefined}
                        style={{ "--tile": vis.color } as React.CSSProperties}
                        onClick={() => pick(l)}
                        className="exp-cat-row"
                      >
                        <ExpenseLogo
                          categoryCode={l.code}
                          categoryName={l.name}
                          groupCode={l.group.code}
                          customColor={lookOf(l.group).color}
                          size={30}
                        />
                        <span className="exp-cat-row-copy">
                          <span className="exp-cat-row-name">{l.name}</span>
                          <span className="exp-cat-row-meta">{l.group.name}</span>
                        </span>
                        <span className="exp-cat-row-check" aria-hidden="true">
                          {isOn && <Icon name="check" size={12} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="txr-empty">
                  دسته‌ای با این نام نیست؛ یک گروه را باز کنید و «افزودن دسته جدید» را بزنید.{" "}
                  <button type="button" className="txr-link" onClick={() => setQuery("")}>
                    پاک کردن جست‌وجو
                  </button>
                </p>
              )
            ) : (
              <>
                {recent.length > 0 && (
                  <div className="exp-cat-section">
                    <p className="exp-cat-kicker">پرکاربرد شما</p>
                    <div className="exp-cat-quick-strip" role="radiogroup" aria-label="دسته‌های پرکاربرد">
                      {recent.map((l) => {
                        const vis = resolveExpenseVisual(l.code, l.name, l.group.code, lookOf(l.group).color);
                        return (
                          <button
                            key={l.id}
                            type="button"
                            role="radio"
                            aria-checked={l.id === categoryId}
                            data-on={l.id === categoryId ? "true" : undefined}
                            onClick={() => pick(l)}
                            className="exp-cat-chip"
                            style={{ "--tile": vis.color } as React.CSSProperties}
                          >
                            <ExpenseLogo
                              categoryCode={l.code}
                              categoryName={l.name}
                              groupCode={l.group.code}
                              customColor={lookOf(l.group).color}
                              size={20}
                            />
                            <span>{l.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="exp-cat-section">
                  <p className="exp-cat-kicker">همه گروه‌های هزینه</p>
                  <div className="exp-cat-groups" role="list" aria-label="گروه‌های هزینه">
                    {groups.map((g) => {
                      const isGroupSelected = g.id === selected?.group.id;
                      const vis = resolveExpenseVisual(g.code, g.name, g.code, lookOf(g).color);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setDeleteError("");
                            setOpenGroupId(g.id);
                          }}
                          data-on={isGroupSelected ? "true" : undefined}
                          style={{ "--tile": vis.color } as React.CSSProperties}
                          className="exp-cat-group-btn"
                        >
                          <ExpenseLogo groupCode={g.code} categoryName={g.name} customColor={lookOf(g).color} size={32} />
                          <span className="exp-cat-group-copy">
                            <b>{g.name}</b>
                            <small className="num">{g.children.length.toLocaleString("fa-IR")} زیرمجموعه</small>
                          </span>
                          <span className="exp-cat-group-chev" aria-hidden="true">
                            <Icon name="chevronLeft" size={14} />
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setAddingGroup(true)}
                      className="exp-cat-group-btn exp-cat-add-group"
                    >
                      <span className="exp-cat-ico exp-cat-ico-sm" aria-hidden="true">
                        <Icon name="plus" size={16} />
                      </span>
                      <span className="exp-cat-group-copy">
                        <b>گروه هزینه جدید</b>
                        <small>با لوگو و رنگ هوشمند</small>
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        <NewExpenseGroupSheet
          open={addingGroup}
          onClose={() => setAddingGroup(false)}
          existingGroups={groups}
          onCreated={(group) => {
            onCreateGroup(group);
            setOpenGroupId(group.id);
            if (group.children.length > 0) {
              onPick(group.id, group.children[0].id);
            }
            setBrowsing(true);
          }}
          onPickExistingGroup={(groupId) => {
            setOpenGroupId(groupId);
            setBrowsing(true);
          }}
        />

        {selected?.description && !browsing && <p className="txr-sub">{selected.description}</p>}
        {isNonCash && (
          <p className="txr-note" role="note">
            ثبت غیرنقدی (استهلاک یا ذخیره) است؛ از هیچ حسابی پول خارج نمی‌شود.
          </p>
        )}
      </TxCard>

      {/* ── Subscription & Intermediary details (compact, shown only for subscription categories) ── */}
      {isSubscriptionCat && (
        <TxCard icon="layers" title="اشتراک و واسطه پرداخت" aside="اختیاری">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="نوع پرداخت اشتراک">
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                data-active={subPaymentKind === "new" ? "true" : undefined}
                onClick={() => setSubPaymentKind("new")}
              >
                خرید اشتراک جدید
              </button>
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                data-active={subPaymentKind === "renewal" ? "true" : undefined}
                onClick={() => setSubPaymentKind("renewal")}
              >
                تمدید اشتراک موجود
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="muted">سرویس اشتراکی</span>
              <div className="flex items-center gap-2">
                <SubscriptionServiceLogo
                  slug={subServiceSlug === "custom" || !subServiceSlug ? null : subServiceSlug}
                  name={subServiceSlug === "custom" ? subCustomServiceName : undefined}
                  size={28}
                />
                <select
                  className="field flex-1"
                  value={subServiceSlug}
                  onChange={(e) => setSubServiceSlug(e.target.value)}
                >
                  <option value="">انتخاب سرویس…</option>
                  {PRESET_SUBSCRIPTION_SERVICES.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.nameFa}
                    </option>
                  ))}
                  <option value="custom">سرویس دلخواه…</option>
                </select>
              </div>
            </label>

            {subServiceSlug === "custom" && (
              <input
                className="field text-xs"
                value={subCustomServiceName}
                onChange={(e) => setSubCustomServiceName(e.target.value)}
                placeholder="نام سرویس (فارسی)"
                maxLength={100}
              />
            )}

            {!isUsdInput && (
              <div className="space-y-2">
                <label className="block space-y-1 text-xs">
                  <span className="muted">واسطه پرداخت</span>
                  <div className="flex items-center gap-2">
                    {selectedIntermediary && (
                      <IntermediaryLogo
                        slug={selectedIntermediary.slug}
                        name={selectedIntermediary.nameFa}
                        logoUrl={selectedIntermediary.logoUrl}
                        size={26}
                      />
                    )}
                    <select
                      className="field flex-1"
                      value={subIntermediaryId}
                      onChange={(e) => setSubIntermediaryId(e.target.value)}
                    >
                      <option value="">پرداخت مستقیم (بدون واسطه)</option>
                      {intermediaries.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.nameFa}
                        </option>
                      ))}
                      <option value="custom">واسطه جدید…</option>
                    </select>
                  </div>
                </label>
                {subIntermediaryId === "custom" && (
                  <input
                    className="field text-xs"
                    value={subCustomIntermediaryName}
                    onChange={(e) => setSubCustomIntermediaryName(e.target.value)}
                    placeholder="نام فروشگاه واسطه (فارسی)"
                    maxLength={80}
                  />
                )}
              </div>
            )}

            {subServiceSlug && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subSync}
                    onChange={(e) => setSubSync(e.target.checked)}
                  />
                  <span>افزودن به مدیریت اشتراک‌ها</span>
                </label>
                {subSync && (
                  <select
                    className="field !w-auto !min-h-8 text-xs"
                    value={subCycle}
                    onChange={(e) => setSubCycle(e.target.value as SubscriptionCycle)}
                  >
                    <option value="monthly">ماهانه</option>
                    <option value="quarterly">سه‌ماهه</option>
                    <option value="annual">سالانه</option>
                  </select>
                )}
              </div>
            )}
          </div>
        </TxCard>
      )}

      {/* ── Paying account ── */}
      {!isNonCash && (
        <TxCard icon="wallet" title="پرداخت از">
          {accounts.length === 0 ? (
            <p className="txr-empty">
              حساب بانکی تومانی ندارید.{" "}
              <a href="/accounts" className="txr-link">
                افزودن حساب بانکی
              </a>
            </p>
          ) : (
            <AccountTiles value={accountId} options={accounts} balances={balances} onChange={setAccountId} placeholder="انتخاب حساب پرداخت" sheetTitle="پرداخت از کدام حساب؟" />
          )}
          {overBalance && (
            <p className="txr-note txr-note-warn" role="status">
              مبلغ از موجودی ثبت‌شدهٔ این حساب بیشتر است.
            </p>
          )}
        </TxCard>
      )}

      {/* ── Date ── */}
      <TxCard icon="calendar" title="کی؟">
        <DateChips value={entryDate} onChange={setEntryDate} today={today} label="تاریخ هزینه" />
        <input type="hidden" name="entryDate" value={entryDate} />
      </TxCard>

      {/* ── Description ── */}
      <TxCard icon="note" title="شرح هزینه" id="expense-note-title" aside="اختیاری">
        <input
          id="expense-note"
          className="field"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={autoDescription}
          maxLength={200}
          aria-labelledby="expense-note-title"
        />
      </TxCard>
    </div>
  );
}
