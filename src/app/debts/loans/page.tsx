import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { ensureAuth } from "@/lib/authGuard";
import { db } from "@/db";
import { accounts, assets, wallets } from "@/db/schema";
import { seedIfEmpty } from "@/db/seed";
import { isRealLoanDebt, listDebts } from "@/features/planning/service";
import { isTomanBankAccount } from "@/features/accounts/classification";
import { listLoanProducts, listLoanProviders } from "@/features/loans/service";
import { EmptyState, Progress, Section } from "@/components/ui/Card";
import StatCard from "@/components/money/StatCard";
import FormattedMoney from "@/components/ui/FormattedMoney";
import { DEBT_TABS } from "@/components/ui/ModuleTabs";
import ModuleHeader from "@/components/money/ModuleHeader";
import ObligationCard from "@/components/debts/ObligationCard";
import LoanCatalogHub from "@/components/debts/LoanCatalogHub";
import { faCount, formatTomanPrimary, sumToman, todayIso } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";

export const dynamic = "force-dynamic";

export const metadata = { title: "وام‌ها و تسهیلات بانکی" };

/**
 * بدهی → وام‌ها
 *
 * Two clearly separated sub-modules:
 *   1. User's registered loans (`listDebts()` — strictly tenant-scoped)
 *   2. Smart Bank Loan Catalog & Economic Comparison (public verified catalog,
 *      showing ONLY `active_verified` products by default)
 */
export default async function LoansPage(props: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id ?? null;
  await seedIfEmpty();
  const params = props?.searchParams ? await props.searchParams : {};

  const [debts, fx, providers, products, userAccountRows] = await Promise.all([
    listDebts(userId ?? undefined),
    getLatestUsdIrtRate(),
    listLoanProviders().catch(() => []),
    listLoanProducts({ onlyActiveVerified: true }).catch(() => []),
    userId
      ? db
          .select({
            id: accounts.id,
            name: accounts.name,
            bankName: accounts.bankName,
            symbol: assets.symbol,
            walletKind: wallets.kind,
          })
          .from(accounts)
          .leftJoin(assets, eq(assets.id, accounts.assetId))
          .leftJoin(wallets, eq(wallets.id, accounts.walletId))
          .where(and(eq(accounts.userId, userId), eq(accounts.type, "asset"), isNull(accounts.deletedAt)))
          .orderBy(asc(accounts.code))
      : Promise.resolve([]),
  ]);

  const bankAccounts = userAccountRows
    .filter((a) => isTomanBankAccount({ symbol: a.symbol, walletKind: a.walletKind }))
    .map((a) => ({ id: a.id, name: a.name, bankName: a.bankName ?? null }));

  const today = todayIso();
  const loans = debts.filter(isRealLoanDebt);
  const active = loans.filter((d) => d.status !== "settled");

  const outDisp = formatTomanPrimary(sumToman(active.map((d) => d.outstandingToman)), fx.rate);
  const prinDisp = formatTomanPrimary(sumToman(loans.map((d) => d.principalToman)), fx.rate);
  const totalPaid = loans.reduce((s, d) => s + d.paidCount, 0);
  const totalInstallments = loans.reduce((s, d) => s + d.totalCount, 0);
  const sorted = [...loans].sort((a, b) => Number(b.outstandingToman ?? 0) - Number(a.outstandingToman ?? 0));

  const initialSubModule = params?.tab === "explore" || params?.tab === "compare" ? "explorer" : "my_loans";

  return (
    <div className="mny-page">
      <ModuleHeader title="وام‌ها و تسهیلات بانکی" tabs={DEBT_TABS} active="/debts/loans" label="بخش‌های تعهدات" />

      <LoanCatalogHub
        myLoansCount={loans.length}
        providers={providers}
        products={products}
        bankAccounts={bankAccounts}
        today={today}
        initialSubModule={initialSubModule}
      >
        {loans.length > 0 && (
          <section className="mny-stats" style={{ ["--mny-cols" as string]: 4 }} aria-label="خلاصهٔ وام‌ها">
            <StatCard
              tone="ink"
              className="mny-stat-lead"
              icon="debts"
              label="ماندهٔ وام‌ها"
              period={`${faCount(active.length)} وام فعال`}
              value={<FormattedMoney value={outDisp.primary} />}
              hint={outDisp.usdHint ? `≈ ${outDisp.usdHint}` : undefined}
            />
            <StatCard
              icon="coins"
              label="اصل تسهیلات"
              value={<FormattedMoney value={prinDisp.primary} />}
              hint={prinDisp.usdHint ? `≈ ${prinDisp.usdHint}` : undefined}
            />
            <StatCard
              tone={totalInstallments > 0 && totalPaid === totalInstallments ? "positive" : "plain"}
              icon="installments"
              label="اقساط پرداخت‌شده"
              value={`${faCount(totalPaid)} از ${faCount(totalInstallments)}`}
              bar={
                totalInstallments > 0 ? (
                  <Progress value={(totalPaid / totalInstallments) * 100} color="var(--positive)" aria-label="سهم اقساط پرداخت‌شده" />
                ) : undefined
              }
            />
          </section>
        )}

        <Section title="وام‌های من" action={<span className="section-count num">{faCount(loans.length)}</span>}>
          {loans.length === 0 ? (
            <div className="card">
              <EmptyState
                icon="card"
                title="وامی ثبت نشده است"
                body="می‌توانید وام فعلی خود را ثبت کنید یا از بخش «مقایسه و تحلیل هوشمند وام‌های بانکی» طرح مناسب را انتخاب کنید."
                action={
                  <Link href="/debts#new" className="btn btn-soft">
                    ثبت در تعهدات
                  </Link>
                }
              />
            </div>
          ) : (
            <ul className="obl-list">
              {sorted.map((d) => (
                <ObligationCard key={d.id} d={d} today={today} rate={fx.rate} />
              ))}
            </ul>
          )}
        </Section>
      </LoanCatalogHub>
    </div>
  );
}
