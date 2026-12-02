import type { CSSProperties } from "react";
import { ensureAuth } from "@/lib/authGuard";
import { getAccountBalances } from "@/features/ledger/queries";
import { seedIfEmpty } from "@/db/seed";
import { listBudgets, listEvents, listFunds, listGoals } from "@/features/planning/service";
import { eventBudgetLinks } from "@/features/planning/planItems";
import { listSavingsAccounts } from "@/features/planning/savingsAccounts";
import PlanRowMenu, { QuickContributeButton } from "@/components/planning/PlanRowMenu";
import { EmptyState, PageHeader } from "@/components/ui/Card";
import Icon, { type IconName } from "@/components/ui/Icon";
import { AddGoalButton } from "@/components/planning/AddPlanningSheet";
import {
  formatDaysUntil,
  formatJalaliIso,
  formatPct,
  faCount,
  formatTomanPrimary,
  sumToman,
  todayIso,
} from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";
import { toneVars } from "@/lib/toneColors";

export const dynamic = "force-dynamic";

export const metadata = { title: "اهداف و صندوق‌ها" };

const FUND_KIND: Record<string, string> = {
  emergency: "اضطراری",
  reserve: "ذخیره",
  family_support: "خانواده",
};

/** Zero purple — pure Kashi 2.0 semantic palette. */
const FUND_LOOK: Record<string, { color: string; icon: IconName }> = {
  emergency: { color: "#c94a59", icon: "shield" },
  reserve: { color: "#0e7490", icon: "wallet" },
  family_support: { color: "#0f8a7c", icon: "users" },
};

const EVENT_CATEGORY: Record<string, string> = {
  trip: "سفر",
  ceremony: "مراسم",
  gift: "هدیه",
  purchase: "خرید بزرگ",
  other: "سایر",
};

const EVENT_LOOK: Record<string, { color: string; icon: IconName }> = {
  trip: { color: "#1e5fa8", icon: "plane" },
  ceremony: { color: "#c94a59", icon: "sparkle" },
  gift: { color: "#b8552a", icon: "gift" },
  purchase: { color: "#c2691b", icon: "bag" },
  other: { color: "#0f8a7c", icon: "calendar" },
};

const GOAL_TONES = ["#0f8a7c", "#1e5fa8", "#c2691b", "#0e7490", "#c94a59", "#1f8a5b"];

function goalVisual(name: string, idx: number, done: boolean): { color: string; icon: IconName } {
  if (done) return { color: "#12a594", icon: "check-circle" };
  const n = name.replace(/[\u064A\u0649]/g, "\u06CC").replace(/\u0643/g, "\u06A9").toLowerCase();
  if (/خانه|مسکن|آپارتمان|ملک|زمین|ویلا|رهن/.test(n)) return { color: "#c2691b", icon: "home" };
  if (/خودرو|ماشین|موتور|پژو|دنا|تویوتا|تارا/.test(n)) return { color: "#1e5fa8", icon: "car" };
  if (/سفر|مسافرت|تور|نوروز|کیش|اروپا/.test(n)) return { color: "#0e7490", icon: "plane" };
  if (/ازدواج|عقد|عروسی|جهیزیه|حلقه/.test(n)) return { color: "#c94a59", icon: "sparkle" };
  if (/طلا|سکه|دلار|تتر|سرمایه|بازنشستگی/.test(n)) return { color: "#b87a1a", icon: "wallet" };
  if (/بیمه|اضطراری|درمان|سلامت/.test(n)) return { color: "#12917f", icon: "shield" };
  if (/هدیه|کادو/.test(n)) return { color: "#c94a59", icon: "gift" };
  return { color: GOAL_TONES[idx % GOAL_TONES.length]!, icon: "goals" };
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** اهداف و صندوق‌ها — Kashi 2.0 Web & PWA overhaul with monthly pace & direct contributions. */
export default async function GoalsPage() {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id;
  await seedIfEmpty();
  const [goals, funds, events, budgetRows, links, accountRows, fx, balanceRows] = await Promise.all([
    listGoals(),
    listFunds(),
    listEvents(),
    listBudgets().catch(() => []),
    eventBudgetLinks(userId ?? null),
    listSavingsAccounts(userId),
    getLatestUsdIrtRate(),
    getAccountBalances(userId).catch(() => []),
  ]);
  const balances = Object.fromEntries(balanceRows.map((b) => [b.accountId, b.quantity]));
  const today = todayIso();
  const spentByBudget = new Map(budgetRows.map((b) => [b.id, b.spentToman]));

  const shown = goals.filter((g) => g.status !== "archived");
  const activeGoals = goals.filter((g) => g.status === "active");
  const totalTargetToman = sumToman(activeGoals.map((g) => g.targetToman ?? g.targetBase));
  const totalSavedToman = sumToman(activeGoals.map((g) => g.savedToman ?? g.savedBase));
  const totalRemainingToman = String(Math.max(0, Number(totalTargetToman) - Number(totalSavedToman)));
  const overall = Number(totalTargetToman) ? Math.min(100, (Number(totalSavedToman) / Number(totalTargetToman)) * 100) : 0;

  const totalFundsSavedToman = sumToman(funds.map((f) => f.savedToman ?? f.savedBase));
  const totalFundsTargetToman = sumToman(funds.map((f) => f.targetToman ?? f.targetBase));
  const plannedEvents = events.filter((e) => e.status === "planned");
  const totalEventsBudgetToman = sumToman(plannedEvents.map((e) => e.budgetToman ?? e.budgetBase));

  const toman = (v: string | number) => formatTomanPrimary(String(Math.round(Number(v) || 0)), fx.rate).primary;

  const addProps = {
    accounts: accountRows,
    balances,
    today,
    rate: fx.rate,
    rateDate: fx.effectiveDate,
    rateSource: fx.source,
  };

  return (
    <div className="gl-page">
      <PageHeader
        title="اهداف و صندوق‌ها"
        action={<AddGoalButton {...addProps} label="افزودن" />}
      />

      {/* Kashi 2.0 Dark Emerald-Teal Ink Hero — always visible with 4 live KPIs */}
      <section className="gl-hero" aria-label="خلاصه اهداف و صندوق‌ها">
        <div className="gl-hero-top">
          <div className="gl-hero-copy">
            <span className="gl-hero-eyebrow">
              <span className="gl-hero-dot" aria-hidden="true" />
              نقشه پس‌انداز و اهداف مالی شما
            </span>
            <h2 className="gl-hero-title">
              {activeGoals.length > 0
                ? `${formatPct(overall, 0)} از مجموع ${faCount(activeGoals.length)} هدف فعال محقق شده است`
                : "اهداف مالی، صندوق اضطراری و رویدادهای آینده را اینجا بسازید"}
            </h2>
          </div>
          <div className="gl-hero-actions">
            <AddGoalButton {...addProps} label="هدف جدید" variant="hero" initialKind="goal" />
          </div>
        </div>

        <dl className="gl-hero-kpis">
          <div className="gl-hero-kpi" data-tone="mint">
            <dt>پس‌انداز در اهداف فعال</dt>
            <dd className="num" dir="rtl">
              {toman(totalSavedToman)}
              {Number(totalTargetToman) > 0 && (
                <small className="gl-hero-kpi-sub">از {toman(totalTargetToman)}</small>
              )}
            </dd>
          </div>
          <div className="gl-hero-kpi" data-tone="amber">
            <dt>مانده تا تکمیل اهداف</dt>
            <dd className="num" dir="rtl">{toman(totalRemainingToman)}</dd>
          </div>
          <div className="gl-hero-kpi" data-tone="teal">
            <dt>موجودی صندوق‌ها ({faCount(funds.length)})</dt>
            <dd className="num" dir="rtl">
              {toman(totalFundsSavedToman)}
              {Number(totalFundsTargetToman) > 0 && (
                <small className="gl-hero-kpi-sub">سقف {toman(totalFundsTargetToman)}</small>
              )}
            </dd>
          </div>
          <div className="gl-hero-kpi" data-tone="sky">
            <dt>رویدادهای پیش‌رو ({faCount(plannedEvents.length)})</dt>
            <dd className="num" dir="rtl">{toman(totalEventsBudgetToman)}</dd>
          </div>
        </dl>

        {activeGoals.length > 0 && (
          <div className="gl-hero-bar">
            <span style={{ width: `${overall}%` }} />
          </div>
        )}
      </section>

      {/* Goals Grid */}
      <section className="gl-section" aria-label="اهداف مالی">
        <div className="gl-section-head">
          <h2 className="gl-section-title">
            <Icon name="goals" size={16} />
            اهداف مالی
            {shown.length > 0 && <span className="gl-section-count num">{faCount(shown.length)}</span>}
          </h2>
          <AddGoalButton {...addProps} label="هدف جدید" variant="soft" initialKind="goal" />
        </div>

        {shown.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="goals"
              title="هنوز هدف مالی تعریف نکرده‌اید"
              body="یک هدف (مثل خرید خانه، خودرو، سفر یا طلا) بسازید تا پیشرفت و پس‌انداز ماهانه موردنیاز آن را دقیق پیگیری کنید."
              action={<AddGoalButton {...addProps} label="ساخت اولین هدف" variant="primary" initialKind="goal" />}
            />
          </div>
        ) : (
          <ul className="gl-grid" role="list">
            {shown.map((g, idx) => {
              const done = g.status === "reached";
              const look = goalVisual(g.name, idx, done);
              const dLeft = g.targetDate ? daysBetween(today, g.targetDate) : null;
              const overdue = !done && dLeft != null && dLeft < 0;
              const dueSoon = !done && dLeft != null && dLeft >= 0 && dLeft <= 30;
              const remainingNum = Math.max(0, Number(g.remainingToman ?? g.remainingBase ?? 0));
              const monthsLeft = dLeft != null && dLeft > 0 ? Math.max(1, Math.ceil(dLeft / 30)) : null;
              const monthlyNeeded = !done && remainingNum > 0 && monthsLeft ? Math.ceil(remainingNum / monthsLeft) : null;

              const statusBadge = done
                ? { label: "تکمیل شد", tone: "pos" as const }
                : overdue
                  ? { label: "سررسید گذشته", tone: "neg" as const }
                  : dueSoon
                    ? { label: "نزدیک سررسید", tone: "warn" as const }
                    : { label: "در مسیر", tone: "teal" as const };

              return (
                <li
                  key={g.id}
                  className="gl-card"
                  style={toneVars(look.color) as CSSProperties}
                >
                  <header className="gl-card-head">
                    <span className="gl-card-icon" aria-hidden="true">
                      <Icon name={look.icon} size={20} />
                    </span>
                    <div className="gl-card-id">
                      <div className="gl-card-title-row">
                        <h3 className="gl-card-title">{g.name}</h3>
                        <span className="gl-status-pill" data-tone={statusBadge.tone}>
                          {statusBadge.label}
                        </span>
                      </div>
                      <p className="gl-card-sub num" dir="rtl">
                        {g.targetDate ? (
                          <>
                            سررسید {formatJalaliIso(g.targetDate)}
                            {!done && dLeft != null && ` · ${formatDaysUntil(dLeft)}`}
                          </>
                        ) : (
                          "بدون سررسید ثابت"
                        )}
                      </p>
                    </div>
                    <PlanRowMenu
                      kind="goal"
                      item={{ id: g.id, name: g.name, amount: g.targetToman, date: g.targetDate, status: g.status }}
                      today={today}
                    />
                  </header>

                  {/* Progress Track */}
                  <div className="gl-prog-wrap">
                    <div className="gl-prog-head">
                      <span>پیشرفت پس‌انداز</span>
                      <b className="num">{formatPct(g.progress, 0)}</b>
                    </div>
                    <span className="gl-prog-track" aria-hidden="true">
                      <span
                        className="gl-prog-fill"
                        style={{ width: `${Math.min(100, Math.max(0, g.progress))}%` }}
                      />
                    </span>
                  </div>

                  {/* Structured Metrics Grid */}
                  <dl className="gl-metrics">
                    <div className="gl-metric-tile">
                      <dt>پس‌انداز شده</dt>
                      <dd className="num" dir="rtl">{toman(g.savedToman ?? g.savedBase)}</dd>
                    </div>
                    <div className="gl-metric-tile">
                      <dt>مبلغ هدف</dt>
                      <dd className="num" dir="rtl">{toman(g.targetToman ?? g.targetBase)}</dd>
                    </div>
                    {!done && (
                      <div className="gl-metric-tile" data-tone="warn">
                        <dt>مانده تا هدف</dt>
                        <dd className="num" dir="rtl">{toman(remainingNum)}</dd>
                      </div>
                    )}
                    {monthlyNeeded != null && (
                      <div className="gl-metric-tile" data-tone="teal">
                        <dt>نیاز ماهانه ({faCount(monthsLeft!)} ماه)</dt>
                        <dd className="num" dir="rtl">{toman(monthlyNeeded)} / ماه</dd>
                      </div>
                    )}
                  </dl>

                  {/* Direct Action Footer */}
                  <footer className="gl-card-foot">
                    {!done ? (
                      <QuickContributeButton goalId={g.id} goalName={g.name} today={today} />
                    ) : (
                      <span className="gl-done-tag">
                        <Icon name="check-circle" size={14} />
                        هدف با موفقیت محقق شد
                      </span>
                    )}
                  </footer>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Funds & Events — 2-column on Desktop, stacked on Mobile/PWA */}
      <div className="gl-split">
        <section className="gl-section" aria-label="صندوق‌ها">
          <div className="gl-section-head">
            <h2 className="gl-section-title">
              <Icon name="shield" size={16} />
              صندوق‌ها
              {funds.length > 0 && <span className="gl-section-count num">{faCount(funds.length)}</span>}
            </h2>
            <AddGoalButton {...addProps} label="صندوق جدید" variant="soft" initialKind="fund" />
          </div>

          {funds.length === 0 ? (
            <div className="card">
              <EmptyState
                icon="shield"
                title="صندوقی ثبت نشده"
                body="صندوق اضطراری یا ذخیره خانواده بسازید تا سپر امن مالی شما مشخص باشد."
                action={<AddGoalButton {...addProps} label="ساخت صندوق" variant="soft" initialKind="fund" />}
              />
            </div>
          ) : (
            <ul className="gl-grid gl-grid-single" role="list">
              {funds.map((f) => {
                const look = FUND_LOOK[f.kind] ?? { color: "#1e5fa8", icon: "wallet" as const };
                return (
                  <li key={f.id} className="gl-card" style={toneVars(look.color) as CSSProperties}>
                    <header className="gl-card-head">
                      <span className="gl-card-icon" aria-hidden="true">
                        <Icon name={look.icon} size={20} />
                      </span>
                      <div className="gl-card-id">
                        <div className="gl-card-title-row">
                          <h3 className="gl-card-title">{f.name}</h3>
                          <span className="gl-kind-chip">{FUND_KIND[f.kind] ?? f.kind}</span>
                        </div>
                        <p className="gl-card-sub num" dir="rtl">{formatPct(f.progress, 0)} از سقف صندوق</p>
                      </div>
                      <PlanRowMenu kind="fund" item={{ id: f.id, name: f.name, amount: f.targetToman }} today={today} />
                    </header>

                    <div className="gl-prog-wrap">
                      <span className="gl-prog-track" aria-hidden="true">
                        <span
                          className="gl-prog-fill"
                          style={{ width: `${Math.min(100, Math.max(0, f.progress))}%` }}
                        />
                      </span>
                    </div>

                    <dl className="gl-metrics">
                      <div className="gl-metric-tile">
                        <dt>موجودی فعلی</dt>
                        <dd className="num" dir="rtl">{toman(f.savedToman ?? f.savedBase)}</dd>
                      </div>
                      <div className="gl-metric-tile">
                        <dt>سقف هدف</dt>
                        <dd className="num" dir="rtl">{toman(f.targetToman ?? f.targetBase)}</dd>
                      </div>
                    </dl>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="gl-section" aria-label="رویدادها">
          <div className="gl-section-head">
            <h2 className="gl-section-title">
              <Icon name="calendar" size={16} />
              رویدادهای آینده
              {events.length > 0 && <span className="gl-section-count num">{faCount(events.length)}</span>}
            </h2>
            <AddGoalButton {...addProps} label="رویداد جدید" variant="soft" initialKind="event" />
          </div>

          {events.length === 0 ? (
            <div className="card">
              <EmptyState
                icon="calendar"
                title="رویدادی ثبت نشده"
                body="رویدادهای پیش‌رو (سفر، مراسم، هدیه یا خرید بزرگ) را زمان‌بندی و بودجه‌بندی کنید."
                action={<AddGoalButton {...addProps} label="ثبت رویداد" variant="soft" initialKind="event" />}
              />
            </div>
          ) : (
            <ul className="gl-grid gl-grid-single" role="list">
              {events.map((e) => {
                const amount = e.budgetToman ?? e.budgetBase;
                const link = links.get(e.id);
                const spent = link ? (spentByBudget.get(link.budgetId) ?? "0") : null;
                const pct = spent && Number(amount) ? Math.min(100, (Number(spent) / Number(amount)) * 100) : 0;
                const closed = e.status !== "planned";
                const look = EVENT_LOOK[e.category] ?? EVENT_LOOK.other!;
                const dLeft = daysBetween(today, e.eventDate);

                return (
                  <li
                    key={e.id}
                    className="gl-card"
                    data-muted={closed || undefined}
                    style={toneVars(look.color) as CSSProperties}
                  >
                    <header className="gl-card-head">
                      <span className="gl-card-icon" aria-hidden="true">
                        <Icon name={look.icon} size={20} />
                      </span>
                      <div className="gl-card-id">
                        <div className="gl-card-title-row">
                          <h3 className="gl-card-title">{e.name}</h3>
                          <span className="gl-kind-chip">
                            {e.status === "done"
                              ? "برگزار شد"
                              : e.status === "cancelled"
                                ? "لغو شد"
                                : (EVENT_CATEGORY[e.category] ?? "رویداد")}
                          </span>
                        </div>
                        <p className="gl-card-sub num">
                          {formatJalaliIso(e.eventDate)}
                          {!closed && ` · ${formatDaysUntil(dLeft)}`}
                          {link?.tag ? ` · #${link.tag}` : ""}
                        </p>
                      </div>
                      <PlanRowMenu
                        kind="event"
                        item={{ id: e.id, name: e.name, amount, date: e.eventDate, status: e.status }}
                        today={today}
                      />
                    </header>

                    {spent != null && (
                      <div className="gl-prog-wrap">
                        <div className="gl-prog-head">
                          <span>مصرف از بودجه رویداد</span>
                          <b className="num">{formatPct(pct, 0)}</b>
                        </div>
                        <span className="gl-prog-track" aria-hidden="true">
                          <span
                            className="gl-prog-fill"
                            style={{
                              width: `${pct}%`,
                              background: pct >= 100 ? "var(--negative)" : undefined,
                            }}
                          />
                        </span>
                      </div>
                    )}

                    <dl className="gl-metrics">
                      {spent != null && (
                        <div className="gl-metric-tile">
                          <dt>خرج شده</dt>
                          <dd className="num" dir="rtl">{toman(spent)}</dd>
                        </div>
                      )}
                      <div className="gl-metric-tile">
                        <dt>بودجه رویداد</dt>
                        <dd className="num" dir="rtl">{toman(amount)}</dd>
                      </div>
                    </dl>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
