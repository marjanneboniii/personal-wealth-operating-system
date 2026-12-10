import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { seedIfEmpty } from "@/db/seed";
import { listDebts } from "@/features/planning/service";
import { isReceivable } from "@/features/planning/obligations";
import { EmptyState, Section } from "@/components/ui/Card";
import StatCard from "@/components/money/StatCard";
import FormattedMoney from "@/components/ui/FormattedMoney";
import DebtForm from "@/components/forms/DebtForm";
import Icon from "@/components/ui/Icon";
import { DEBT_TABS } from "@/components/ui/ModuleTabs";
import ModuleHeader from "@/components/money/ModuleHeader";
import ObligationCard, { daysUntil } from "@/components/debts/ObligationCard";
import NewObligationPanel from "@/components/debts/NewObligationPanel";
import { faCount, formatDaysUntil, formatNumber, formatTomanPrimary, sumToman, todayIso } from "@/lib/format";
import { listUndated } from "@/features/planning/planItems";
import { listBnplCreditLines, listUserTomanBankAccounts } from "@/features/planning/bnplCreditService";
import { listCategoryTree } from "@/features/categories/service";
import BnplCreditLinesSection from "@/components/debts/BnplCreditLinesSection";
import { AddUndatedButton } from "@/components/planning/AddPlanningSheet";
import { UndatedDeleteButton } from "@/components/planning/PlanExtraForms";
import UndatedItemMark, { resolveUndatedEmblem } from "@/components/planning/UndatedItemMark";

const UNDATED_UNIT_LABEL: Record<string, string> = {
  EMAMI: "سکه تمام",
  BAHAR: "بهار آزادی",
  NIM: "نیم سکه",
  ROB: "ربع سکه",
  toman: "تومان",
  QURAN: "جلد کلام‌الله",
  FLOWER: "شاخه گل",
  HAJJ_TRIP: "سفر زیارتی مکه و مدینه",
  ITEM: "مورد تعهدی",
};
import { getLatestUsdIrtRate } from "@/lib/fx";

export const dynamic = "force-dynamic";

export const metadata = { title: "تعهدات مالی" };

export default async function DebtsPage() {
  const user = await ensureAuth();
  await seedIfEmpty();
  const userId = (user as { id?: string } | null)?.id ?? null;
  const [all, fx, undated, bnplLines, bankAccounts, categoryTree] = await Promise.all([
    listDebts(),
    getLatestUsdIrtRate(),
    listUndated(userId),
    listBnplCreditLines(userId),
    userId ? listUserTomanBankAccounts(userId) : Promise.resolve([]),
    userId ? listCategoryTree(userId) : Promise.resolve([]),
  ]);
  const bnplCategories = categoryTree.flatMap((g) =>
    g.children.map((c) => ({ id: c.id, name: c.name, groupName: g.name })),
  );

  const today = todayIso();
  // DIRECTION SPLIT. The two sides are never summed together: netting a
  // receivable against a debt would report neither correctly.
  const debts = all.filter((d) => !isReceivable(d.direction));
  const receivables = all.filter((d) => isReceivable(d.direction));

  // Toman is authoritative — never rebuild from USD × live rate.
  const totalDebtToman = sumToman(debts.map((d) => d.outstandingToman));
  const debtDisp = formatTomanPrimary(totalDebtToman, fx.rate);
  const receivableDisp = formatTomanPrimary(sumToman(receivables.map((d) => d.outstandingToman)), fx.rate);
  const overdueCount = all.reduce(
    (n, d) => n + d.installments.filter((i) => i.status !== "paid" && i.dueDate < today).length,
    0,
  );
  const nextPayment = debts
    .flatMap((d) => (d.nextDue ? [{ ...d.nextDue, title: d.title }] : []))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const nextDisp =
    nextPayment?.amountToman != null ? formatTomanPrimary(String(nextPayment.amountToman), fx.rate) : null;

  return (
    <div className="mny-page">
      <ModuleHeader title="تعهدات مالی" tabs={DEBT_TABS} active="/debts" label="بخش‌های تعهدات" actions={<Link href="#new" className="btn btn-primary">
              <Icon name="plus" size={16} />
              ثبت بدهی یا طلب
            </Link>} />

      {all.length > 0 && (
        <section className="mny-stats" style={{ ["--mny-cols" as string]: receivables.length > 0 ? 5 : 4 }} aria-label="خلاصهٔ تعهدات">
          <StatCard
            tone="ink"
            className="mny-stat-lead"
            icon="debts"
            label="کل بدهی‌ها"
            period={`${faCount(debts.length)} بدهی`}
            value={<FormattedMoney value={debtDisp.primary} />}
            hint={debtDisp.usdHint ? `≈ ${debtDisp.usdHint}` : undefined}
          />
          {/* Shown only when the user actually has a receivable. */}
          {receivables.length > 0 && (
            <StatCard
              tone="positive"
              icon="arrow-up"
              label="کل مطالبات"
              period={`${faCount(receivables.length)} طلب`}
              value={<FormattedMoney value={receivableDisp.primary} />}
              hint={receivableDisp.usdHint ? `≈ ${receivableDisp.usdHint}` : undefined}
            />
          )}
          <StatCard
            className="mny-stat-next"
            icon="calendar"
            label="قسط بعدی"
            period={nextPayment ? `${nextPayment.title} · ${formatDaysUntil(daysUntil(nextPayment.dueDate))}` : "قسط در پیش رو ثبت نشده"}
            value={nextDisp ? <FormattedMoney value={nextDisp.primary} /> : "—"}
            hint={nextDisp?.usdHint ? `≈ ${nextDisp.usdHint}` : undefined}
          />
          <StatCard
            tone={overdueCount ? "negative" : "positive"}
            className="mny-stat-overdue"
            icon={overdueCount ? "alert" : "check"}
            label="اقساط معوق"
            period={overdueCount ? "سررسید گذشته و پرداخت‌نشده" : "همه به‌موقع"}
            value={faCount(overdueCount)}
            hint={overdueCount ? "نیاز به پرداخت فوری" : "وضعیت تسویه منظم"}
          />
        </section>
      )}

      {all.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="debts"
            title="بدهی یا طلبی ثبت نشده است"
            body="وام، خرید قسطی یا پولی که از کسی طلب دارید را ثبت کنید تا اقساط و سررسیدها اینجا بیاید."
            action={
              <Link href="#new" className="btn btn-soft">
                ثبت بدهی یا طلب
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <Section
            title="بدهی‌های من"
            action={<span className="section-count num">{faCount(debts.length)}</span>}
          >
            {debts.length === 0 ? (
              <p className="card muted text-center text-[length:var(--fs-sm)]">بدهی‌ای ندارید</p>
            ) : (
              <ul className="obl-list">
                {debts.map((d) => (
                  <ObligationCard key={d.id} d={d} today={today} rate={fx.rate} />
                ))}
              </ul>
            )}
          </Section>

          {receivables.length > 0 && (
            <Section
              title="مطالبات من"
              action={<span className="section-count num">{faCount(receivables.length)}</span>}
            >
              <ul className="obl-list">
                {receivables.map((d) => (
                  <ObligationCard key={d.id} d={d} today={today} rate={fx.rate} />
                ))}
              </ul>
            </Section>
          )}
        </>
      )}

      <BnplCreditLinesSection
        lines={bnplLines}
        bankAccounts={bankAccounts.map((a) => ({ id: a.id, name: a.name, bankName: a.bankName }))}
        categories={bnplCategories}
        today={today}
      />

      <Section title="بدهی بدون سررسید" action={undated.length > 0 ? <AddUndatedButton variant="soft" label="افزودن" /> : undefined}>
        {undated.length === 0 ? (
          <div className="undated-empty-card">
            <UndatedItemMark unit="EMAMI" size={40} />
            <div className="undated-empty-copy">
              <b>بدهی یا تعهد بدون سررسید</b>
              <p className="muted">سکه، تومان، جلد کلام‌الله، شاخه گل یا سفر زیارتی بدون تاریخ مشخص را اینجا ثبت کنید (خارج از دارایی خالص).</p>
            </div>
            <AddUndatedButton variant="soft" label="ثبت بدهی بدون سررسید" />
          </div>
        ) : (
          <div className="undated-board">
            <div className="undated-summary-bar">
              <div className="undated-summary-id">
                <span className="undated-summary-dot" aria-hidden="true" />
                <span>{faCount(undated.length)} مورد بدون سررسید</span>
                <span className="undated-summary-tag">خارج از دارایی خالص</span>
              </div>
              <div className="undated-summary-total">
                <small>ارزش برآوردی امروز</small>
                <b className="num money-nowrap" dir="rtl">
                  {formatTomanPrimary(sumToman(undated.filter((u) => u.direction !== "receivable").map((u) => u.valueToman ?? "0")), fx.rate).primary}
                </b>
              </div>
            </div>
            <ul className="undated-list">
              {undated.map((u) => {
                const emblem = resolveUndatedEmblem(u.unit, u.title);
                const unitLabel = UNDATED_UNIT_LABEL[u.unit] ?? u.unit;
                return (
                  <li key={u.id} className="undated-row" data-kind={emblem}>
                    <UndatedItemMark unit={u.unit} title={u.title} size={38} />
                    <div className="undated-row-body">
                      <div className="undated-row-title">
                        <b className="truncate">{u.title}</b>
                        <span className="undated-unit-pill">{unitLabel}</span>
                        {u.direction === "receivable" && <span className="badge badge-pos">طلب</span>}
                      </div>
                      {u.note && <p className="undated-row-note">{u.note}</p>}
                      {u.nominalToman && (
                        <p className="undated-row-note num" dir="rtl">
                          تخمین با تورم {formatNumber(u.inflationPct ?? "0")}٪ · اسمی {formatTomanPrimary(u.nominalToman, fx.rate).primary}
                        </p>
                      )}
                    </div>
                    <div className="undated-row-end">
                      <div className="undated-row-val">
                        {u.valueToman != null ? (
                          <b className="num money-nowrap" dir="rtl">
                            {formatTomanPrimary(u.valueToman, fx.rate).primary}
                          </b>
                        ) : (
                          <b className="undated-symbolic-qty num" dir="rtl">
                            {formatNumber(u.quantity)} {unitLabel}
                          </b>
                        )}
                        {u.unit !== "toman" && u.valueToman != null && (
                          <small className="num">
                            {formatNumber(u.quantity)} {unitLabel}
                          </small>
                        )}
                      </div>
                      <UndatedDeleteButton id={u.id} title={u.title} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Section>

      <NewObligationPanel>
        <DebtForm
          today={today}
          initialRate={fx.rate}
          initialRateDate={fx.effectiveDate}
          initialRateSource={fx.source}
        />
      </NewObligationPanel>
    </div>
  );
}
