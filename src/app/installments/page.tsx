import InstallmentViews from "@/components/planning/InstallmentViews";
import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, assetClasses, assets, institutions, postings, wallets } from "@/db/schema";
import { seedIfEmpty } from "@/db/seed";
import { EmptyState, Progress, Section } from "@/components/ui/Card";
import StatCard from "@/components/money/StatCard";
import FormattedMoney from "@/components/ui/FormattedMoney";
import Icon from "@/components/ui/Icon";
import DateTile from "@/components/ui/DateTile";
import AssetLogo from "@/components/ui/AssetLogo";
import SettleObligationSheet from "@/components/forms/SettleObligationSheet";
import RepairPaymentButton from "@/components/forms/RepairPaymentButton";
import { listBankIdentifiers } from "@/features/bankImport/identifiers";
import { DEBT_TABS } from "@/components/ui/ModuleTabs";
import ModuleHeader from "@/components/money/ModuleHeader";
import {
  INSTALLMENT_PARTIAL,
  isReceivable,
} from "@/features/planning/obligations";
import {
  formatJalaliIso,
  todayIso,
  faCount,
  formatDaysUntil,
  formatDaysWindow,
  formatMoney,
  formatPctIsolated,
  formatTomanPrimary,
  sumToman,
  toFaDigits,
} from "@/lib/format";
import { listInstallmentSchedule } from "@/features/planning/service";
import { listUnsettledInstallmentPayments } from "@/features/planning/repairPayments";
import { getAccountBalances } from "@/features/ledger/queries";
import { isTomanBankAccount } from "@/features/accounts/classification";
import type { InstallmentFxView } from "@/features/planning/installmentFx";
import { CHEQUE_FUNDING_STATUS_LABEL, listCheques, type ChequeRow } from "@/features/cheques/service";
import { PaymentBrandMark } from "@/components/planning/PaymentBrandMark";

export const dynamic = "force-dynamic";

function daysUntil(iso: string) {
  return Math.ceil((new Date(iso + "T00:00:00Z").getTime() - new Date(todayIso() + "T00:00:00Z").getTime()) / 86_400_000);
}

/**
 * Per-installment dollar line: the equivalent, and nothing else.
 *
 * It used to carry the change too («۳.۵٪ کمتر از $۱٬۵۰۶»), repeated on EVERY
 * row. Two problems with that. It is the same comparison every time — the rial
 * moved, not the installment — so thirty rows said one fact thirty times; and
 * as an unbreakable `money-nowrap` string it set the minimum width of
 * `.inst-side`, which is `flex-shrink: 0`, so on a phone the amount column
 * claimed the row and squeezed the title to one word per line. The aggregate
 * still states that change once, with its arithmetic, in the card above.
 *
 * The label is split from the figure so only the FIGURE is unbreakable: the
 * line may wrap between them, but a dollar amount is never cut in half.
 */
function InstallmentUsdLine({ fx }: { fx: InstallmentFxView }) {
  if (fx.displayUsd == null) return null;
  const label = fx.isPaid ? "معادل هنگام پرداخت:" : "معادل فعلی:";
  return (
    <div className="muted num inst-usd text-[length:var(--fs-xs)]" dir="rtl">
      <span>{label}</span> <span className="money-nowrap">{formatMoney(fx.displayUsd, "USD")}</span>
    </div>
  );
}

/** One line of the FX breakdown: label on the right, figure on the left. */
function InsightRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-0.5">
      <dt className="muted min-w-0 text-[length:var(--fs-xs)] leading-4">{label}</dt>
      <dd className="num text-[length:var(--fs-xs)] font-semibold" dir="rtl">
        {value}
      </dd>
    </div>
  );
}

/**
 * بدهی → اقساط
 *
 * ONE LIST for the web and the installed PWA — no table to scroll sideways on
 * a phone, and no second copy of every row. Each installment is a compact row
 * in the style of «تعهدات آینده» (see `renderRow`), grouped as «معوق»,
 * «سررسیدهای نزدیک» (the next 30 days), «اقساط بعدی», and the settled ones
 * folded away under
 * «پرداخت‌شده‌ها». Backend is the source of truth for the money rules: the
 * schedule arrives with the frozen Toman amount and the correct USD figure per
 * state (pending → current rate, paid → payment snapshot). This page only formats.
 */
export default async function InstallmentsPage() {
  const authUser = await ensureAuth();
  await seedIfEmpty();
  const schedule = await listInstallmentSchedule(authUser?.id);
  const rows = schedule.rows;
  const rate = schedule.rate;
  const insight = schedule.pendingUsdInsight;

  // The accounts an installment can be paid from / received into: the user's
  // own TOMAN BANK accounts — no cash box, fund, Tether or FX account, and
  // never a guess. The user picks one in the sheet, so the
  // balance that actually moved in real life is the one that moves here.
  const [accountRows, balanceRows, unsettled, chequeRows] = await Promise.all([
    db
      .select({
        id: accounts.id,
        name: accounts.name,
        symbol: assets.symbol,
        decimals: assets.decimals,
        logoUrl: assets.logoUrl,
        coingeckoId: assets.coingeckoId,
        classCode: assetClasses.code,
        className: assetClasses.name,
        walletName: wallets.name,
        walletKind: wallets.kind,
      })
      .from(accounts)
      .innerJoin(assets, eq(assets.id, accounts.assetId))
      .leftJoin(assetClasses, eq(assetClasses.id, assets.classId))
      .leftJoin(wallets, eq(wallets.id, accounts.walletId))
      .where(
        and(
          sql`${accounts.type} = 'asset' and ${accounts.deletedAt} is null`,
          authUser ? eq(accounts.userId, authUser.id) : sql`1=1`,
        ),
      )
      .orderBy(asc(accounts.code)),
    getAccountBalances(authUser?.id).catch(() => []),
    // Paid installments whose money never left a Toman bank (see repairPayments).
    authUser ? listUnsettledInstallmentPayments(authUser.id).catch(() => []) : Promise.resolve([]),
    authUser ? listCheques(authUser.id).catch(() => [] as ChequeRow[]) : Promise.resolve([] as ChequeRow[]),
  ]);
  const payAccounts = accountRows.filter((a) => isTomanBankAccount(a));
  const payBalances = Object.fromEntries(balanceRows.map((b) => [b.accountId, b.quantity]));
  const unsettledById = new Map(unsettled.map((u) => [u.installmentId, u]));
  const chequeByInstallmentId = new Map<string, ChequeRow>();
  for (const ch of chequeRows) {
    if (ch.installmentId) chequeByInstallmentId.set(ch.installmentId, ch);
  }

  const today = todayIso();
  const pending = rows.filter((r) => !r.fx.isPaid);
  const paid = rows.filter((r) => r.fx.isPaid);
  const paidEntryIds = paid.map((r) => r.paidEntryId).filter((id): id is string => !!id);

  const [payerPostings, bankIdentifiers] = await Promise.all([
    paidEntryIds.length
      ? db
          .select({
            entryId: postings.entryId,
            accountId: postings.accountId,
            accountName: accounts.name,
            bankName: accounts.bankName,
            walletName: wallets.name,
            institutionName: institutions.name,
          })
          .from(postings)
          .innerJoin(accounts, eq(accounts.id, postings.accountId))
          .leftJoin(wallets, eq(wallets.id, accounts.walletId))
          .leftJoin(institutions, eq(institutions.id, wallets.institutionId))
          .where(
            and(
              inArray(postings.entryId, paidEntryIds),
              eq(accounts.type, "asset"),
            ),
          )
      : Promise.resolve([]),
    authUser ? listBankIdentifiers(authUser.id).catch(() => []) : Promise.resolve([]),
  ]);

  const cardTail = new Map<string, string>();
  if (Array.isArray(bankIdentifiers)) {
    for (const i of bankIdentifiers) {
      if (i.kind === "card" && i.suffix && !cardTail.has(i.accountId)) {
        cardTail.set(i.accountId, `•• ${toFaDigits(i.suffix.slice(-4))}`);
      }
    }
  }

  const payerByEntryId = new Map<string, { accountId: string; name: string; bankName: string }>();
  if (Array.isArray(payerPostings)) {
    for (const p of payerPostings) {
      if (!payerByEntryId.has(p.entryId)) {
        const bankName = p.institutionName || p.walletName || p.bankName || p.accountName;
        payerByEntryId.set(p.entryId, {
          accountId: p.accountId,
          name: p.accountName,
          bankName,
        });
      }
    }
  }

  const overdueList = pending.filter((r) => r.dueDate < today);
  const next30 = pending.filter((r) => r.dueDate >= today && daysUntil(r.dueDate) <= 30);
  const laterList = pending.filter((r) => r.dueDate >= today && daysUntil(r.dueDate) > 30);

  // Outstanding totals only — a settled installment's Toman is history, not a
  // balance. `dueToman` (resolved in the backend) is what is STILL owed.
  const remainingTotalToman = sumToman(pending.map((r) => r.dueToman));
  const next30Toman = sumToman(next30.map((r) => r.dueToman));
  const remainingDisp = formatTomanPrimary(remainingTotalToman, rate);
  const next30Disp = formatTomanPrimary(next30Toman, rate);

  const insightLabel =
    insight?.direction === "decrease"
      ? "کاهش معادل دلاری اقساط پرداخت‌نشده"
      : insight?.direction === "increase"
        ? "افزایش معادل دلاری اقساط پرداخت‌نشده"
        : "معادل دلاری اقساط پرداخت‌نشده";
  // A DEBT is the mirror image of an asset: FEWER dollars of obligation is good
  // news, so the colour follows that reading, and the words say it out loud.
  const insightWord =
    insight?.direction === "decrease" ? "کمتر از زمان ثبت" : insight?.direction === "increase" ? "بیشتر از زمان ثبت" : "بدون تغییر";
  const insightColor =
    insight?.direction === "decrease"
      ? "var(--positive)"
      : insight?.direction === "increase"
        ? "var(--negative)"
        : undefined;

  // How many installments each debt has, so a row can say «قسط ۳ از ۱۲».
  const totalByDebt = new Map<string, number>();
  for (const r of rows) totalByDebt.set(r.debtId, (totalByDebt.get(r.debtId) ?? 0) + 1);

  /**
   * One installment = one disclosure row, laid out like «تعهدات آینده»:
   *
   *   (۳)  title                                   amount
   *        date · creditor                   [countdown chip] ⌄
   *
   * The number badge carries the state in colour (late / within a week / within
   * a month / later / paid), so the list reads at a glance without a second
   * column of figures. The details — dollar equivalent, remainder of a partial
   * payment, who it is owed to, and the pay actions — open under the row.
   * Rows start collapsed so the schedule remains scannable; actions open on demand.
   */
  const renderRow = (r: (typeof rows)[number]) => {
    const d = daysUntil(r.dueDate);
    const late = !r.fx.isPaid && r.dueDate < today;
    const tone = r.fx.isPaid ? "paid" : late ? "late" : d <= 7 ? "soon" : d <= 30 ? "near" : "later";
    const openByDefault = false;
    // Toman is always the frozen obligation.
    const primary = r.fx.displayToman != null ? formatMoney(r.fx.displayToman, "IRT") : "—";
    const receivable = isReceivable(r.direction);
    const partial = r.status === INSTALLMENT_PARTIAL;
    const total = totalByDebt.get(r.debtId) ?? r.seq;
    const payer = r.paidEntryId ? payerByEntryId.get(r.paidEntryId) : null;
    const tail = payer ? cardTail.get(payer.accountId) : null;
    // A paid installment shows WHEN IT WAS PAID (its due date is a note); a
    // pending one shows the countdown. The countdown phrase is an RTL isolate.
    const paidAt = r.fx.isPaid ? r.fx.paidAt : null;
    const paidOnTime = paidAt != null && paidAt === r.dueDate;
    const linkedCheque = chequeByInstallmentId.get(r.id) ?? null;
    const chequeBankLabel = linkedCheque
      ? linkedCheque.accountBankName || linkedCheque.accountWalletName || linkedCheque.bankName || linkedCheque.accountName || ""
      : "";
    const formHref = linkedCheque
      ? `/new?type=debt_repayment&installmentId=${r.id}&chequeId=${linkedCheque.id}&entryDate=${today}&title=${encodeURIComponent(`پاس شدن چک — ${r.title}`)}`
      : `/new?type=debt_repayment&installmentId=${r.id}&entryDate=${today}&title=${encodeURIComponent(`قسط ${r.seq} — ${r.title}`)}`;

    return (
      <li key={r.id} className="inst-item" data-tone={tone}>
        <details className="inst-row" open={openByDefault}>
          <summary className="inst-line">
            {/* A pending installment leads with its due date as a calendar
                leaf (red on جمعه or an official holiday); a paid one keeps
                the check mark. */}
            {r.fx.isPaid ? (
              <span className="inst-seq num" aria-label={`قسط ${faCount(r.seq)} از ${faCount(total)}`}>
                <Icon name="check" size={14} />
              </span>
            ) : (
              <DateTile iso={r.dueDate} size="sm" className="inst-tile" />
            )}
            <span className="inst-main">
              <span className="inst-title flex items-center gap-2 flex-wrap" title={r.title}>
                <PaymentBrandMark
                  kind={linkedCheque ? "sayad_cheque" : receivable ? "receivable" : "loan"}
                  bankName={chequeBankLabel || null}
                  providerName={r.creditor}
                  title={r.title}
                  size={24}
                />
                <span>{r.title}</span>
                {linkedCheque && (
                  <span className="chq-funding-badge" data-status={linkedCheque.fundingStatus}>
                    چک صیادی · {CHEQUE_FUNDING_STATUS_LABEL[linkedCheque.fundingStatus]}
                  </span>
                )}
              </span>
              <span className="inst-meta">
                {r.fx.isPaid ? (
                  <>
                    <span>{paidAt ? "تاریخ پرداخت" : "سررسید"} · </span>
                    <bdi className="num" dir="ltr">{formatJalaliIso(paidAt ?? r.dueDate)}</bdi>
                    {payer && (
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--text)]">
                        <span>· از</span>
                        <AssetLogo assetType="bank" brandName={payer.bankName} name={payer.bankName} size={15} />
                        <span>{payer.bankName}</span>
                        {tail && <span className="muted num text-[11px]">{tail}</span>}
                      </span>
                    )}
                  </>
                ) : (
                  <span>
                    قسط {faCount(r.seq)} از {faCount(total)}
                  </span>
                )}
                {r.creditor ? ` · ${r.creditor}` : ""}
              </span>
            </span>
            <span className="inst-side">
              <span className="num inst-amount money-nowrap" dir="rtl">
                {primary}
              </span>
              {r.fx.isPaid ? (
                <span className="inst-chip">{receivable ? "دریافت شد" : "پرداخت شد"}</span>
              ) : (
                <span className="inst-chip">{partial ? "بخشی پرداخت شده" : formatDaysUntil(d)}</span>
              )}
            </span>
            <Icon name="chevronDown" size={16} className="inst-caret" />
          </summary>

          <div className="inst-more">
            <dl className="inst-facts">
              <div>
                <dt>شماره</dt>
                <dd className="num">
                  قسط {faCount(r.seq)} از {faCount(total)}
                </dd>
              </div>
              {paidAt ? (
                <>
                  <div>
                    <dt>{receivable ? "تاریخ دریافت" : "تاریخ پرداخت"}</dt>
                    <dd>
                      <bdi className="num" dir="ltr">{formatJalaliIso(paidAt)}</bdi>
                    </dd>
                  </div>
                  <div>
                    <dt>سررسید</dt>
                    <dd>
                      {paidOnTime ? "همان روز سررسید" : <bdi className="num" dir="ltr">{formatJalaliIso(r.dueDate)}</bdi>}
                    </dd>
                  </div>
                  {payer && (
                    <div>
                      <dt>{receivable ? "واریز به حساب" : "پرداخت از حساب"}</dt>
                      <dd className="flex items-center gap-1.5 font-medium">
                        <AssetLogo assetType="bank" brandName={payer.bankName} name={payer.bankName} size={18} />
                        <span>{payer.bankName}</span>
                        {tail && <span className="muted num text-xs">({tail})</span>}
                      </dd>
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <dt>سررسید</dt>
                  <dd>
                    <bdi className="num" dir="ltr">{formatJalaliIso(r.dueDate)}</bdi>
                  </dd>
                </div>
              )}
              {r.creditor && (
                <div>
                  <dt>{receivable ? "بدهکار" : "طلبکار"}</dt>
                  <dd>{r.creditor}</dd>
                </div>
              )}
              {/* A part-settled row states what is LEFT: the contractual figure
                  above is no longer what the user owes. */}
              {partial && (
                <div>
                  <dt>باقی‌مانده</dt>
                  <dd className="num money-nowrap" dir="rtl" style={{ color: "var(--warning)" }}>
                    {formatMoney(r.dueToman, "IRT")}
                  </dd>
                </div>
              )}
            </dl>
            <div className="inst-footer">
              <InstallmentUsdLine fx={r.fx} />
              {r.fx.isPaid && r.paidEntryId && (
                <Link href={`/transactions/receipt?id=${r.paidEntryId}`} className="btn btn-soft !min-h-9 !px-3 !py-1.5 text-[length:var(--fs-xs)]">
                  <Icon name="receipt" size={14} />
                  رسید
                </Link>
              )}

              {!r.fx.isPaid && (
                <div className="inst-actions">
                  <Link href={formHref} className="btn btn-ghost !min-h-9 !px-3 !py-1.5 text-[length:var(--fs-xs)]">
                    باز کردن در فرم
                  </Link>
                  <SettleObligationSheet
                    installmentId={r.id}
                    dueToman={r.dueToman}
                    paidSoFarToman={r.paidSoFarToman}
                    accounts={payAccounts}
                    balances={payBalances}
                    direction={r.direction}
                    label={`قسط ${r.seq} — ${r.title}`}
                    className="inst-settle"
                    buttonClassName="w-full"
                  />
                </div>
              )}

              {unsettledById.has(r.id) && (
                <div className="inst-actions">
                  <RepairPaymentButton item={unsettledById.get(r.id)!} accounts={payAccounts} balances={payBalances} />
                </div>
              )}
            </div>
          </div>
        </details>
      </li>
    );
  };

  return (
    <div className="mx-auto w-full max-w-5xl min-w-0 mny-page">
      <ModuleHeader title="اقساط" tabs={DEBT_TABS} active="/debts/installments" label="بخش‌های تعهدات" actions={<Link href="/debts#new" className="btn btn-primary">
              <Icon name="plus" size={16} />
              افزودن بدهی قسطی
            </Link>} />

      {rows.length > 0 && (
        <section className="mny-stats" style={{ ["--mny-cols" as string]: 5 }} aria-label="خلاصهٔ اقساط">
          <StatCard
            tone="ink"
            className="mny-stat-lead"
            icon="installments"
            label="ماندهٔ اقساط"
            period={`${faCount(pending.length)} قسط پرداخت‌نشده`}
            value={<FormattedMoney value={remainingDisp.primary} />}
            hint={remainingDisp.usdHint ? `معادل فعلی: ${remainingDisp.usdHint}` : undefined}
            bar={<Progress value={rows.length ? (paid.length / rows.length) * 100 : 0} color="#2bd3a8" aria-label="سهم اقساط پرداخت‌شده" />}
          />
          <StatCard
            tone={overdueList.length ? "negative" : "plain"}
            icon="alert"
            label="معوق"
            period={overdueList.length ? "سررسید گذشته" : "همه به‌موقع"}
            value={faCount(overdueList.length)}
          />
          <StatCard
            icon="calendar"
            label={formatDaysWindow(30)}
            period={next30.length ? next30Disp.primary : "قسطی سررسید نمی‌شود"}
            value={faCount(next30.length)}
          />
          <StatCard
            tone={paid.length > 0 ? "positive" : "plain"}
            icon="check-circle"
            label="پرداخت‌شده"
            period={`از ${faCount(rows.length)} قسط`}
            value={faCount(paid.length)}
          />
        </section>
      )}

      <InstallmentViews pendingCount={pending.length} paidCount={paid.length}
        paid={<Section title="اقساط پرداخت‌شده" hint="سوابق پرداخت و مبلغ ثبت‌شده هر قسط">
          {paid.length ? <ul className="inst-list inst-paid-list">{paid.map(renderRow)}</ul> : <div className="card"><EmptyState icon="check-circle" title="هنوز قسطی پرداخت نشده است" body="پس از ثبت پرداخت، رسید هر قسط در این بخش قرار می‌گیرد." /></div>}
        </Section>}
        pending={<div className="space-y-5">
      {insight && (
        <section className="card inst-insight">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="text-[length:var(--fs-xs)] font-semibold">{insightLabel}</h2>
            <div className="text-[length:var(--fs-sm)] font-bold money-nowrap" dir="rtl" style={insightColor ? { color: insightColor } : undefined}>
              {insight.direction === "unchanged" ? (
                insightWord
              ) : (
                <>
                  {formatMoney(insight.amountUsd, "USD")}{" "}
                  <span className="text-[length:var(--fs-xs)] font-semibold">{insightWord}</span>{" "}
                  <span className="text-[length:var(--fs-xs)] font-semibold">{formatPctIsolated(insight.percent, 1)}</span>
                </>
              )}
            </div>
          </div>

          {/* The claim's arithmetic — the frozen Toman balance, each side's
              rate and the dollar figure each produces — one tap away. */}
          <details className="inst-insight-more">
            <summary>
              جزئیات محاسبه
              <Icon name="chevronDown" size={14} className="inst-caret" />
            </summary>
            <dl className="mt-2 space-y-1 border-t pt-2 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:space-y-0" style={{ borderColor: "var(--border)" }}>
              <InsightRow label="مانده اقساط پرداخت‌نشده" value={formatMoney(insight.amountToman, "IRT")} />
              <InsightRow
                label={insight.avgOriginalFxRate ? `با نرخ زمان ثبت · ${formatMoney(insight.avgOriginalFxRate, "IRT")}` : "با نرخ زمان ثبت"}
                value={formatMoney(insight.originalUsd, "USD")}
              />
              <InsightRow
                label={insight.currentFxRate ? `با نرخ روز · ${formatMoney(insight.currentFxRate, "IRT")}` : "با نرخ روز"}
                value={formatMoney(insight.currentUsd, "USD")}
              />
              <InsightRow label="معادلِ قسط‌های داخل این محاسبه" value={`${faCount(insight.count)} قسط`} />
            </dl>
            {insight.missingOriginalCount > 0 && (
              <p className="muted mt-2 text-[length:var(--fs-xs)] leading-5">
                {faCount(insight.missingOriginalCount)} قسط نرخ زمان ثبت ندارد و محاسبه نشده است.
              </p>
            )}
          </details>
        </section>
      )}

      <Section title="زمان‌بندی اقساط">
        {rows.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="installments"
              title="هیچ قسطی برنامه‌ریزی نشده است"
              body="با تعریف بدهی و برنامه بازپرداخت، زمان‌بندی اقساط اینجا نمایش داده می‌شود."
              action={
                <Link href="/debts#new" className="btn btn-primary">
                  افزودن بدهی قسطی
                </Link>
              }
            />
          </div>
        ) : (
          <div className="space-y-4">
            {pending.length === 0 && <div className="card"><EmptyState icon="check-circle" title="همه اقساط پرداخت شده‌اند" body="سوابق را در تب پرداخت‌شده ببینید." /></div>}
            {overdueList.length > 0 && (
              <div className="space-y-2">
                <h3 className="inst-group-title" data-tone="late">
                  <span className="inst-group-dot" aria-hidden="true" />
                  معوق <span className="inst-group-count num">{faCount(overdueList.length)}</span>
                </h3>
                <ul className="inst-list">{overdueList.map(renderRow)}</ul>
              </div>
            )}

            {next30.length > 0 && (
              <div className="space-y-2">
                <h3 className="inst-group-title" data-tone="soon">
                  <span className="inst-group-dot" aria-hidden="true" />
                  سررسیدهای نزدیک <span className="inst-group-count num">{faCount(next30.length)}</span>
                </h3>
                <ul className="inst-list">{next30.map(renderRow)}</ul>
              </div>
            )}

            {laterList.length > 0 && (
              <div className="space-y-2">
                <h3 className="inst-group-title">
                  <span className="inst-group-dot" aria-hidden="true" />
                  اقساط بعدی <span className="inst-group-count num">{faCount(laterList.length)}</span>
                </h3>
                <ul className="inst-list">{laterList.map(renderRow)}</ul>
              </div>
            )}
          </div>
        )}
      </Section>
        </div>} />
    </div>
  );
}
