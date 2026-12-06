/**
 * Expense Category Service — bootstrap, query and extension of the
 * hierarchical (parent-child) expense category tree.
 *
 * Rules:
 *  - The standard catalog is shared reference data (user_id NULL), like
 *    currencies and asset classes. Users may ADD their own sub-categories
 *    under any active top-level group; those rows carry their user_id.
 *  - Overlap prevention: a sub-category cannot duplicate the name of an
 *    existing sibling under the same parent.
 *  - Non-destructive legacy backfill: journal entries created before the
 *    category system get a category only when they have none yet.
 *  - The double-entry ledger is never modified by classification.
 */
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, expenseCategories, journalEntries, settings } from "@/db/schema";
import { buildCustomGroupCode, CUSTOM_GROUP_COLORS, CUSTOM_GROUP_ICONS, guessCategoryAppearanceWithAI } from "./aiLogo";
import type { IconName } from "@/components/ui/Icon";
import { D } from "@/domain/decimal";
import { hasMultipleUsers, isBudgetPlannedPurchaseEntry, resolveQueryUserId } from "@/features/ledger/queries";
import {
  EXPENSE_CATEGORY_CATALOG,
  INCOME_CATEGORY_CATALOG,
  INCOME_MISC_CATEGORY_CODE,
  LEGACY_ACCOUNT_CATEGORY_MAP,
  MISC_CATEGORY_CODE,
  MISC_PARENT_CODE,
  RETIRED_EXPENSE_CODES,
  type CatalogNode,
} from "./catalog";

export type CategoryRow = typeof expenseCategories.$inferSelect;
export type CategoryKind = "expense" | "income";

export type CategoryTreeNode = CategoryRow & {
  children: CategoryRow[];
};

/** Account code of the non-cash reserve (equity) account. */
export const RESERVE_ACCOUNT_CODE = "3200";
export const RESERVE_ACCOUNT_NAME = "ذخیره استهلاک و تعمیرات آتی";

function tenantScope(userId?: string) {
  return userId
    ? or(isNull(expenseCategories.userId), eq(expenseCategories.userId, userId))
    : sql`1=1`;
}

/** Serialises catalogue seeding across concurrent requests (any constant bigint). */
const CATALOG_LOCK_KEY = 7311204915;

const CATALOGS: [CatalogNode[], CategoryKind][] = [
  [EXPENSE_CATEGORY_CATALOG, "expense"],
  [INCOME_CATEGORY_CATALOG, "income"],
];
const RETIRED_CODES = new Set(RETIRED_EXPENSE_CODES);

type SystemRow = {
  id: string;
  code: string;
  kind: string;
  name: string;
  nameEn: string | null;
  description: string | null;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
  deletedAt: Date | null;
};

const systemColumns = {
  id: expenseCategories.id,
  code: expenseCategories.code,
  kind: expenseCategories.kind,
  name: expenseCategories.name,
  nameEn: expenseCategories.nameEn,
  description: expenseCategories.description,
  parentId: expenseCategories.parentId,
  sortOrder: expenseCategories.sortOrder,
  isActive: expenseCategories.isActive,
  deletedAt: expenseCategories.deletedAt,
};

/** One row per system code: a live row over a soft-deleted one, oldest first. */
function indexByCode(rows: SystemRow[]): Map<string, SystemRow> {
  const byCode = new Map<string, SystemRow>();
  for (const row of rows) {
    const current = byCode.get(row.code);
    if (!current || (current.deletedAt && !row.deletedAt)) byCode.set(row.code, row);
  }
  return byCode;
}

/**
 * The stored fields a catalogue node owns — what the sync keeps in step.
 * `isActive` is not one of them: a system row someone deactivated stays off.
 */
function catalogFields(node: CatalogNode, parentId: string | null, sortOrder: number) {
  return { name: node.name, nameEn: node.nameEn, description: node.description ?? null, parentId, sortOrder };
}

function differs(row: SystemRow, want: ReturnType<typeof catalogFields>): boolean {
  return (
    row.name !== want.name ||
    row.nameEn !== want.nameEn ||
    row.description !== want.description ||
    row.parentId !== want.parentId ||
    row.sortOrder !== want.sortOrder
  );
}

/** True when the stored system rows no longer match the catalogue (missing, renamed, moved or retired). */
function catalogDrifted(byCode: Map<string, SystemRow>): boolean {
  for (const [catalog] of CATALOGS) {
    for (const [parentIndex, parent] of catalog.entries()) {
      const parentRow = byCode.get(parent.code);
      if (!parentRow) return true;
      if (parentRow.deletedAt) continue;
      if (differs(parentRow, catalogFields(parent, null, parentIndex))) return true;
      for (const [index, child] of (parent.children ?? []).entries()) {
        const row = byCode.get(child.code);
        if (!row) return true;
        if (!row.deletedAt && differs(row, catalogFields(child, parentRow.id, index))) return true;
      }
    }
  }
  for (const code of RETIRED_CODES) {
    const row = byCode.get(code);
    if (row && !row.deletedAt && row.isActive) return true;
  }
  return false;
}

/**
 * Guarantees the stored category tree matches the standard catalogue.
 * Idempotent and non-destructive: missing system codes are added; existing
 * system rows are renamed, re-ordered and re-homed to their catalogue group
 * (a deactivated one stays deactivated); retired codes are deactivated, never deleted (past entries keep pointing at
 * them). A soft-deleted system category is never resurrected. The nature of
 * an existing row never changes — entries already posted rely on it.
 *
 * The check-then-write runs under a transaction-scoped advisory lock. Without
 * it, two concurrent requests (the transaction form loads the expense and
 * income trees in parallel) both saw an empty catalogue and both seeded it,
 * so every group — «حقوق و دستمزد» included — appeared twice.
 * Accepts a transaction client so setup/seed can run it atomically.
 */
export async function ensureCategoryCatalog(client: any = db): Promise<void> {
  const present: SystemRow[] = await client
    .select(systemColumns)
    .from(expenseCategories)
    .where(isNull(expenseCategories.userId))
    .orderBy(asc(expenseCategories.createdAt), asc(expenseCategories.id));
  if (!catalogDrifted(indexByCode(present))) return;

  if (client === db) {
    let seededExpense = false;
    await db.transaction(async (tx) => {
      seededExpense = await syncCatalogLocked(tx);
    });
    if (seededExpense) await backfillLegacyCategories(db);
  } else if (await syncCatalogLocked(client)) {
    await backfillLegacyCategories(client);
  }
}

/** Brings the system rows in line with the catalogue; returns true when the expense tree was seeded from empty. */
async function syncCatalogLocked(tx: any): Promise<boolean> {
  await tx.execute(sql`select pg_advisory_xact_lock(${CATALOG_LOCK_KEY})`);
  const rows: SystemRow[] = await tx
    .select(systemColumns)
    .from(expenseCategories)
    .where(isNull(expenseCategories.userId))
    .orderBy(asc(expenseCategories.createdAt), asc(expenseCategories.id));
  const byCode = indexByCode(rows);
  const hadExpense = rows.some((row) => row.kind === "expense");
  for (const [catalog, kind] of CATALOGS) await syncCatalog(tx, catalog, kind, byCode);
  await retireCodes(tx, byCode);
  return !hadExpense;
}

function systemValues(node: CatalogNode, kind: CategoryKind, parentId: string | null, sortOrder: number) {
  return {
    ...catalogFields(node, parentId, sortOrder),
    userId: null,
    code: node.code,
    level: parentId ? 1 : 0,
    nature: parentId ? (node.nature ?? "cash") : "cash",
    isSystem: true,
    isActive: true,
    kind,
  };
}

async function syncCatalog(tx: any, catalog: CatalogNode[], kind: CategoryKind, byCode: Map<string, SystemRow>): Promise<void> {
  for (const [parentIndex, parent] of catalog.entries()) {
    let parentRow = byCode.get(parent.code);
    if (!parentRow) {
      [parentRow] = await tx.insert(expenseCategories).values(systemValues(parent, kind, null, parentIndex)).returning(systemColumns);
      byCode.set(parent.code, parentRow!);
    } else if (!parentRow.deletedAt) {
      await alignRow(tx, parentRow, catalogFields(parent, null, parentIndex));
    }
    // A group the operator removed keeps its children removed too.
    if (!parentRow || parentRow.deletedAt) continue;

    const children = parent.children ?? [];
    const missing = children.flatMap((child, index) => (byCode.has(child.code) ? [] : [systemValues(child, kind, parentRow!.id, index)]));
    if (missing.length) {
      const inserted: SystemRow[] = await tx.insert(expenseCategories).values(missing).returning(systemColumns);
      for (const row of inserted) byCode.set(row.code, row);
    }
    for (const [index, child] of children.entries()) {
      const existing = byCode.get(child.code);
      if (existing && !existing.deletedAt) await alignRow(tx, existing, catalogFields(child, parentRow.id, index));
    }
  }
}

/** Renames, re-orders and re-homes one system row to its catalogue node. */
async function alignRow(tx: any, row: SystemRow, want: ReturnType<typeof catalogFields>): Promise<void> {
  if (!differs(row, want)) return;
  await tx.update(expenseCategories).set(want).where(eq(expenseCategories.id, row.id));
  Object.assign(row, want);
}

/**
 * Deactivates retired codes. A retired group's custom sub-categories move to
 * «متفرقه», so nothing a user made disappears from the picker.
 */
async function retireCodes(tx: any, byCode: Map<string, SystemRow>): Promise<void> {
  const fallback = byCode.get(MISC_PARENT_CODE);
  for (const code of RETIRED_CODES) {
    const row = byCode.get(code);
    if (!row || row.deletedAt || !row.isActive) continue;
    await tx.update(expenseCategories).set({ isActive: false }).where(eq(expenseCategories.id, row.id));
    row.isActive = false;
    if (!row.parentId && fallback && !fallback.deletedAt) {
      await tx
        .update(expenseCategories)
        .set({ parentId: fallback.id })
        .where(and(eq(expenseCategories.parentId, row.id), sql`${expenseCategories.userId} is not null`));
    }
  }
}

/**
 * One-time, non-destructive classification of pre-category-system expense
 * entries, based on the legacy expense account they posted to. Only entries
 * whose category_id IS NULL are touched; the ledger itself never changes.
 */
async function backfillLegacyCategories(client: any): Promise<void> {
  for (const [accountCode, categoryCode] of Object.entries(LEGACY_ACCOUNT_CATEGORY_MAP)) {
    try {
      await client.execute(sql`
        UPDATE journal_entries je
           SET category_id = cat.id
          FROM (
            SELECT id FROM expense_categories
             WHERE code = ${categoryCode} AND user_id IS NULL
             LIMIT 1
          ) cat
         WHERE je.category_id IS NULL
           AND je.type = 'expense'
           AND EXISTS (
             SELECT 1 FROM postings p
              WHERE p.entry_id = je.id
                AND p.account_id IN (
                  SELECT id FROM accounts WHERE code = ${accountCode} AND deleted_at IS NULL
                )
           )
      `);
    } catch {
      // Backfill is best-effort; classification can always be done later.
    }
  }
}

function hiddenSettingsKey(userId: string) {
  return `hidden_expense_categories:${userId}`;
}

async function hiddenCategoryIdsFor(userId?: string): Promise<Set<string>> {
  if (!userId) return new Set();
  try {
    const [row] = await db
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, hiddenSettingsKey(userId)))
      .limit(1);
    if (!row?.value) return new Set();
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === "string")) : new Set();
  } catch {
    return new Set();
  }
}

/** The full active tree of one kind visible to a tenant: parents with their children. */
export async function listCategoryTree(userId?: string, kind: CategoryKind = "expense"): Promise<CategoryTreeNode[]> {
  await ensureCategoryCatalog();
  const hiddenIds = kind === "expense" ? await hiddenCategoryIdsFor(userId) : new Set<string>();
  const rows: CategoryRow[] = await db
    .select()
    .from(expenseCategories)
    .where(
      and(
        isNull(expenseCategories.deletedAt),
        eq(expenseCategories.isActive, true),
        eq(expenseCategories.kind, kind),
        tenantScope(userId),
      ),
    )
    .orderBy(
      asc(expenseCategories.level),
      asc(expenseCategories.sortOrder),
      asc(expenseCategories.name),
      asc(expenseCategories.createdAt),
    );

  // Defensive: a database seeded twice before migration 0028 holds copies of
  // the system rows. Show each system code once; children of a copied group
  // attach to the kept group.
  const keptByCode = new Map<string, string>();
  const alias = new Map<string, string>();
  const unique = rows.filter((row) => {
    if (hiddenIds.has(row.id)) return false;
    if (row.userId) return true;
    const kept = keptByCode.get(row.code);
    if (kept) {
      alias.set(row.id, kept);
      return false;
    }
    keptByCode.set(row.code, row.id);
    return true;
  });

  const parents: CategoryTreeNode[] = unique
    .filter((r) => r.level === 0)
    .map((r) => ({ ...r, children: [] }));
  const byId = new Map(parents.map((p) => [p.id, p]));
  for (const row of unique) {
    if (row.level === 0 || !row.parentId) continue;
    const parent = byId.get(alias.get(row.parentId) ?? row.parentId);
    if (parent) parent.children.push(row);
  }
  return parents;
}

/** Fetch one category by id (tenant visibility enforced). */
export async function getCategoryById(id: string, userId?: string): Promise<CategoryRow | null> {
  await ensureCategoryCatalog();
  const rows = await db
    .select()
    .from(expenseCategories)
    .where(
      and(
        eq(expenseCategories.id, id),
        isNull(expenseCategories.deletedAt),
        tenantScope(userId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** Fetch one category by its stable code (system catalog scope). */
export async function getCategoryByCode(code: string): Promise<CategoryRow | null> {
  await ensureCategoryCatalog();
  const rows = await db
    .select()
    .from(expenseCategories)
    .where(and(eq(expenseCategories.code, code), isNull(expenseCategories.deletedAt)))
    .limit(1);
  return rows[0] ?? null;
}

/** The fallback "miscellaneous" leaf — used when no category is supplied. */
export async function getMiscCategory(): Promise<CategoryRow | null> {
  return getCategoryByCode(MISC_CATEGORY_CODE);
}

/** «درآمد متفرقه» — the income fallback for callers that send no category. */
export async function getIncomeMiscCategory(): Promise<CategoryRow | null> {
  return getCategoryByCode(INCOME_MISC_CATEGORY_CODE);
}

/**
 * Adds a user-defined sub-category under an existing top-level group.
 *
 * Overlap prevention: rejects duplicate sibling names (same parent,
 * case/whitespace-insensitive). New sub-categories are always leaves
 * (level 1) — the standard hierarchy depth is parent → leaf.
 */
export async function addCustomCategory(
  userId: string | null,
  input: { name: string; parentId: string },
): Promise<CategoryRow> {
  const name = input.name.trim();
  if (name.length < 2) throw new Error("نام زیردسته را وارد کنید (حداقل ۲ حرف).");
  if (name.length > 80) throw new Error("نام زیردسته خیلی طولانی است (حداکثر ۸۰ حرف).");

  const [parent] = await db
    .select()
    .from(expenseCategories)
    .where(
      and(
        eq(expenseCategories.id, input.parentId),
        isNull(expenseCategories.deletedAt),
        eq(expenseCategories.isActive, true),
        tenantScope(userId ?? undefined),
      ),
    )
    .limit(1);
  if (!parent) throw new Error("دستهٔ والد معتبر نیست یا دسترسی به آن وجود ندارد.");
  if (parent.level !== 0) throw new Error("زیردسته فقط زیر دسته‌های اصلی قابل افزودن است.");

  const siblings = await db
    .select({ id: expenseCategories.id, name: expenseCategories.name })
    .from(expenseCategories)
    .where(
      and(
        eq(expenseCategories.parentId, parent.id),
        isNull(expenseCategories.deletedAt),
        eq(expenseCategories.isActive, true),
        tenantScope(userId ?? undefined),
      ),
    );
  const normalized = name.replace(/\s+/g, " ").toLowerCase();
  if (siblings.some((s) => s.name.replace(/\s+/g, " ").toLowerCase() === normalized)) {
    throw new Error("زیردسته‌ای با همین نام زیر این دسته وجود دارد (جلوگیری از دستهٔ هم‌پوشان).");
  }

  const code = `USR-${parent.code}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296)
    .toString(36)
    .toUpperCase()}`;
  const [created] = await db
    .insert(expenseCategories)
    .values({
      userId: userId ?? null,
      code,
      name,
      nameEn: null,
      parentId: parent.id,
      level: 1,
      sortOrder: siblings.length,
      nature: "cash",
      description: null,
      isSystem: false,
      isActive: true,
      // A sub-category belongs to its parent's flow: an income group gets income leaves.
      kind: parent.kind,
    })
    .returning();
  return created;
}

/**
 * Adds a user-defined top-level expense group and its starter subcategories.
 * Uses the AI Agent (with semantic fallback) to pick a dedicated custom icon
 * and non-orange/purple/pink color encoded into `code`.
 */
export async function addCustomGroup(
  userId: string | null,
  input: { name: string; initialSubcategories?: string[]; icon?: string; color?: string },
): Promise<CategoryTreeNode> {
  await ensureCategoryCatalog();
  const name = input.name.trim();
  if (name.length < 2) throw new Error("نام گروه هزینه را وارد کنید (حداقل ۲ حرف).");
  if (name.length > 60) throw new Error("نام گروه هزینه خیلی طولانی است (حداکثر ۶۰ حرف).");

  const existingParents = await db
    .select({ id: expenseCategories.id, name: expenseCategories.name })
    .from(expenseCategories)
    .where(
      and(
        eq(expenseCategories.level, 0),
        eq(expenseCategories.kind, "expense"),
        isNull(expenseCategories.deletedAt),
        eq(expenseCategories.isActive, true),
        tenantScope(userId ?? undefined),
      ),
    );
  const normalized = name.replace(/\s+/g, " ").toLowerCase();
  if (existingParents.some((p) => p.name.replace(/\s+/g, " ").toLowerCase() === normalized)) {
    throw new Error("گروه هزینه‌ای با همین نام از قبل وجود دارد.");
  }

  const guessed = await guessCategoryAppearanceWithAI(name);
  const icon = CUSTOM_GROUP_ICONS.includes(input.icon as IconName) ? (input.icon as IconName) : guessed.icon;
  const color = CUSTOM_GROUP_COLORS.includes(input.color ?? "") ? (input.color as string) : guessed.color;
  const code = buildCustomGroupCode(icon, color);

  const [createdGroup] = await db
    .insert(expenseCategories)
    .values({
      userId: userId ?? null,
      code,
      name,
      nameEn: null,
      parentId: null,
      level: 0,
      sortOrder: 100 + existingParents.length,
      nature: "cash",
      description: null,
      isSystem: false,
      isActive: true,
      kind: "expense",
    })
    .returning();

  const rawSubs = (input.initialSubcategories?.length ? input.initialSubcategories : guessed.suggestions)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 80);
  const uniqueSubs = Array.from(new Set(rawSubs.length ? rawSubs : [name])).slice(0, 6);

  const children: CategoryRow[] = [];
  for (const [idx, subName] of uniqueSubs.entries()) {
    const leafCode = `USR-${createdGroup.id.slice(0, 8)}-${idx}-${Date.now().toString(36).toUpperCase()}`;
    const [leaf] = await db
      .insert(expenseCategories)
      .values({
        userId: userId ?? null,
        code: leafCode,
        name: subName,
        nameEn: null,
        parentId: createdGroup.id,
        level: 1,
        sortOrder: idx,
        nature: "cash",
        description: null,
        isSystem: false,
        isActive: true,
        kind: "expense",
      })
      .returning();
    children.push(leaf);
  }

  return { ...createdGroup, children };
}

/**
 * Deletes (or hides for this tenant) a leaf expense subcategory.
 * Past ledger entries keep their category_id intact for historical reports.
 */
export async function deleteCategoryLeaf(
  userId: string | null,
  categoryId: string,
): Promise<{ hiddenOnly: boolean }> {
  await ensureCategoryCatalog();
  const [cat] = await db
    .select()
    .from(expenseCategories)
    .where(
      and(
        eq(expenseCategories.id, categoryId),
        isNull(expenseCategories.deletedAt),
        eq(expenseCategories.isActive, true),
        tenantScope(userId ?? undefined),
      ),
    )
    .limit(1);

  if (!cat) throw new Error("زیردسته یافت نشد یا دسترسی به آن وجود ندارد.");
  if (cat.level !== 1) throw new Error("فقط زیردسته‌ها قابل حذف هستند.");
  if (cat.code === MISC_CATEGORY_CODE) throw new Error("زیردستهٔ «هزینه متفرقه» قابل حذف نیست.");

  const canSoftDelete = cat.userId !== null || !userId || !(await hasMultipleUsers());
  if (canSoftDelete) {
    await db
      .update(expenseCategories)
      .set({ deletedAt: new Date(), isActive: false })
      .where(eq(expenseCategories.id, cat.id));
    return { hiddenOnly: false };
  }

  // Multi-tenant shared system leaf: hide per user without affecting other tenants.
  const key = hiddenSettingsKey(userId);
  const current = await hiddenCategoryIdsFor(userId);
  current.add(cat.id);
  const serialized = JSON.stringify([...current]);
  await db
    .insert(settings)
    .values({ key, value: serialized })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: serialized, updatedAt: new Date() },
    });
  return { hiddenOnly: true };
}

/* ------------------------------------------------------------------ */
/* Report queries — category dimension of expense entries              */
/* ------------------------------------------------------------------ */

export type CategoryFlowRow = {
  categoryId: string;
  code: string;
  name: string;
  nature: string;
  parentId: string | null;
  parentCode: string | null;
  parentName: string | null;
  /** Total in the base (USD) book currency — canonical accounting view. */
  total: string;
  /**
   * FROZEN Toman aggregate (display only — never accounting): the sum of the
   * commit-time `entry_fx_snapshots.irt_amount` over the window's entries,
   * derived at read time. A later FX-rate change can NEVER move this figure;
   * recorded past expenses keep the exact Toman the user entered.
   * "0" when no entry of the window carries a snapshot (legacy data) — the
   * caller then falls back to a dynamic current-rate equivalent.
   */
  totalToman: string;
  /** Number of journal entries contributing a non-zero total in the window. */
  entries: number;
  /** How many of those entries carry a frozen commit-time FX snapshot. */
  entriesWithSnap: number;
};

/**
 * Expense totals grouped by category leaf for the last N months.
 * Counts ONLY real expenses (je.type = 'expense'); debt repayments and
 * transfers are excluded by definition of the transaction-type separation.
 *
 * TENANT ISOLATION — same fail-closed rule as the ledger read primitives:
 * the identity is resolved (explicit id → authenticated session → single-user
 * legacy), and in a multi-tenant database an unresolved identity must NEVER
 * degrade to a global (cross-tenant) read. One user's expense history can
 * never leak into another user's category report.
 *
 * FROZEN TOMAN — `totalToman` is aggregated in a first per-entry pass (so an
 * entry with several postings never double-counts its snapshot), then per
 * category. It is read from the immutable commit-time snapshot — it is never
 * stored as a derived figure and never re-derived from the current rate.
 */
export async function getFlowByCategory(
  months = 6,
  userId?: string,
  kind: CategoryKind = "expense",
  /** An exact half-open window [from, to) instead of the last `months` — one Jalali month of the reports page. */
  range?: { from: string; to: string },
  excludePlannedPurchases = false,
): Promise<CategoryFlowRow[]> {
  await ensureCategoryCatalog();
  const u = await resolveQueryUserId(userId);
  // Fail-closed: never blend tenants' expense history.
  if (!u && (await hasMultipleUsers())) return [];
  // An income account is credited (negative base value); report it as a positive total.
  const signed = kind === "income" ? sql`-p.base_value` : sql`p.base_value`;
  const res = await db.execute(sql`
    with per_entry as (
      select c.id as cat_id,
             je.id as entry_id,
             coalesce(sum(${signed}), 0) as total_usd,
             -- This leg's share of the entry's frozen Toman (pro rata, as getCashflow):
             -- the whole snapshot only when the entry is nothing but this category.
             case when s.usd_amount::numeric > 0 then s.irt_amount::numeric * coalesce(sum(${signed}), 0) / s.usd_amount::numeric end as irt_amount
      from postings p
        join journal_entries je on je.id = p.entry_id
        join accounts a on a.id = p.account_id
        join expense_categories c on c.id = je.category_id
        left join entry_fx_snapshots s on s.entry_id = je.id
      where a.type = ${kind}
        and c.kind = ${kind}
        and je.status = 'posted'
        and je.type = ${kind}
        ${excludePlannedPurchases && kind === "expense" ? sql`and not ${isBudgetPlannedPurchaseEntry(sql`je.id`)}` : sql``}
        ${
          range
            ? sql`and je.entry_date >= ${range.from}::date and je.entry_date < ${range.to}::date`
            : sql`and je.entry_date >= (current_date - (${months} || ' months')::interval)`
        }
        ${u ? sql`and je.user_id = ${u}` : sql``}
      group by c.id, je.id, s.irt_amount, s.usd_amount
    )
    select c.id::text as "categoryId",
           c.code,
           c.name,
           c.nature,
           pc.id::text as "parentId",
           pc.code as "parentCode",
           pc.name as "parentName",
           coalesce(sum(pe.total_usd), 0)::text as total,
           -- FROZEN Toman: derived at read time from the immutable
           -- commit-time snapshot. An FX-rate change can never move it.
           coalesce(sum(case when pe.total_usd != 0 then round(pe.irt_amount) else 0 end), 0)::text as "totalToman",
           count(*) filter (where pe.total_usd != 0)::int as entries,
           count(*) filter (where pe.total_usd != 0 and pe.irt_amount is not null)::int as "entriesWithSnap"
    from per_entry pe
      join expense_categories c on c.id = pe.cat_id
      left join expense_categories pc on pc.id = c.parent_id
    group by c.id, c.code, c.name, c.nature, pc.id, pc.code, pc.name
    having abs(coalesce(sum(pe.total_usd), 0)) > 0.000000001
    order by sum(pe.total_usd) desc
  `);
  return res.rows as CategoryFlowRow[];
}

/** Total of posted expenses in the window, split cash vs non-cash. */
export async function getExpenseTotals(
  months = 6,
  userId?: string,
): Promise<{ cash: string; nonCash: string }> {
  const rows = await getFlowByCategory(months, userId);
  let cash = D("0");
  let nonCash = D("0");
  for (const row of rows) {
    if (row.nature === "non_cash") nonCash = nonCash.add(row.total);
    else cash = cash.add(row.total);
  }
  return { cash: cash.toString(), nonCash: nonCash.toString() };
}

/**
 * Ensures the non-cash reserve (equity) account exists for a tenant.
 * Non-cash expense entries (depreciation/reserve) post against this
 * account instead of a cash account, so no wallet balance ever moves.
 */
export async function ensureReserveAccount(userId?: string | null, client: any = db) {
  const scope = userId ? eq(accounts.userId, userId) : isNull(accounts.userId);
  const found = await client
    .select()
    .from(accounts)
    .where(and(eq(accounts.code, RESERVE_ACCOUNT_CODE), scope))
    .limit(1);
  if (found.length) return found[0];

  // Base asset: reuse the asset of the tenant's opening-equity account (3010).
  const equity = await client
    .select()
    .from(accounts)
    .where(and(eq(accounts.code, "3010"), userId ? or(eq(accounts.userId, userId), isNull(accounts.userId)) : sql`1=1`))
    .orderBy(asc(accounts.userId))
    .limit(1);

  const [created] = await client
    .insert(accounts)
    .values({
      userId: userId ?? null,
      code: RESERVE_ACCOUNT_CODE,
      name: RESERVE_ACCOUNT_NAME,
      type: "equity",
      assetId: equity[0]?.assetId ?? null,
      isActive: true,
    })
    .returning();
  return created;
}
