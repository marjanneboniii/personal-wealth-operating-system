import Link from "next/link";
import { and, asc, eq, inArray, isNull, notInArray, or } from "drizzle-orm";
import { ensureAuth } from "@/lib/authGuard";
import { db } from "@/db";
import { accounts, assets, wallets } from "@/db/schema";
import { getAccountBalances } from "@/features/ledger/queries";
import {
  listCheques,
  listRecentFundingCandidateEntries,
} from "@/features/cheques/service";
import { getLiquidityOverview } from "@/features/liquidity/service";
import { listEvents, upcomingInstallments } from "@/features/planning/service";
import { EmptyState, PageHeader } from "@/components/ui/Card";
import DisclosurePanel from "@/components/ui/DisclosurePanel";
import Icon from "@/components/ui/Icon";
import { DEBT_TABS } from "@/components/ui/ModuleTabs";
import ModuleHeader from "@/components/money/ModuleHeader";
import ChequeForm from "@/components/debts/ChequeForm";
import ChequeWorkspace from "@/components/debts/ChequeWorkspace";
import { faCount, formatJalaliIso, todayIso } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "دفتر چک" };

export default async function ChequesPage() {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id;
  const today = todayIso();

  if (!userId) {
    return (
      <div className="space-y-5">
        <PageHeader title="دفتر چک" />
        <div className="card">
          <EmptyState
            icon="lock"
            title="برای دفتر چک وارد شوید"
            body="چک‌ها برای هر کاربر جداگانه نگه‌داری می‌شوند."
          />
        </div>
      </div>
    );
  }

  const [rows, moneyAccounts, insts, eventRows, balanceRows, liquidity, candidateEntries] =
    await Promise.all([
      listCheques(userId),
      db
        .select({
          id: accounts.id,
          name: accounts.name,
          symbol: assets.symbol,
          walletName: wallets.name,
          walletKind: wallets.kind,
        })
        .from(accounts)
        .innerJoin(assets, eq(assets.id, accounts.assetId))
        .leftJoin(wallets, eq(wallets.id, accounts.walletId))
        .where(
          and(
            eq(accounts.userId, userId),
            eq(accounts.type, "asset"),
            isNull(accounts.deletedAt),
            inArray(assets.symbol, ["IRT", "IRR"]),
            or(isNull(wallets.kind), notInArray(wallets.kind, ["exchange", "broker"])),
          ),
        )
        .orderBy(asc(accounts.code)),
      upcomingInstallments(60, userId),
      listEvents(userId).catch(() => []),
      getAccountBalances(userId).catch(() => []),
      getLiquidityOverview(userId),
      listRecentFundingCandidateEntries(userId).catch(() => ({ sales: [], transfers: [] })),
    ]);

  const balances = Object.fromEntries(balanceRows.map((b) => [b.accountId, b.quantity]));

  const linked = new Set(
    rows.filter((r) => r.status === "pending" && r.installmentId).map((r) => r.installmentId),
  );
  const installmentOptions = insts
    .filter((i) => i.direction === "payable" && !linked.has(i.id))
    .map((i) => ({
      id: i.id,
      label: `قسط ${faCount(i.seq)} «${i.debtTitle}» — ${formatJalaliIso(i.dueDate)}`,
      debtTitle: i.debtTitle,
      seq: i.seq,
      amountToman: i.dueToman,
      dueDate: i.dueDate,
    }));

  return (
    <div className="mny-page">
      <ModuleHeader
        title="دفتر چک"
        tabs={DEBT_TABS}
        active="/debts/cheques"
        label="بخش‌های تعهدات"
        actions={
          <Link href="#new" className="btn btn-primary">
            <Icon name="plus" size={16} />
            ثبت چک
          </Link>
        }
      />

      <DisclosurePanel anchor="new" label="ثبت چک تکی" sheet>
        <ChequeForm
          accounts={moneyAccounts}
          balances={balances}
          installments={installmentOptions}
          events={eventRows
            .filter((e) => e.status === "planned")
            .map((e) => ({ id: e.id, name: e.name, date: e.eventDate }))}
          today={today}
        />
      </DisclosurePanel>

      <ChequeWorkspace
        rows={rows}
        today={today}
        liquidity={liquidity}
        accountBalances={balances}
        candidateEntries={candidateEntries}
      />
    </div>
  );
}
