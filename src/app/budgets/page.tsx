import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import { ensureAuth } from "@/lib/authGuard";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { seedIfEmpty } from "@/db/seed";
import { listBudgets } from "@/features/planning/service";
import { getLiquidityOverview, listFundingFlows } from "@/features/liquidity/service";
import {
  getBudgetObligationsOverview,
  listExistingLoansForFunding,
  listPurchaseCases,
} from "@/features/budgets/purchaseCaseService";
import { listTags } from "@/features/tags/service";
import { PageHeader } from "@/components/ui/Card";
import BudgetsView from "@/components/planning/BudgetsView";
import { AddBudgetButton } from "@/components/planning/AddPlanningSheet";
import { todayIso } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";

export const dynamic = "force-dynamic";

export const metadata = { title: "بودجه‌ها" };

/**
 * بودجه‌ها — مدیریت هزینه‌های برنامه‌ریزی‌شده، موجودی آزاد، خرید نقدی/اقساطی، چک صیادی و تقویم تعهدات.
 * Every ceiling is contractual Toman and never moves with FX.
 */
export default async function BudgetsPage() {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id;
  await seedIfEmpty();

  const today = todayIso();
  const fx = await getLatestUsdIrtRate();
  const [budgets, rawExpenseAccounts, tagCounts, liquidity, flows, purchaseCases, existingLoans] = await Promise.all([
    listBudgets(userId),
    db
      .select({ id: accounts.id, code: accounts.code, name: accounts.name, userId: accounts.userId })
      .from(accounts)
      .where(
        and(
          eq(accounts.type, "expense"),
          isNull(accounts.deletedAt),
          sql`${accounts.code} <> '5000'`,
          userId ? or(eq(accounts.userId, userId), isNull(accounts.userId)) : isNull(accounts.userId),
        ),
      )
      .orderBy(asc(accounts.code)),
    listTags(userId).catch(() => []),
    getLiquidityOverview(userId, fx.rate),
    listFundingFlows(userId),
    listPurchaseCases(userId),
    listExistingLoansForFunding(userId),
  ]);

  const obligations = await getBudgetObligationsOverview(userId, liquidity.totalBankToman, today);

  // Deduplicate by account name (preferring the user's own account over shared global rows)
  const dedupedMap = new Map<string, { id: string; code: string; name: string; owned: boolean }>();
  for (const a of rawExpenseAccounts) {
    const key = a.name.trim();
    const owned = !!userId && a.userId === userId;
    const prev = dedupedMap.get(key);
    if (!prev || (owned && !prev.owned)) {
      dedupedMap.set(key, { id: a.id, code: a.code, name: a.name, owned });
    }
  }
  const expenseAccounts = Array.from(dedupedMap.values()).map(({ id, code, name }) => ({ id, code, name }));
  const tags = tagCounts.map((t) => t.tag);

  const addButton = (
    <AddBudgetButton
      accounts={expenseAccounts}
      tags={tags}
      today={today}
      rate={fx.rate}
      rateDate={fx.effectiveDate}
      rateSource={fx.source}
    />
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="بودجه و تأمین نقدینگی"
        subtitle="مدیریت سقف هزینه‌ها، موجودی آزاد، خرید نقدی و اقساطی، چک صیادی و تقویم تعهدات"
        action={addButton}
      />

      <BudgetsView
        budgets={budgets}
        today={today}
        liquidity={liquidity}
        flows={flows}
        purchaseCases={purchaseCases}
        existingLoans={existingLoans}
        obligations={obligations}
      />
    </div>
  );
}
