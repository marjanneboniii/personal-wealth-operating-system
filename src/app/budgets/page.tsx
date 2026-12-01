import { asc, sql } from "drizzle-orm";
import { ensureAuth } from "@/lib/authGuard";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { seedIfEmpty } from "@/db/seed";
import { listBudgets } from "@/features/planning/service";
import { getLiquidityOverview, listFundingFlows } from "@/features/liquidity/service";
import { listTags } from "@/features/tags/service";
import { PageHeader } from "@/components/ui/Card";
import BudgetsView from "@/components/planning/BudgetsView";
import { AddBudgetButton } from "@/components/planning/AddPlanningSheet";
import { todayIso } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";

export const dynamic = "force-dynamic";

export const metadata = { title: "بودجه‌ها" };

/**
 * بودجه‌ها — مدیریت هزینه‌های برنامه‌ریزی‌شده، خریدهای فوری/ازقلم‌افتاده و چرخه تأمین نقدینگی.
 * Every ceiling is contractual Toman and never moves with FX.
 */
export default async function BudgetsPage() {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id;
  await seedIfEmpty();

  const fx = await getLatestUsdIrtRate();
  const [budgets, expenseAccounts, tagCounts, liquidity, flows] = await Promise.all([
    listBudgets(userId),
    db
      .select({ id: accounts.id, code: accounts.code, name: accounts.name })
      .from(accounts)
      .where(sql`${accounts.type} = 'expense' and ${accounts.deletedAt} is null`)
      .orderBy(asc(accounts.code)),
    listTags(userId).catch(() => []),
    getLiquidityOverview(userId, fx.rate),
    listFundingFlows(userId),
  ]);
  const tags = tagCounts.map((t) => t.tag);

  const addButton = (
    <AddBudgetButton
      accounts={expenseAccounts}
      tags={tags}
      today={todayIso()}
      rate={fx.rate}
      rateDate={fx.effectiveDate}
      rateSource={fx.source}
    />
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="بودجه و تأمین نقدینگی"
        subtitle="مدیریت سقف هزینه‌ها، خریدهای فوری یا ازقلم‌افتاده و تأمین وجه از استیبل‌کوین به بانک"
        action={addButton}
      />

      <BudgetsView
        budgets={budgets}
        today={todayIso()}
        liquidity={liquidity}
        flows={flows}
      />
    </div>
  );
}
