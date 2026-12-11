import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { debts, installments } from "@/db/schema";
import { seedIfEmpty } from "@/db/seed";
import { getAccountBalances, getTransactions, type TxRow } from "@/features/ledger/queries";
import { getEntryFxSnapshots } from "@/features/ledger/fxSnapshots";
import { listCategoryTree } from "@/features/categories/service";
import { getTagSummary, listTags } from "@/features/tags/service";
import { normalizeTag } from "@/features/tags/normalize";
import Icon from "@/components/ui/Icon";
import MoneyHeader from "@/components/money/MoneyHeader";
import TransactionsView, { type ClientTxRow } from "@/components/transactions/TransactionsView";
import TransactionsBnplButton from "@/components/transactions/TransactionsBnplButton";
import { listBnplCreditLines, listUserTomanBankAccounts } from "@/features/planning/bnplCreditService";
import TxScopeSwitch from "@/components/transactions/TxScopeSwitch";
import { countHistoryRecords } from "@/features/history/service";
import { getLatestUsdIrtRate } from "@/lib/fx";
import { jalaliMonthStartIso, jalaliToIso, toJalali, todayIso } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "تراکنش‌ها" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Rows fetched per view. Hitting it is announced — never a silent cut-off. */
const ROW_LIMIT = 2000;

function dayBefore(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function monthShift(iso: string, months: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export default async function TransactionsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id ?? undefined;
  await seedIfEmpty();
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

  const q = s("q").trim();
  const type = ["income", "expense", "transfer", "buy", "sell", "adjustment", "installment", "opening", "debt", "debt_repayment", "fx"].includes(s("type")) ? s("type") : "";
  const accountId = s("account");
  const categoryId = s("category");
  const tag = normalizeTag(s("tag")) ?? "";
  const review = s("review") === "reviewed" || s("review") === "unreviewed" ? (s("review") as "reviewed" | "unreviewed") : "";
  const sort = ["new", "old", "amount"].includes(s("sort")) ? s("sort") : "new";
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  const rawFrom = isoRe.test(s("from")) ? s("from") : "";
  const rawTo = isoRe.test(s("to")) ? s("to") : "";
  const [normFrom, normTo] = rawFrom && rawTo && rawFrom > rawTo ? [rawTo, rawFrom] : [rawFrom, rawTo];
  const hasCustomDates = Boolean(normFrom || normTo);
  const range = hasCustomDates
    ? "custom"
    : ["tm", "pm", "m1", "m3", "m6", "ytd", "all"].includes(s("range"))
      ? s("range")
      : "all";

  const today = todayIso();
  // «این ماه» / «ماه قبل» / «امسال» follow the Jalali calendar: a month runs
  // ۱ to ۳۰ آبان, a year starts on ۱ فروردین — never on the Gregorian 1st.
  const thisMonth = jalaliMonthStartIso(today);
  const prevMonth = jalaliMonthStartIso(dayBefore(thisMonth));
  const from =
    range === "custom" ? (normFrom || undefined)
    : range === "tm" ? thisMonth
    : range === "pm" ? prevMonth
    : range === "m1" ? monthShift(today, -1)
    : range === "m3" ? monthShift(today, -3)
    : range === "m6" ? monthShift(today, -6)
    : range === "ytd" ? jalaliToIso(toJalali(today).y, 1, 1)
    : undefined;
  const to =
    range === "custom" ? (normTo || undefined)
    : range === "pm" ? dayBefore(thisMonth)
    : undefined;

  const [rows, accounts, fx, categoryTree, tagCounts, tagSummary, historyCount, bnplLines, bnplBankAccounts] = await Promise.all([
    getTransactions({
      limit: ROW_LIMIT,
      q: q || undefined,
      type: type || undefined,
      accountId: accountId || undefined,
      categoryId: categoryId || undefined,
      tag: tag || undefined,
      from,
      to,
      review: (review || undefined) as "reviewed" | "unreviewed" | undefined,
      sort: sort as "new" | "old" | "amount",
      userId,
    }),
    getAccountBalances(userId),
    getLatestUsdIrtRate(),
    listCategoryTree(userId),
    listTags(userId),
    tag ? getTagSummary(tag, userId) : Promise.resolve(null),
    userId ? countHistoryRecords(userId).catch(() => 0) : Promise.resolve(0),
    listBnplCreditLines(userId),
    userId ? listUserTomanBankAccounts(userId) : Promise.resolve([]),
  ]);

  // FX freeze + installment linkage for the detail panel. The ids come from the
  // tenant-scoped query above.
  const ids = rows.map((r) => r.id);
  const [fxBy, linkedRows] = await Promise.all([
    getEntryFxSnapshots(ids),
    ids.length
      ? db
          .select({ entryId: installments.paidEntryId, seq: installments.seq, title: debts.title })
          .from(installments)
          .innerJoin(debts, eq(debts.id, installments.debtId))
          .where(inArray(installments.paidEntryId, ids))
      : Promise.resolve([] as { entryId: string | null; seq: number; title: string }[]),
  ]);
  const linkedBy = new Map(linkedRows.filter((r) => r.entryId).map((r) => [r.entryId as string, r]));

  const clientRows: ClientTxRow[] = rows.map((r: TxRow) => {
    const linked = linkedBy.get(r.id);
    return {
      ...r,
      fx: fxBy.get(r.id) ?? null,
      linkedInstallment: linked ? { title: linked.title, seq: linked.seq } : null,
    };
  });

  // Account filter covers money accounts; the category filter uses the
  // hierarchical expense category tree (parent matches all of its children).
  const accountGroups = [
    {
      label: "حساب‌های پول",
      options: accounts
        .filter((a) => a.type === "asset" && a.assetId)
        .map((a) => ({ id: a.accountId, name: a.name }))
        .slice(0, 40),
    },
  ].filter((g) => g.options.length > 0);

  const categoryGroups = categoryTree.map((p) => ({
    id: p.id,
    name: p.name,
    children: p.children.map((c) => ({ id: c.id, name: c.name })),
  }));

  return (
    <div className="finance-page transactions-page mny-page">
      <MoneyHeader
        title="تراکنش‌ها"
        active="/transactions"
        actions={
          <>
            <Link href="/periodic-reports" className="btn btn-ghost" title="گزارش‌های دوره‌ای" aria-label="گزارش‌های دوره‌ای">
              <Icon name="download" size={16} />
              <span className="mny-hide-phone">گزارش‌های دوره‌ای</span>
            </Link>
            <Link href="/transactions/import" className="btn btn-ghost" title="اتصال پیامک" aria-label="اتصال پیامک">
              <Icon name="import" size={16} />
              <span className="mny-hide-phone">اتصال پیامک</span>
            </Link>
            <TransactionsBnplButton
              today={today}
              creditLines={bnplLines}
              bankAccounts={bnplBankAccounts.map((a) => ({ id: a.id, name: a.name, bankName: a.bankName }))}
              categories={categoryTree.flatMap((g) => g.children.map((c) => ({ id: c.id, name: c.name, groupName: g.name })))}
            />
            <Link href="/new" className="btn btn-primary">
              <Icon name="plus" size={16} />
              ثبت تراکنش
            </Link>
          </>
        }
      />
      <TxScopeSwitch active="live" historyCount={historyCount} />
      <TransactionsView
        rows={clientRows}
        accountGroups={accountGroups}
        categoryGroups={categoryGroups}
        rate={String(fx.rate ?? "")}
        tags={tagCounts}
        tagSummary={tagSummary}
        filters={{ q, type, accountId, categoryId, tag, review, range, from: normFrom, to: normTo, sort }}
        truncated={rows.length >= ROW_LIMIT}
      />
    </div>
  );
}
