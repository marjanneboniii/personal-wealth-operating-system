import { displayAccountName } from "@/lib/assetDisplay";
import { and, eq, sql } from "drizzle-orm";
import { containsPattern, normalizedColumn } from "@/lib/searchText";
import { db } from "@/db";
import { accounts, journalEntries, postings } from "@/db/schema";
import { D, Decimal } from "@/domain/decimal";
import type { AccountType } from "@/domain/accounting";
import { recentJalaliMonths } from "@/lib/format";
import {
  entryReferencesInactiveRwa,
  isInactiveOrOrphanedRwaAsset,
  isOrphanedRwaAsset,
  isOrphanedRwaAssetWithClass,
} from "@/features/rwa/orphanFilter";
import { isMultiTenantCached, readTenantState } from "@/lib/tenantState";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { FEE_EXPENSE_CODE, REALIZED_PNL_CODE } from "@/features/accounts/systemAccounts";
import { getLatestUsdIrtRateForUser } from "@/lib/fx";

/**
 * Investment results and trading costs are not the month's income or spending.
 * The realized result of a sale (4100) and the fee of a buy, sell or swap (5040
 * on a buy/sell/fx entry) stay in the ledger and in every transaction's own
 * detail — the user still sees exactly what left the account — but monthly
 * income, spending, cash flow, savings and tags leave them out: they belong to
 * «سود و زیان سرمایه‌گذاری». A transfer's bank or network fee is still spending.
 * `acct` / `entryType` are the SQL aliases of the account row and entry type.
 */
export function isInvestmentResultLeg(acct: string, entryType: string) {
  const a = sql.raw(acct);
  const t = sql.raw(entryType);
  return sql`(${a}.code = ${REALIZED_PNL_CODE} or (${a}.code = ${FEE_EXPENSE_CODE} and ${t} in ('buy', 'sell', 'fx')))`;
}

/**
 * Planned / capital budget purchases (linked to a purchase case or liquidity
 * funding flow) are real expenses in the ledger (reducing Net Worth), but in
 * Cash Flow & Monthly Reports they are shown separately from recurring living
 * expenses so one-off asset-funded purchases do not distort monthly savings.
 */
export function isBudgetPlannedPurchaseEntry(entryIdExpr: ReturnType<typeof sql>) {
  return sql`(
    exists (select 1 from budget_funding_sources bfs where bfs.entry_id = ${entryIdExpr} and bfs.status not in ('cancelled', 'reversed'))
    or exists (select 1 from liquidity_funding_flows lff where lff.expense_entry_id = ${entryIdExpr} and lff.status <> 'cancelled')
  )`;
}

async function rows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  const res = await db.execute(query);
  // Normalize display labels only, including nested ledger lines. Quantities,
  // values, IDs and stored names are never rewritten.
  return res.rows.map((raw) => {
    const row = { ...raw } as Record<string, unknown>;
    for (const key of ["name", "assetName", "walletName", "accountName", "description", "flow", "account"]) {
      if (typeof row[key] === "string") row[key] = displayAccountName(row[key] as string);
    }
    if (Array.isArray(row.lines)) row.lines = row.lines.map((line) => ({ ...line, account: displayAccountName(line.account ?? "") }));
    return row as T;
  });
}

/**
 * Resolve the tenant identity for a read: explicit caller id → authenticated
 * session → single-user legacy fallback (undefined = global view, only safe
 * while the database holds at most one identity).
 *
 * Exported so every read service in the cash-flow / reporting family shares
 * the EXACT same tenant resolution, always paired with the fail-closed
 * `hasMultipleUsers()` guard.
 */
export async function resolveQueryUserId(explicitUserId?: string): Promise<string | undefined> {
  if (explicitUserId) return explicitUserId;
  try {
    const { getCurrentUser } = await import("@/lib/auth");
    const user = await getCurrentUser();
    if (user?.id) return user.id;
  } catch (e: any) {
    if (e?.message?.includes("Authentication/Database error")) {
      throw e;
    }
    // Other errors: treat as unauthenticated (fallback below)
  }

  // Fallback for standalone unit test environments without web session cookies
  // Single-user legacy mode: return undefined (global view) so that existing
  // null-owned legacy rows remain visible until migrated. This keeps the
  // accounting preservation guarantee (netWorth 1456) while multi-user
  // isolation is enforced via explicit userId or authenticated session.
  //
  // The probe is served from the shared tenant-state cache (60 s TTL) so a
  // request that fans out across many read services asks the database once
  // per window instead of once per query.
  try {
    await readTenantState();
  } catch (e: any) {
    // DB error in isolation check -> fail-closed DENY
    if (e?.message?.includes("Authentication/Database error")) throw e;
    throw new Error("Authentication/Database error: Access denied");
  }
  return undefined;
}

/**
 * True when the database holds more than one identity (real multi-tenant
 * deployment). Used only to keep tenant-scoped reads fail-closed; it never
 * influences ledger, FIFO or valuation logic.
 *
 * Exported so other read services (analytics, planning) apply the SAME
 * fail-closed rule: in a multi-tenant database an unresolved identity must
 * never degrade to a global (tenant-blending) read.
 *
 * The probe is served from a short-lived (60 s) in-process cache shared by
 * every read service, so a single page request no longer fires
 * `SELECT ... FROM users LIMIT 2` once per ledger query. Registration /
 * setup / restore invalidate the cache on write, so a single→multi-tenant
 * transition is visible immediately and can never widen a legacy global
 * read window.
 */
export async function hasMultipleUsers(): Promise<boolean> {
  // Under Supabase Auth an unresolved identity is never the legacy owner:
  // every caller of this guard must fail closed.
  if (hasSupabaseConfig()) return true;
  try {
    return await isMultiTenantCached();
  } catch {
    // Unknown state -> assume multi-tenant and stay fail-closed.
    return true;
  }
}

export type AccountBalance = {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  isActive?:boolean;
  assetId: string | null;
  symbol: string | null;
  assetName: string | null;
  assetDecimals: number;
  walletName: string | null;
  /** `wallets.kind` (bank | cash | exchange | hot | cold | fund) — classification input. */
  walletKind: string | null;
  className: string | null;
  classColor: string | null;
  /** `asset_classes.code` — the stable classification key (cash/stable/crypto/…). */
  classCode: string | null;
  quantity: string;
  baseValue: string;
};

/**
 * Balances are ALWAYS derived from the immutable ledger — never stored.
 *
 * TENANT ISOLATION (audit F-04): a POSTING is owned by the tenant indirectly,
 * through its journal entry. `accounts` is filtered to the tenant (own rows +
 * the whitelisted shared chart rows), but the aggregate MUST also be filtered
 * through `journal_entries.user_id`, otherwise the posted balance of a SHARED
 * account (1000 cash, 1600 real estate, 4100 P&L, 5040 fees, …) would show
 * every tenant's money. `getHoldings()` already applied this rule; this was
 * the one read path that did not.
 */
/**
 * How the user usually records an expense, read from their last posted
 * expenses: the categories they reach for most (ties → most recent first) and
 * the account that paid the latest one. Presentation hints only — the expense
 * form uses them to pre-select, and the user can always change the choice.
 */
export async function getExpenseHabits(
  userId?: string,
  limit = 8,
): Promise<{ categoryIds: string[]; lastAccountId: string | null }> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: without a resolved identity there are no personal habits.
  if (!u) return { categoryIds: [], lastAccountId: null };
  const recent = await rows<{ categoryId: string | null; accountId: string }>(sql`
    select je.category_id as "categoryId", p.account_id as "accountId"
    from journal_entries je
      join postings p on p.entry_id = je.id and p.quantity < 0
      join accounts a on a.id = p.account_id and a.type = 'asset'
    where je.user_id = ${u} and je.type = 'expense' and je.status = 'posted'
    order by je.entry_date desc, je.created_at desc
    limit 120
  `);
  const score = new Map<string, number>();
  for (const r of recent) if (r.categoryId) score.set(r.categoryId, (score.get(r.categoryId) ?? 0) + 1);
  // Map keeps first-seen (most recent) order, so a stable sort breaks ties by recency.
  const categoryIds = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
  return { categoryIds, lastAccountId: recent[0]?.accountId ?? null };
}

export async function getAccountBalances(userId?: string): Promise<AccountBalance[]> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: in a multi-tenant database an unresolved identity must not
  // read every tenant's balances.
  if (!u && (await hasMultipleUsers())) return [];
  const entryTenantScope = u ? sql`and (je.user_id = ${u} or je.user_id is null)` : sql``;
  return rows<AccountBalance>(sql`
    select a.id            as "accountId",
           a.code          as "code",
           a.name          as "name",
           a.type          as "type",
           a.is_active     as "isActive",
           ast.id          as "assetId",
           ast.symbol      as "symbol",
           ast.name        as "assetName",
           coalesce(ast.decimals, 2) as "assetDecimals",
           w.name          as "walletName",
           w.kind          as "walletKind",
           ac.name         as "className",
           ac.color        as "classColor",
           ac.code         as "classCode",
           coalesce(sum(case when je.status = 'posted' then p.quantity else 0 end), 0)::text  as "quantity",
           coalesce(sum(case when je.status = 'posted' then p.base_value else 0 end), 0)::text as "baseValue"
    from accounts a
      left join postings p on p.account_id = a.id
        -- Presentation only: omit postings of entries that reference a
        -- deleted or orphaned real-estate asset. Ledger rows stay intact.
        and not ${entryReferencesInactiveRwa(sql`p.entry_id`)}
      left join journal_entries je on je.id = p.entry_id ${entryTenantScope}
      left join assets ast on ast.id = coalesce(p.asset_id, a.asset_id)
      left join wallets w on w.id = a.wallet_id
      left join asset_classes ac on ac.id = ast.class_id
    where a.deleted_at is null
      and (ast.id is null or ast.deleted_at is null) ${u ? sql`and (a.user_id = ${u} or (a.user_id is null and a.code in ('1000','1300','1400','1600','1610','1620','2000','3000','3010','3015','3200','4000','4010','4100','4900','5000','5010','5020','5030','5040','5050','5900','5960')))` : sql``}
    group by a.id, a.code, a.name, a.type, a.is_active, ast.id, ast.symbol, ast.name, ast.decimals, w.name, w.kind, ac.name, ac.color, ac.code
    order by a.code
  `);
}

/**
 * LIFETIME income / expense totals for the reporting KPI strip — derived from
 * ENTRIES, never from account balances.
 *
 * WHY THIS EXISTS (audit F-1, 2026-09-07): «کل هزینهٔ ثبت‌شده» and «نرخ
 * پس‌انداز» on /reports were sums of `getAccountBalances()` rows filtered by
 * account TYPE. That is sound for every leg except one: when a debt has no
 * ledger liability account, the contra leg of a repayment lands on an
 * EXPENSE-typed account (5960 «پرداخت اقساط», and 5900 «هزینه متفرقه» before
 * that bucket existed), so every installment payment inflated total expense and
 * pushed the savings rate down — while every other report in the same app
 * (getCashflow, getFlowByAccount, getFlowByCategory, getNetSavingsBetween)
 * insists a repayment is not an expense. Two definitions of "expense" existed.
 *
 * These totals apply the app's existing rule (`je.type not in
 * ('debt_repayment')`) so the KPI strip and the cash-flow page agree. What is
 * excluded is not hidden: it comes back as `repayments` (plus the frozen
 * contractual Toman behind it) for the report to DISCLOSE under
 * «بدهی و بازپرداخت», and it is removed from the expense side only — never
 * re-added to income.
 *
 * Deliberately NOT a filter inside `getAccountBalances`: /accounts must keep
 * showing the bucket's real balance, and `adjustment` / `opening` legs on
 * expense accounts must keep counting exactly as they did before.
 */
export async function getExpenseIncomeTotals(
  userId?: string,
): Promise<{
  /** USD base value — household operating expenses, repayments & planned budget purchases excluded. */
  expense: string;
  /** USD base value — income. */
  income: string;
  /** USD base value — the repayment legs excluded from `expense`. */
  repayments: string;
  /** How many `debt_repayment` entries were excluded. */
  repaymentEntries: number;
  /** FROZEN contractual Toman of the installment those entries settled. */
  repaymentsToman: string;
  /** How many excluded entries carry that frozen Toman. */
  repaymentsTomanEntries: number;
  /** USD base value — planned/capital budget purchases separated from operating expenses. */
  plannedPurchases: string;
  plannedPurchaseEntries: number;
  plannedPurchasesToman: string;
  plannedPurchasesTomanEntries: number;
}> {
  const zero = {
    expense: "0",
    income: "0",
    repayments: "0",
    repaymentEntries: 0,
    repaymentsToman: "0",
    repaymentsTomanEntries: 0,
    plannedPurchases: "0",
    plannedPurchaseEntries: 0,
    plannedPurchasesToman: "0",
    plannedPurchasesTomanEntries: 0,
  };
  const u = await resolveQueryUserId(userId);
  // Fail-closed: an unresolved identity in a multi-tenant database reads nothing.
  if (!u && (await hasMultipleUsers())) return zero;
  const [row] = await rows<Record<string, string | number | null>>(sql`
    with legs as (
      select je.id as entry_id,
             a.type as acc_type,
             je.type as entry_type,
             ${isBudgetPlannedPurchaseEntry(sql`je.id`)} as is_planned_purchase,
             p.base_value as val
      from postings p
        join journal_entries je on je.id = p.entry_id
        join accounts a on a.id = p.account_id
      where je.status = 'posted'
        and a.deleted_at is null
        and a.type in ('expense','income')
        and not ${isInvestmentResultLeg("a", "je.type")}
        and not ${entryReferencesInactiveRwa(sql`p.entry_id`)}
        and not exists (
          select 1 from assets ast
           where ast.id = coalesce(p.asset_id, a.asset_id) and ast.deleted_at is not null
        )
        ${u ? sql`and (je.user_id = ${u} or je.user_id is null)` : sql``}
    ),
    flow as (
      select coalesce(sum(case when acc_type = 'expense' and entry_type not in ('debt_repayment') and not is_planned_purchase then val else 0 end), 0)::text as "expense",
             coalesce(sum(case when acc_type = 'income'  and entry_type not in ('debt_repayment') then -val else 0 end), 0)::text as "income"
      from legs
    ),
    repay as (
      select coalesce(sum(l.total), 0)::text as "repayments",
             count(*)::int as "repaymentEntries",
             coalesce(sum(i.paid_toman), 0)::text as "repaymentsToman",
             count(*) filter (where i.paid_toman is not null)::int as "repaymentsTomanEntries"
      from (
        select entry_id, sum(val) as total
        from legs
        where acc_type = 'expense' and entry_type = 'debt_repayment'
        group by entry_id
      ) l
      left join installments i on i.paid_entry_id = l.entry_id
    ),
    planned as (
      select coalesce(sum(l.total), 0)::text as "plannedPurchases",
             count(*)::int as "plannedPurchaseEntries",
             coalesce(sum(case when s.usd_amount::numeric > 0 then round(s.irt_amount::numeric * l.total / s.usd_amount::numeric) end), 0)::text as "plannedPurchasesToman",
             count(*) filter (where s.usd_amount::numeric > 0 and s.irt_amount is not null)::int as "plannedPurchasesTomanEntries"
      from (
        select entry_id, sum(val) as total
        from legs
        where acc_type = 'expense' and entry_type not in ('debt_repayment') and is_planned_purchase
        group by entry_id
      ) l
      left join entry_fx_snapshots s on s.entry_id = l.entry_id
    )
    select flow."expense", flow."income", repay."repayments", repay."repaymentEntries",
           repay."repaymentsToman", repay."repaymentsTomanEntries",
           planned."plannedPurchases", planned."plannedPurchaseEntries",
           planned."plannedPurchasesToman", planned."plannedPurchasesTomanEntries"
    from flow, repay, planned
  `);
  if (!row) return zero;
  return {
    expense: String(row.expense ?? "0"),
    income: String(row.income ?? "0"),
    repayments: String(row.repayments ?? "0"),
    repaymentEntries: Number(row.repaymentEntries ?? 0),
    repaymentsToman: String(row.repaymentsToman ?? "0"),
    repaymentsTomanEntries: Number(row.repaymentsTomanEntries ?? 0),
    plannedPurchases: String(row.plannedPurchases ?? "0"),
    plannedPurchaseEntries: Number(row.plannedPurchaseEntries ?? 0),
    plannedPurchasesToman: String(row.plannedPurchasesToman ?? "0"),
    plannedPurchasesTomanEntries: Number(row.plannedPurchasesTomanEntries ?? 0),
  };
}

export type Holding = {
  assetId: string;
  symbol: string;
  name: string;
  decimals: number;
  className: string;
  classColor: string;
  quantity: string;
  costBase: string;
  price: string | null;
};

/** Portfolio holdings: quantity from ledger, price from latest price row. */
export async function getHoldings(userId?: string): Promise<Holding[]> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never blend tenants' holdings.
  if (!u && (await hasMultipleUsers())) return [];
  return rows<Holding>(sql`
    with latest as (
      select distinct on (asset_id) asset_id, price_base
      from prices order by asset_id, as_of desc
    )
    select ast.id as "assetId",
           ast.symbol as "symbol",
           ast.name as "name",
           ast.decimals as "decimals",
           ac.name as "className",
           ac.color as "classColor",
           coalesce(sum(case when je.status = 'posted' then p.quantity else 0 end), 0)::text as "quantity",
           coalesce(sum(case when je.status = 'posted' then p.base_value else 0 end), 0)::text as "costBase",
           l.price_base::text as "price"
    from assets ast
      join asset_classes ac on ac.id = ast.class_id
      left join postings p on p.asset_id = ast.id
      left join journal_entries je on je.id = p.entry_id ${u ? sql`and je.user_id = ${u}` : sql``}
      left join accounts a on a.id = p.account_id and a.type = 'asset' ${u ? sql`and a.user_id = ${u}` : sql``}
      left join latest l on l.asset_id = ast.id
    where ast.deleted_at is null
      -- A legacy property-only delete leaves an active RWA asset behind.
      -- Treat that identity-less property asset as inactive in read models;
      -- do not alter its immutable journal history.
      and not ${isOrphanedRwaAssetWithClass("ast", "ac")}
      and (a.type = 'asset' or p.id is null) ${u ? sql`and (a.user_id = ${u} or p.id is null)` : sql``}
    group by ast.id, ast.symbol, ast.name, ast.decimals, ac.name, ac.color, l.price_base
    order by ast.symbol
  `);
}

export type NetWorth = {
  totalAssets: string;
  totalLiabilities: string;
  netWorth: string;
  byClass: { className: string; color: string; value: string; share: string }[];
  liquid: string;
};

export async function getNetWorth(userId?: string): Promise<NetWorth> {
  const holdings = await getHoldings(userId);
  const balances = await getAccountBalances(userId);

  let assetsTotal = Decimal.zero();
  const byClass = new Map<string, { color: string; value: Decimal }>();
  let liquid = Decimal.zero();

  for (const h of holdings) {
    const qty = D(h.quantity);
    if (qty.isZero()) continue;
    const value = h.price ? qty.mul(h.price) : D(h.costBase);
    assetsTotal = assetsTotal.add(value);
    const cur = byClass.get(h.className) ?? { color: h.classColor, value: Decimal.zero() };
    cur.value = cur.value.add(value);
    byClass.set(h.className, cur);
    if (["نقد و بانک", "استیبل‌کوین"].includes(h.className)) liquid = liquid.add(value);
  }

  const liabilities = balances
    .filter((b) => b.type === "liability")
    .reduce((acc, b) => acc.add(D(b.baseValue).neg()), Decimal.zero());

  return {
    totalAssets: assetsTotal.toString(),
    totalLiabilities: liabilities.toString(),
    netWorth: assetsTotal.sub(liabilities).toString(),
    liquid: liquid.toString(),
    byClass: [...byClass.entries()]
      .map(([className, v]) => ({
        className,
        color: v.color,
        value: v.value.toString(),
        share: assetsTotal.isZero() ? "0" : v.value.div(assetsTotal).mul(100).toString(),
      }))
      .sort((a, b) => Number(b.value) - Number(a.value)),
  };
}

export type LedgerRow = {
  id: string;
  entryDate: string;
  type: string;
  description: string;
  status: string;
  source: string;
  /** leaf category id (expense classification, reporting only) */
  categoryId?: string | null;
  /** leaf category code, e.g. "FOD_GROCERY" */
  categoryCode?: string | null;
  /** leaf category name, e.g. "سوخت خودرو" */
  categoryName?: string | null;
  /** parent (top-level) category code, e.g. "TRN" */
  categoryParentCode?: string | null;
  /** parent (top-level) category name, e.g. "خودرو و حمل‌ونقل" */
  categoryParentName?: string | null;
  /** true when the category is depreciation/reserve (no cash outflow) */
  categoryNonCash?: boolean;
  /**
   * Frozen Toman from entry_fx_snapshots (display-only, never accounting).
   * Used by the Human Finance Layer so a dynamic Toman equivalent is never
   * re-derived from the current FX rate when a commit-time freeze exists.
   */
  fxIrtAmount?: string | null;
  /**
   * Frozen historical purchase Toman for a real-estate opening entry
   * (display-only). A prior-period acquisition is booked in USD; the
   * contractual Toman purchase price lives on real_estate_properties and
   * must be surfaced instead of today's USD→IRT conversion.
   */
  realEstatePurchaseToman?: string | null;
  lines: { account: string; accountType: string; symbol: string; quantity: string; baseValue: string; decimals: number; memo: string | null }[];
};

export async function getLedger(limit = 60, userId?: string): Promise<LedgerRow[]> {
  const safeLimit = Math.min(Math.max(1, limit), 500);
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never blend tenants' ledger entries.
  if (!u && (await hasMultipleUsers())) return [];
  return rows<LedgerRow>(sql`
    select je.id,
           je.entry_date::text as "entryDate",
           je.type, je.description, je.status, je.source,
           coalesce(json_agg(json_build_object(
             'account', a.name,
             'accountType', a.type,
             'symbol', ast.symbol,
             'decimals', ast.decimals,
             'quantity', p.quantity::text,
             'baseValue', p.base_value::text,
             'memo', p.memo
           ) order by p.base_value desc) filter (where p.id is not null), '[]') as lines
    from journal_entries je
      left join postings p on p.entry_id = je.id
      left join accounts a on a.id = p.account_id
      left join assets ast on ast.id = p.asset_id
    where 1=1 ${u ? sql`and je.user_id = ${u}` : sql``}
      and not ${entryReferencesInactiveRwa(sql`je.id`)}
    group by je.id
    order by je.entry_date desc, je.created_at desc
    limit ${safeLimit}
  `);
}

/** Fetch a single ledger entry by id (asset ↔ ledger navigation, e.g. ?entry=ID). */
export async function getLedgerById(entryId: string, userId?: string): Promise<LedgerRow | null> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never return another tenant's entry.
  if (!u && (await hasMultipleUsers())) return null;
  const result = await rows<LedgerRow>(sql`
    select je.id,
           je.entry_date::text as "entryDate",
           je.type, je.description, je.status, je.source,
           coalesce(json_agg(json_build_object(
             'account', a.name,
             'accountType', a.type,
             'symbol', ast.symbol,
             'decimals', ast.decimals,
             'quantity', p.quantity::text,
             'baseValue', p.base_value::text,
             'memo', p.memo
           ) order by p.base_value desc) filter (where p.id is not null), '[]') as lines
    from journal_entries je
      left join postings p on p.entry_id = je.id
      left join accounts a on a.id = p.account_id
      left join assets ast on ast.id = p.asset_id
    where je.id = ${entryId} ${u ? sql`and je.user_id = ${u}` : sql``}
      and not ${entryReferencesInactiveRwa(sql`je.id`)}
    group by je.id
    limit 1
  `);
  return result[0] ?? null;
}

export type LotRow = {
  id: string;
  assetId: string;
  symbol: string;
  openedAt: string;
  qtyRemaining: string;
  unitCostBase: string;
};

export async function getOpenLots(assetId?: string, userId?: string): Promise<LotRow[]> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never expose another tenant's FIFO lots.
  if (!u && (await hasMultipleUsers())) return [];
  return rows<LotRow>(sql`
    select l.id, l.asset_id as "assetId", ast.symbol,
           l.opened_at::text as "openedAt",
           l.qty_remaining::text as "qtyRemaining",
           l.unit_cost_base::text as "unitCostBase"
    from lots l
      join assets ast on ast.id = l.asset_id
      join asset_classes ac on ac.id = ast.class_id
    where l.qty_remaining > 0
      and ast.deleted_at is null
      and not ${isOrphanedRwaAssetWithClass("ast", "ac")}
      ${assetId ? sql`and l.asset_id = ${assetId}` : sql``}
      ${u ? sql`and l.user_id = ${u}` : sql``}
    order by l.opened_at asc, l.id asc
  `);
}

export type RealizedPnl = {
  /** USD book currency. */
  total: string;
  /**
   * Toman, measured the way an Iranian investor counts it: Toman received at
   * the sale minus Toman paid at the purchase, each at the rate FROZEN on its
   * own entry — never the USD result × today's rate (USD and Toman results
   * diverge with inflation; both are true, they answer different questions).
   */
  totalToman: string;
  bySymbol: { symbol: string; pnl: string; pnlToman: string }[];
};

export async function getRealizedPnl(userId?: string): Promise<RealizedPnl> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never blend tenants' realized P&L.
  if (!u && (await hasMultipleUsers())) return { total: "0", totalToman: "0", bySymbol: [] };
  // Toman per consumed lot: proceeds at the sale entry's own Toman/USD ratio
  // (the Toman actually received, fee included), cost at the lot's purchase
  // rate or its buy entry's frozen rate. Each falls back to the other side's
  // rate, so a missing snapshot reads as "no FX effect", never as a fake gain;
  // an entry with no frozen rate at all (legacy data) reads at today's rate —
  // an estimate, but never a silent zero.
  const todayRate = await getLatestUsdIrtRateForUser(u)
    .then((fx) => fx.rate)
    .catch(() => "0");
  const data = await rows<{ symbol: string; pnl: string; pnlToman: string }>(sql`
    select ast.symbol,
           sum(lc.realized_pnl)::text as pnl,
           coalesce(sum(
             lc.proceeds_base * coalesce(sfx.irt_amount / nullif(sfx.usd_amount, 0), sfx.fx_rate, l.purchase_fx_rate, ofx.fx_rate, ${todayRate}::numeric)
             - lc.cost_base * coalesce(l.purchase_fx_rate, ofx.fx_rate, sfx.irt_amount / nullif(sfx.usd_amount, 0), sfx.fx_rate, ${todayRate}::numeric)
           ), 0)::text as "pnlToman"
    from lot_consumptions lc
      join lots l on l.id = lc.lot_id
      join assets ast on ast.id = l.asset_id
      left join entry_fx_snapshots sfx on sfx.entry_id = lc.entry_id
      left join entry_fx_snapshots ofx on ofx.entry_id = l.open_entry_id
    where ast.deleted_at is null
      and not ${isOrphanedRwaAsset("ast")}
      ${u ? sql`and l.user_id = ${u}` : sql``}
    group by ast.symbol order by 2 desc
  `);

  // ── Real-asset realized P&L (NEVER forced through FIFO) ───────────────────
  // A real-estate disposal posts its realized result to the 4100 account with
  // NO lot consumption (a registry position has no FIFO history). A FIFO sell
  // always consumes lots, so `not exists(lot_consumptions)` cleanly separates
  // the two. Sold vehicles keep their realized result in the vehicle registry.
  // Both are folded into `total` so the unified realized P&L metric covers
  // financial (FIFO) AND real assets; `bySymbol` stays the FIFO breakdown.
  // Toman: the sale's frozen Toman minus the frozen Toman of the entry that
  // acquired the same asset (the property row itself is removed on sale).
  const realAssetRows = await rows<{ pnl: string; pnlToman: string }>(sql`
    with sales as (
      select je.id, -sum(p.base_value) as pnl
      from postings p
        join journal_entries je on je.id = p.entry_id and je.status = 'posted'
        join accounts a on a.id = p.account_id and a.code = '4100'
      where je.type = 'sell'
        and not exists (select 1 from lot_consumptions lc where lc.entry_id = je.id)
        ${u ? sql`and je.user_id = ${u}` : sql``}
      group by je.id
    )
    select coalesce(sum(s.pnl), 0)::text as pnl,
           coalesce(sum(
             case when sfx.irt_amount is not null and buy.irt is not null
                  then sfx.irt_amount - buy.irt
                  else s.pnl * coalesce(sfx.fx_rate, ${todayRate}::numeric) end
           ), 0)::text as "pnlToman"
    from sales s
      left join entry_fx_snapshots sfx on sfx.entry_id = s.id
      left join lateral (
        select coalesce(p.asset_id, a.asset_id) as asset_id
        from postings p join accounts a on a.id = p.account_id and a.type = 'asset'
        where p.entry_id = s.id and p.quantity < 0
        order by p.base_value asc limit 1
      ) sold on true
      left join lateral (
        select bfx.irt_amount as irt
        from postings bp
          join accounts ba on ba.id = bp.account_id and ba.type = 'asset'
          join journal_entries bje on bje.id = bp.entry_id and bje.status = 'posted'
          join entry_fx_snapshots bfx on bfx.entry_id = bje.id
        where coalesce(bp.asset_id, ba.asset_id) = sold.asset_id and bp.quantity > 0 and bje.id <> s.id
        order by bje.entry_date asc, bje.created_at asc limit 1
      ) buy on true
  `);
  const realEstatePnl = D(realAssetRows[0]?.pnl ?? "0");
  const realEstateToman = D(realAssetRows[0]?.pnlToman ?? "0");

  const vehicleRows = await rows<{ pnl: string; pnlToman: string }>(sql`
    select coalesce(sum(
      case
        when va.sale_value_usd is not null and va.purchase_value_usd is not null
          then va.sale_value_usd - va.purchase_value_usd
        else 0
      end
    ), 0)::text as pnl,
    coalesce(sum(
      case
        when va.sale_price_toman is not null and va.purchase_price_toman is not null
          then va.sale_price_toman - va.purchase_price_toman
        else 0
      end
    ), 0)::text as "pnlToman"
    from vehicle_assets va
    where coalesce(va.status, 'active') = 'sold'
      ${u ? sql`and va.user_id = ${u}` : sql``}
  `);
  const vehiclePnl = D(vehicleRows[0]?.pnl ?? "0");
  const vehicleToman = D(vehicleRows[0]?.pnlToman ?? "0");

  // Perp trading (حساب معاملاتی): the realized result an account update
  // posted to 4100 — closed trades, fees and funding. Toman is the entry's own
  // freeze, signed like the result. No table yet (migration pending) → none.
  const tradingRows = await rows<{ pnl: string; pnlToman: string }>(sql`
    select coalesce(sum(-p.base_value), 0)::text as pnl,
           coalesce(sum(sign(-p.base_value) * coalesce(s.irt_amount, abs(p.base_value) * ${todayRate}::numeric)), 0)::text as "pnlToman"
    from trading_account_marks m
      join journal_entries je on je.id = m.entry_id and je.status = 'posted'
      join postings p on p.entry_id = je.id
      join accounts a on a.id = p.account_id and a.code = '4100'
      left join entry_fx_snapshots s on s.entry_id = je.id
    where true ${u ? sql`and m.user_id = ${u}` : sql``}
  `).catch(() => [] as { pnl: string; pnlToman: string }[]);
  const tradingPnl = D(tradingRows[0]?.pnl ?? "0");
  const tradingToman = D(tradingRows[0]?.pnlToman ?? "0");
  const trading = tradingPnl.isZero() ? [] : [{ symbol: "معاملات پرپ", pnl: tradingPnl.toString(), pnlToman: tradingToman.toFixed(0) }];

  return {
    total: Decimal.sum(data.map((d) => d.pnl)).add(realEstatePnl).add(vehiclePnl).add(tradingPnl).toString(),
    totalToman: Decimal.sum(data.map((d) => d.pnlToman)).add(realEstateToman).add(vehicleToman).add(tradingToman).toFixed(0),
    bySymbol: [...data, ...trading],
  };
}

/**
 * Monthly cash flow. Outflow counts REAL cash expenses only:
 *  - debt principal repayments (je.type = 'debt_repayment') are excluded —
 *    they are not an expense by the transaction-type separation rule;
 *  - non-cash categories (depreciation / reserves, ec.nature = 'non_cash')
 *    are excluded — they are expenses in reports but never a cash outflow.
 *
 * CURRENCY ISOLATION FIX:
 *  - inflow/outflow remain USD base values (canonical accounting).
 *  - inflowToman/outflowToman are derived from the FROZEN entry_fx_snapshots
 *    (canonical Toman amount at commit time), NEVER re-derived via current FX.
 *    This guarantees IRT balances stay fixed when FX changes, while still
 *    providing a Toman view that matches the user's original input (e.g. 909,090).
 *  - When no snapshot exists (legacy data), Toman is NULL and caller falls
 *    back to current-rate valuation only for display, but never mutates balance.
 */
export async function getCashflow(months = 6, userId?: string) {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never blend tenants' cash flow.
  if (!u && (await hasMultipleUsers())) return [];
  // Two-level aggregation: first per entry (to avoid double-counting snapshot
  // irt_amount when an entry has multiple postings), then per month.
  // Months are JALALI months: `month` is the ISO first day of the Jalali month
  // (1405/08/01 → 2026-10-23). Postgres' date_trunc('month') is Gregorian and
  // put ۱–۹ آبان into the «مهر» bucket, so آبان's spending never showed.
  const buckets = recentJalaliMonths(months);
  const bucketValues = sql.join(
    buckets.map((b) => sql`(${b.start}::date, ${b.end}::date)`),
    sql`, `,
  );
  return rows<{
    month: string;
    inflow: string;
    outflow: string;
    inflowToman: string | null;
    outflowToman: string | null;
    /** How many cash-flow entries of the month — coverage of the Toman freeze. */
    inflowEntries: number;
    outflowEntries: number;
    /** How many of those carry a frozen commit-time FX snapshot. */
    inflowEntriesSnap: number;
    outflowEntriesSnap: number;
    /** Planned/capital budget purchases separated from operating living expenses. */
    plannedPurchaseOutflow: string;
    plannedPurchaseOutflowToman: string | null;
    plannedPurchaseEntries: number;
    plannedPurchaseEntriesSnap: number;
  }>(sql`
    with buckets(month_start, month_end) as (values ${bucketValues}),
    per_entry as (
      select je.id,
             b.month_start as month_trunc,
             coalesce(sum(case when a.type = 'income' then -p.base_value else 0 end), 0) as inflow_usd,
             coalesce(sum(case when a.type = 'expense'
                                and je.type not in ('debt_repayment')
                                and coalesce(ec.nature, 'cash') = 'cash'
                                and not ${isBudgetPlannedPurchaseEntry(sql`je.id`)}
                               then p.base_value else 0 end), 0) as outflow_usd,
             coalesce(sum(case when a.type = 'expense'
                                and je.type not in ('debt_repayment')
                                and coalesce(ec.nature, 'cash') = 'cash'
                                and ${isBudgetPlannedPurchaseEntry(sql`je.id`)}
                               then p.base_value else 0 end), 0) as planned_usd,
             s.irt_amount::numeric as irt_amount,
             s.usd_amount::numeric as snap_usd
      from journal_entries je
        join postings p on p.entry_id = je.id
        join accounts a on a.id = p.account_id
        left join expense_categories ec on ec.id = je.category_id
        left join entry_fx_snapshots s on s.entry_id = je.id
        join buckets b on je.entry_date >= b.month_start and je.entry_date < b.month_end
      where je.status = 'posted'
        and not ${isInvestmentResultLeg("a", "je.type")}
        ${u ? sql`and je.user_id = ${u}` : sql``}
      group by je.id, b.month_start, s.irt_amount, s.usd_amount, je.type
    ),
    attributed as (
      select month_trunc, inflow_usd, outflow_usd, planned_usd,
             case when snap_usd > 0 then irt_amount * inflow_usd / snap_usd end as inflow_irt,
             case when snap_usd > 0 then irt_amount * outflow_usd / snap_usd end as outflow_irt,
             case when snap_usd > 0 then irt_amount * planned_usd / snap_usd end as planned_irt
      from per_entry
    )
    select to_char(month_trunc, 'YYYY-MM-DD') as month,
           coalesce(sum(inflow_usd), 0)::text as inflow,
           coalesce(sum(outflow_usd), 0)::text as outflow,
           coalesce(sum(case when inflow_usd > 0 then round(inflow_irt) else 0 end), 0)::text as \"inflowToman\",
           coalesce(sum(case when outflow_usd > 0 then round(outflow_irt) else 0 end), 0)::text as \"outflowToman\",
           count(*) filter (where inflow_usd > 0)::int as \"inflowEntries\",
           count(*) filter (where outflow_usd > 0)::int as \"outflowEntries\",
           count(*) filter (where inflow_usd > 0 and inflow_irt is not null)::int as \"inflowEntriesSnap\",
           count(*) filter (where outflow_usd > 0 and outflow_irt is not null)::int as \"outflowEntriesSnap\",
           coalesce(sum(planned_usd), 0)::text as \"plannedPurchaseOutflow\",
           coalesce(sum(case when planned_usd > 0 then round(planned_irt) else 0 end), 0)::text as \"plannedPurchaseOutflowToman\",
           count(*) filter (where planned_usd > 0)::int as \"plannedPurchaseEntries\",
           count(*) filter (where planned_usd > 0 and planned_irt is not null)::int as \"plannedPurchaseEntriesSnap\"
    from attributed
    group by month_trunc
    order by month_trunc
  `);
}

/**
 * Spending per day in [from, to) — the reports heatmap. Same definition of
 * «هزینه» as getCashflow (debt repayments, non-cash categories and investment
 * results left out), grouped by entry date instead of month. Toman is the
 * commit-time freeze when every entry of the day carries one, else null and
 * the caller converts the USD at today's rate.
 */
export async function getDailyOutflow(from: string, to: string, userId?: string) {
  const u = await resolveQueryUserId(userId);
  if (!u && (await hasMultipleUsers())) return [];
  return rows<{ date: string; outflow: string; outflowToman: string | null }>(sql`
    with per_entry as (
      select je.entry_date as day,
             coalesce(sum(case when a.type = 'expense'
                                and je.type not in ('debt_repayment')
                                and coalesce(ec.nature, 'cash') = 'cash'
                               then p.base_value else 0 end), 0) as outflow_usd,
             s.irt_amount::numeric as irt_amount,
             s.usd_amount::numeric as snap_usd
      from journal_entries je
        join postings p on p.entry_id = je.id
        join accounts a on a.id = p.account_id
        left join expense_categories ec on ec.id = je.category_id
        left join entry_fx_snapshots s on s.entry_id = je.id
      where je.status = 'posted'
        and not ${isInvestmentResultLeg("a", "je.type")}
        and not ${isBudgetPlannedPurchaseEntry(sql`je.id`)}
        ${u ? sql`and je.user_id = ${u}` : sql``}
        and je.entry_date >= ${from}::date and je.entry_date < ${to}::date
      group by je.id, je.entry_date, s.irt_amount, s.usd_amount
    )
    select to_char(day, 'YYYY-MM-DD') as date,
           sum(outflow_usd)::text as outflow,
           case when bool_and(snap_usd > 0) then round(sum(irt_amount * outflow_usd / nullif(snap_usd, 0)))::text end as "outflowToman"
    from per_entry
    where outflow_usd > 0
    group by day
    order by day
  `);
}

/* ------------------------------------------------------------------ */
/* Human Finance Layer — Transactions                                  */
/* Same ledger truth underneath, filtered/ordered for humans.          */
/* ------------------------------------------------------------------ */

export type TxFilter = {
  limit?: number;
  type?: string; // income|expense|transfer|buy|sell|adjustment|installment|debt|debt_repayment|opening
  q?: string;
  accountId?: string;
  /** category id (leaf OR parent — a parent matches all of its children) */
  categoryId?: string;
  /** normalized hashtag (see features/tags/normalize) */
  tag?: string;
  from?: string; // ISO date
  to?: string; // ISO date
  review?: "reviewed" | "unreviewed";
  sort?: "new" | "old" | "amount";
  userId?: string;
  /**
   * Voided entries — the cancelled original and the reversal that cancels it,
   * both `status = 'void'` — are left out of the transactions module by
   * default: together they net to zero and only clutter the list. The journal
   * keeps them; the ledger / financial-records views still show them.
   */
  includeVoid?: boolean;
  /**
   * Perp venue marks (سود/زیان معاملات پلتفرم‌های پرپ) adjust account balances
   * on dedicated trading cards; they are omitted from the everyday cash-flow
   * transaction feed unless explicitly requested.
   */
  includeTradingAdjustments?: boolean;
  /**
   * Balance reconciliation adjustments (اصلاح موجودی) reconcile accounts with
   * banks/wallets internally; they are omitted from everyday cash-flow transactions
   * and reports unless explicitly requested or filtered by type=adjustment.
   */
  includeReconcileAdjustments?: boolean;
  /** One entry by id — the receipt page. */
  id?: string;
};

export type TxRow = LedgerRow & {
  reviewed: boolean;
  /** hashtags, alphabetical — reporting only, editable after posting */
  tags: string[];
  /** true when this expense belongs to a budget purchase case or liquidity funding flow */
  isPlannedPurchase?: boolean;
  /** Human-readable funding source label for planned purchases (e.g. «تأمین از فروش دارایی») */
  plannedPurchaseFundingLabel?: string | null;
  /** Due date (YYYY-MM-DD) of the linked installment when this entry settles an installment */
  installmentDueDate?: string | null;
};

/** Recent activity — same repository as the Transactions module (SSOT). */
export async function getRecent(limit = 6, userId?: string): Promise<TxRow[]> {
  return getTransactions({ limit, userId });
}

export async function getTransactions(filter: TxFilter = {}): Promise<TxRow[]> {
  const { type, q, accountId, categoryId, tag, from, to } = filter;
  const safeLimit = Math.min(Math.max(1, filter.limit || 120), 5000);
  const u = await resolveQueryUserId(filter.userId);
  // Fail-closed: never blend tenants' transactions.
  if (!u && (await hasMultipleUsers())) return [];
  const orderBy =
    filter.sort === "old"
      ? sql`order by je.entry_date asc, je.created_at asc`
      : filter.sort === "amount"
        ? sql`order by (select coalesce(sum(p3.base_value), 0) from postings p3 where p3.entry_id = je.id and p3.base_value > 0) desc`
        : sql`order by je.entry_date desc, je.created_at desc`;
  return rows<TxRow>(sql`
    select je.id,
           je.entry_date::text as "entryDate",
           je.type, je.description, je.status, je.source,
           je.category_id::text as "categoryId",
           ec.code as "categoryCode",
           ec.name as "categoryName",
           epc.code as "categoryParentCode",
           epc.name as "categoryParentName",
           (coalesce(ec.nature, 'cash') = 'non_cash') as "categoryNonCash",
           coalesce(json_agg(json_build_object(
             'account', a.name,
             'accountType', a.type,
             'symbol', ast.symbol,
             'decimals', ast.decimals,
             'quantity', p.quantity::text,
             'baseValue', p.base_value::text,
             'memo', p.memo
           ) order by p.base_value desc) filter (where p.id is not null), '[]') as lines,
           (er.entry_id is not null) as reviewed,
           coalesce((select json_agg(t.tag order by t.tag) from entry_tags t where t.entry_id = je.id), '[]') as tags,
           -- Frozen Toman (commit-time snapshot) — display only, never accounting.
           (select s.irt_amount::text from entry_fx_snapshots s where s.entry_id = je.id limit 1) as "fxIrtAmount",
           -- Frozen historical purchase Toman for a real-estate opening entry.
           (select rep.purchase_price_toman::text from real_estate_properties rep where rep.ledger_entry_id = je.id limit 1) as "realEstatePurchaseToman",
           ${isBudgetPlannedPurchaseEntry(sql`je.id`)} as "isPlannedPurchase",
           coalesce(
             (
               select case
                 when exists (
                   select 1 from budget_funding_sources bfs2
                   where bfs2.case_id = bfs.case_id
                     and bfs2.status not in ('cancelled', 'reversed')
                     and bfs2.source_type in ('asset_sale', 'gold_asset_sale')
                 ) then 'تأمین از فروش دارایی'
                 when bfs.source_type in ('existing_loan', 'new_loan') then 'تأمین از تسهیلات و وام'
                 when bfs.source_type in ('bnpl_installment', 'wallet_credit') then 'خرید اعتباری / اقساطی'
                 when bfs.source_type = 'sayad_cheque' then 'پرداخت با چک صیادی'
                 else 'تأمین از موجودی نقد'
               end
               from budget_funding_sources bfs
               where bfs.entry_id = je.id
                 and bfs.status not in ('cancelled', 'reversed')
               limit 1
             ),
             (
               select case
                 when lff.fx_entry_id is not null or lff.asset_symbol is not null then 'تأمین از فروش دارایی'
                 else 'تأمین از موجودی نقد'
               end
               from liquidity_funding_flows lff
               where lff.expense_entry_id = je.id
                 and lff.status <> 'cancelled'
               limit 1
             )
           ) as "plannedPurchaseFundingLabel",
           (
             select i.due_date::text
             from installments i
             where i.paid_entry_id = je.id
             order by i.due_date asc
             limit 1
           ) as "installmentDueDate"
    from journal_entries je
      left join postings p on p.entry_id = je.id
      left join accounts a on a.id = p.account_id
      left join assets ast on ast.id = p.asset_id
      left join entry_reviews er on er.entry_id = je.id
      left join expense_categories ec on ec.id = je.category_id
      left join expense_categories epc on epc.id = ec.parent_id
    where 1 = 1
      ${u ? sql`and je.user_id = ${u}` : sql``}
      ${filter.id ? sql`and je.id = ${filter.id}` : sql``}
      ${type ? sql`and je.type = ${type}` : sql``}
      ${from ? sql`and je.entry_date >= ${from}` : sql``}
      ${to ? sql`and je.entry_date <= ${to}` : sql``}
      ${q ? sql`and (${normalizedColumn(sql`je.description`)} like ${containsPattern(q)} or je.reference ilike ${"%" + q + "%"})` : sql``}
      ${
        accountId
          ? sql`and exists (select 1 from postings p2 where p2.entry_id = je.id and p2.account_id = ${accountId})`
          : sql``
      }
      ${
        categoryId
          ? sql`and (je.category_id = ${categoryId} or je.category_id in (select id from expense_categories where parent_id = ${categoryId}))`
          : sql``
      }
      ${tag ? sql`and exists (select 1 from entry_tags t2 where t2.entry_id = je.id and t2.tag = ${tag})` : sql``}
      ${filter.review === "reviewed" ? sql`and er.entry_id is not null` : sql``}
      ${filter.review === "unreviewed" ? sql`and er.entry_id is null` : sql``}
      ${filter.includeVoid ? sql`` : sql`and je.status <> 'void'`}
      -- Presentation-only consistency filter. Hide activity for a deleted
      -- real-estate asset or a legacy property-only delete that left an RWA
      -- asset orphaned. Opening entries also credit USD/equity, so we filter
      -- by the referenced property asset, never by every posting in the entry.
      -- The journal row itself is never mutated.
      and not ${entryReferencesInactiveRwa(sql`je.id`)}
      -- Hide perp trading mark balance adjustments from everyday transactions by default.
      -- Trading accounts track value and performance on their dedicated cards; mark syncs
      -- must not pollute the user's personal cashflow feed.
      ${
        filter.includeTradingAdjustments || filter.type === "adjustment"
          ? sql``
          : sql`and not exists (select 1 from trading_account_marks tam where tam.entry_id = je.id)
                and not (je.type = 'adjustment' and je.description like '%معاملات%')`
      }
      -- Hide balance reconciliation adjustments from everyday transactions by default.
      -- Reconcile adjustments balance the books internally and are shown in the reconcile module
      -- and account-specific ledger history; they must not pollute the everyday personal cashflow feed.
      ${
        filter.includeReconcileAdjustments || filter.type === "adjustment"
          ? sql``
          : sql`and not exists (select 1 from balance_checkpoints bc where bc.resolution_entry_id = je.id)
                and not (je.type = 'adjustment' and je.description like 'اصلاح موجودی%')`
      }
    group by je.id, er.entry_id, ec.name, ec.code, epc.name, epc.code, ec.nature
    ${orderBy}
    limit ${safeLimit}
  `);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One transaction for its receipt, voided ones included (a receipt of a
 * cancelled entry says so). Same repository and tenant guard as the list.
 */
export async function getTransactionById(id: string, userId?: string): Promise<(TxRow & { reference: string | null; createdAt: string | null }) | null> {
  if (!UUID.test(id)) return null;
  const [row] = await getTransactions({ id, includeVoid: true, limit: 1, userId });
  if (!row) return null;
  const [extra] = await rows<{ reference: string | null; createdAt: string | null }>(sql`
    select je.reference, to_char(je.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt" from journal_entries je where je.id = ${id}
  `);
  return { ...row, reference: extra?.reference ?? null, createdAt: extra?.createdAt ?? null };
}

export async function countUnreviewed(userId?: string): Promise<number> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never count another tenant's records.
  if (!u && (await hasMultipleUsers())) return 0;
  const res = await rows<{ c: string }>(sql`
    select count(*)::text as c
    from journal_entries je
    where je.source = 'import' and je.status = 'posted'
      ${u ? sql`and je.user_id = ${u}` : sql``}
      and not exists (select 1 from entry_reviews er where er.entry_id = je.id)
  `);
  return Number(res[0]?.c ?? 0);
}

/**
 * Expense/income account breakdown for the Cash Flow page (posted, last N months).
 * Debt principal repayments (type 'debt_repayment') are never counted here —
 * by the transaction-type separation rule they are not income/expense.
 *
 * Returns both USD (base) and canonical Toman (from frozen snapshots) to keep
 * IRT amounts stable when FX changes.
 */
export async function getFlowByAccount(accountType: "income" | "expense", months = 6, userId?: string) {
  const u = await resolveQueryUserId(userId);
  if (!u && (await hasMultipleUsers())) return [];
  return rows<{
    accountId: string;
    code: string;
    name: string;
    total: string;
    /** FROZEN Toman (commit-time snapshot) — display only, never accounting. */
    totalToman: string | null;
    /** Entries contributing a non-zero total in the window. */
    entries: number;
    /** How many of those carry a frozen commit-time FX snapshot. */
    entriesWithSnap: number;
    months: number;
  }>(sql`
    with per_entry as (
      select a.id as acc_id, a.code, a.name,
             je.id as entry_id,
             coalesce(sum(case when ${accountType} = 'income' then -p.base_value else p.base_value end), 0) as total_usd,
             s.irt_amount::numeric as irt_amount,
             s.usd_amount::numeric as snap_usd
      from postings p
        join journal_entries je on je.id = p.entry_id
        join accounts a on a.id = p.account_id
        left join entry_fx_snapshots s on s.entry_id = je.id
      where a.type = ${accountType}
        and je.status = 'posted'
        and je.type not in ('debt_repayment')
        ${u ? sql`and je.user_id = ${u}` : sql``}
        and je.entry_date >= (current_date - (${months} || ' months')::interval)
      group by a.id, a.code, a.name, je.id, s.irt_amount, s.usd_amount
    ),
    -- The snapshot freezes the Toman of the WHOLE entry: a 25M-Toman crypto buy
    -- carries 25M even though only its commission leg (5040) is an expense.
    -- Attribute the frozen Toman to this leg pro rata, at the entry's own
    -- commit-time ratio — the same rule as getCashflow. Summing the whole
    -- snapshot here once showed a 0.61-dollar fee as «۲۴٬۹۳۸٬۱۱۰ تومان».
    attributed as (
      select acc_id, code, name, entry_id, total_usd,
             case when snap_usd > 0 then irt_amount * total_usd / snap_usd end as irt_amount
      from per_entry
    )
    select acc_id as "accountId", code, name,
           coalesce(sum(total_usd),0)::text as total,
           coalesce(sum(case when total_usd != 0 then round(irt_amount) else 0 end),0)::text as \"totalToman\",
           -- Snapshot coverage: the Toman total is FROZEN only when every
           -- contributing entry carries its commit-time FX snapshot.
           count(*) filter (where total_usd != 0)::int as entries,
           count(*) filter (where total_usd != 0 and irt_amount is not null)::int as \"entriesWithSnap\",
           ${months}::int as months
    from attributed
    group by acc_id, code, name
    having abs(coalesce(sum(total_usd),0)) > 0.000000001
    order by abs(sum(total_usd)) desc
  `);
}

/**
 * Net (income − expense) inside an arbitrary window — for Net Worth attribution.
 * Debt repayments are excluded (not an expense) and non-cash depreciation /
 * reserve entries are excluded (no cash movement) — savings is a cash concept.
 */
export async function getNetSavingsBetween(from: string, to: string, userId?: string): Promise<string> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never blend tenants' savings.
  if (!u && (await hasMultipleUsers())) return "0";
  const res = await rows<{ net: string }>(sql`
    select coalesce(sum(
      case when a.type = 'income' then -p.base_value
           when a.type = 'expense' then -p.base_value
           else 0 end), 0)::text as net
    from journal_entries je
      join postings p on p.entry_id = je.id
      join accounts a on a.id = p.account_id
      left join expense_categories ec on ec.id = je.category_id
    where je.status = 'posted' and a.type in ('income', 'expense')
      and not ${isInvestmentResultLeg("a", "je.type")}
      and je.type not in ('debt_repayment')
      and coalesce(ec.nature, 'cash') = 'cash'
      ${u ? sql`and je.user_id = ${u}` : sql``}
      and je.entry_date >= ${from} and je.entry_date <= ${to}
  `);
  return res[0]?.net ?? "0";
}

/**
 * Net-worth snapshot history (newest first) for the CURRENT tenant only.
 *
 * Read-only: this touches the `snapshots` history table exclusively — the
 * ledger, FIFO lots and every accounting primitive stay untouched. Isolation
 * is enforced in SQL (`where user_id = :currentUserId`), never by filtering
 * in application code, so one user's history can never reach another user's
 * dashboard, delta badge or chart.
 */
export async function getSnapshotSeries(limit = 40, userId?: string) {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: in a multi-tenant database an unresolved identity must never
  // fall back to a global (cross-user) read of the history table.
  if (!u && (await hasMultipleUsers())) return [];
  return rows<{ asOf: string; netWorth: string; totalAssets: string; totalLiabilities: string; baseCurrency: string }>(sql`
    select s.as_of::text as "asOf",
           (s.net_worth - coalesce(ghost.ghost_value, 0))::text as "netWorth",
           (s.total_assets - coalesce(ghost.ghost_value, 0))::text as "totalAssets",
           s.total_liabilities::text as "totalLiabilities",
           s.base_currency as "baseCurrency"
    from snapshots s
    left join (
      select sl.snapshot_id, sum(sl.value_base) as ghost_value
      from snapshot_lines sl
      join assets ast on ast.id = sl.asset_id
      where ${isInactiveOrOrphanedRwaAsset("ast")}
      group by sl.snapshot_id
    ) ghost on ghost.snapshot_id = s.id
    where 1=1
      ${u ? sql`and s.user_id = ${u}` : sql``}
    order by s.as_of desc
    limit ${limit}
  `);
}

/** Snapshot nearest to (and not after) a date — Net Worth range baselines. */
export async function getSnapshotAsOf(isoDate: string, userId?: string) {
  const u = await resolveQueryUserId(userId);
  if (!u && (await hasMultipleUsers())) return null;
  const res = await rows<{ asOf: string; netWorth: string; totalAssets: string; totalLiabilities: string }>(sql`
    select s.as_of::text as "asOf",
           (s.net_worth - coalesce(ghost.ghost_value, 0))::text as "netWorth",
           (s.total_assets - coalesce(ghost.ghost_value, 0))::text as "totalAssets",
           s.total_liabilities::text as "totalLiabilities"
    from snapshots s
    left join (
      select sl.snapshot_id, sum(sl.value_base) as ghost_value
      from snapshot_lines sl
      join assets ast on ast.id = sl.asset_id
      where ${isInactiveOrOrphanedRwaAsset("ast")}
      group by sl.snapshot_id
    ) ghost on ghost.snapshot_id = s.id
    where s.as_of <= ${isoDate}
      ${u ? sql`and s.user_id = ${u}` : sql``}
    order by s.as_of desc
    limit 1
  `);
  return res[0] ?? null;
}

/** Earliest snapshot on/after a date — used when no prior baseline exists. */
export async function getFirstSnapshotAfter(isoDate: string, userId?: string) {
  const u = await resolveQueryUserId(userId);
  if (!u && (await hasMultipleUsers())) return null;
  const res = await rows<{ asOf: string; netWorth: string; totalAssets: string; totalLiabilities: string }>(sql`
    select s.as_of::text as "asOf",
           (s.net_worth - coalesce(ghost.ghost_value, 0))::text as "netWorth",
           (s.total_assets - coalesce(ghost.ghost_value, 0))::text as "totalAssets",
           s.total_liabilities::text as "totalLiabilities"
    from snapshots s
    left join (
      select sl.snapshot_id, sum(sl.value_base) as ghost_value
      from snapshot_lines sl
      join assets ast on ast.id = sl.asset_id
      where ${isInactiveOrOrphanedRwaAsset("ast")}
      group by sl.snapshot_id
    ) ghost on ghost.snapshot_id = s.id
    where s.as_of >= ${isoDate}
      ${u ? sql`and s.user_id = ${u}` : sql``}
    order by s.as_of asc
    limit 1
  `);
  return res[0] ?? null;
}

/** Liability balance (derived from ledger) as derived total — no dates stored; snapshots give history. */
export async function getLiabilitiesTotal(userId?: string): Promise<string> {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never blend tenants' liabilities.
  if (!u && (await hasMultipleUsers())) return "0";
  const res = await rows<{ total: string }>(sql`
    select coalesce(-sum(p.base_value) filter (where a.type = 'liability'), 0)::text as total
    from postings p
      join journal_entries je on je.id = p.entry_id
      join accounts a on a.id = p.account_id
    where je.status = 'posted'
      ${u ? sql`and je.user_id = ${u}` : sql``}
  `);
  return res[0]?.total ?? "0";
}

/** Accounting Query Service: Exposes capital flow records for analytics adapter */
export async function getCapitalFlowRecords(periodStart: string, periodEnd: string, userId?: string) {
  const u = await resolveQueryUserId(userId);
  // Fail-closed: capital-flow records are user financial data — never blend tenants.
  if (!u && (await hasMultipleUsers())) return [];
  // Presentation filter: exclude flows that reference a deleted or orphaned RWA asset.
  // Ledger rows stay intact; we only hide them from analytics.
  return rows<{ id: string; entryDate: string; type: string; description: string; reference: string | null; baseValue: string }>(sql`
    select je.id as id,
           je.entry_date::text as "entryDate",
           je.type as type,
           je.description as description,
           je.reference as reference,
           p.base_value::text as "baseValue"
    from postings p
      join journal_entries je on je.id = p.entry_id
      join accounts a on a.id = p.account_id
      join assets ast on ast.id = p.asset_id
      join asset_classes ac on ac.id = ast.class_id
    where je.status = 'posted'
      and a.type = 'asset'
      and ast.deleted_at is null
      and not ${isOrphanedRwaAssetWithClass("ast", "ac")}
      ${u ? sql`and je.user_id = ${u}` : sql``}
      and je.entry_date >= ${periodStart}
      and je.entry_date <= ${periodEnd}
  `);
}
