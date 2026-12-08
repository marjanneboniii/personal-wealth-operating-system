import { and, desc, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { todayIso } from "@/lib/format";
import type { FinancialSnapshot } from "./snapshot";

export const financialDecisions = pgTable("financial_decisions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  title: text("title").notNull(),
  decisionDate: text("decision_date").notNull(),
  category: text("category").notNull(), // purchase | sell_hold | invest_exit | loan | debt_payoff | budget_change | allocation | goal_funding | portfolio
  financialContextJson: jsonb("financial_context_json").notNull().default({}),
  optionsConsideredJson: jsonb("options_considered_json").notNull().default([]),
  chosenOption: text("chosen_option").notNull(),
  reason: text("reason").notNull(),
  amountToman: text("amount_toman"),
  assetSymbol: text("asset_symbol"),
  expectedOutcome: text("expected_outcome").notNull(),
  reviewDate: text("review_date"),
  status: text("status").notNull().default("active"), // active | executed | deferred | reviewed | cancelled
  actualOutcome: text("actual_outcome"),
  outcomeVarianceNote: text("outcome_variance_note"),
  wasAsExpected: text("was_as_expected"), // yes | partial | no | unknown
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

let decisionSchemaReady: Promise<void> | null = null;

export async function ensureDecisionSchema(): Promise<void> {
  if (!decisionSchemaReady) {
    decisionSchemaReady = (async () => {
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS financial_decisions (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title text NOT NULL,
            decision_date text NOT NULL,
            category text NOT NULL,
            financial_context_json jsonb NOT NULL DEFAULT '{}'::jsonb,
            options_considered_json jsonb NOT NULL DEFAULT '[]'::jsonb,
            chosen_option text NOT NULL,
            reason text NOT NULL,
            amount_toman text,
            asset_symbol text,
            expected_outcome text NOT NULL,
            review_date text,
            status text NOT NULL DEFAULT 'active',
            actual_outcome text,
            outcome_variance_note text,
            was_as_expected text,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          )
        `),
      );
      await db
        .execute(
          sql.raw(`CREATE INDEX IF NOT EXISTS financial_decisions_user_idx ON financial_decisions(user_id, status, review_date)`),
        )
        .catch(() => {});
    })().catch((err) => {
      decisionSchemaReady = null;
      throw err;
    });
  }
  return decisionSchemaReady;
}

export type DecisionCategory =
  | "purchase"
  | "sell_hold"
  | "invest_exit"
  | "loan"
  | "debt_payoff"
  | "budget_change"
  | "allocation"
  | "goal_funding"
  | "portfolio";

export type FinancialDecisionRecord = {
  id: string;
  title: string;
  decisionDate: string;
  category: DecisionCategory;
  financialContext: {
    netWorthToman: number;
    availableCashToman: number;
    convertibleToman: number;
    totalDebtToman: number;
    usdToToman: number;
  };
  optionsConsidered: string[];
  chosenOption: string;
  reason: string;
  amountToman: number | null;
  assetSymbol: string | null;
  expectedOutcome: string;
  reviewDate: string | null;
  status: "active" | "executed" | "deferred" | "reviewed" | "cancelled";
  actualOutcome: string | null;
  outcomeVarianceNote: string | null;
  wasAsExpected: "yes" | "partial" | "no" | "unknown" | null;
  createdAt: string;
};

function serialize(r: typeof financialDecisions.$inferSelect): FinancialDecisionRecord {
  return {
    id: r.id,
    title: r.title,
    decisionDate: r.decisionDate,
    category: r.category as DecisionCategory,
    financialContext: (r.financialContextJson ?? {
      netWorthToman: 0,
      availableCashToman: 0,
      convertibleToman: 0,
      totalDebtToman: 0,
      usdToToman: 0,
    }) as FinancialDecisionRecord["financialContext"],
    optionsConsidered: Array.isArray(r.optionsConsideredJson) ? (r.optionsConsideredJson as string[]) : [],
    chosenOption: r.chosenOption,
    reason: r.reason,
    amountToman: r.amountToman ? Number(r.amountToman) : null,
    assetSymbol: r.assetSymbol ?? null,
    expectedOutcome: r.expectedOutcome,
    reviewDate: r.reviewDate ?? null,
    status: r.status as FinancialDecisionRecord["status"],
    actualOutcome: r.actualOutcome ?? null,
    outcomeVarianceNote: r.outcomeVarianceNote ?? null,
    wasAsExpected: (r.wasAsExpected as FinancialDecisionRecord["wasAsExpected"]) ?? null,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  };
}

export async function createFinancialDecision(
  userId: string,
  s: FinancialSnapshot,
  input: {
    title: string;
    category: DecisionCategory;
    optionsConsidered?: string[];
    chosenOption: string;
    reason: string;
    amountToman?: number | null;
    assetSymbol?: string | null;
    expectedOutcome: string;
    reviewDate?: string | null;
    status?: "active" | "executed" | "deferred";
  },
): Promise<FinancialDecisionRecord> {
  await ensureDecisionSchema();
  const [created] = await db
    .insert(financialDecisions)
    .values({
      userId,
      title: input.title.trim().slice(0, 140),
      decisionDate: s.asOf || todayIso(),
      category: input.category,
      financialContextJson: {
        netWorthToman: s.netWorth.netWorthToman,
        availableCashToman: s.netWorth.availableCashToman,
        convertibleToman: s.netWorth.convertibleToman,
        totalDebtToman: s.netWorth.totalDebtToman,
        usdToToman: s.usdToToman,
      },
      optionsConsideredJson: (input.optionsConsidered ?? []).slice(0, 8),
      chosenOption: input.chosenOption.trim().slice(0, 300),
      reason: input.reason.trim().slice(0, 600),
      amountToman: input.amountToman != null && Number.isFinite(input.amountToman) ? String(Math.round(input.amountToman)) : null,
      assetSymbol: input.assetSymbol?.trim().toUpperCase() || null,
      expectedOutcome: input.expectedOutcome.trim().slice(0, 400),
      reviewDate: input.reviewDate && /^\d{4}-\d{2}-\d{2}$/.test(input.reviewDate) ? input.reviewDate : null,
      status: input.status ?? "active",
    })
    .returning();
  return serialize(created);
}

export async function updateFinancialDecisionOutcome(
  userId: string,
  decisionId: string,
  input: {
    status?: FinancialDecisionRecord["status"];
    actualOutcome?: string;
    outcomeVarianceNote?: string;
    wasAsExpected?: "yes" | "partial" | "no" | "unknown";
  },
): Promise<FinancialDecisionRecord> {
  await ensureDecisionSchema();
  const [existing] = await db
    .select()
    .from(financialDecisions)
    .where(and(eq(financialDecisions.id, decisionId), eq(financialDecisions.userId, userId)))
    .limit(1);
  if (!existing) throw new Error("تصمیم مالی پیدا نشد.");

  const [updated] = await db
    .update(financialDecisions)
    .set({
      status: input.status ?? (input.actualOutcome ? "reviewed" : existing.status),
      actualOutcome: input.actualOutcome?.trim().slice(0, 600) ?? existing.actualOutcome,
      outcomeVarianceNote: input.outcomeVarianceNote?.trim().slice(0, 600) ?? existing.outcomeVarianceNote,
      wasAsExpected: input.wasAsExpected ?? existing.wasAsExpected,
      updatedAt: new Date(),
    })
    .where(and(eq(financialDecisions.id, decisionId), eq(financialDecisions.userId, userId)))
    .returning();
  return serialize(updated);
}

export async function updateFinancialDecision(
  userId: string,
  decisionId: string,
  input: {
    title?: string;
    category?: DecisionCategory;
    chosenOption?: string;
    reason?: string;
    expectedOutcome?: string;
    amountToman?: number | null;
    status?: FinancialDecisionRecord["status"];
  },
): Promise<FinancialDecisionRecord> {
  await ensureDecisionSchema();
  const [existing] = await db
    .select()
    .from(financialDecisions)
    .where(and(eq(financialDecisions.id, decisionId), eq(financialDecisions.userId, userId)))
    .limit(1);
  if (!existing) throw new Error("تصمیم مالی پیدا نشد.");

  const [updated] = await db
    .update(financialDecisions)
    .set({
      title: input.title?.trim().slice(0, 140) || existing.title,
      category: input.category ?? existing.category,
      chosenOption: input.chosenOption?.trim().slice(0, 200) || existing.chosenOption,
      reason: input.reason?.trim().slice(0, 600) || existing.reason,
      expectedOutcome: input.expectedOutcome?.trim().slice(0, 400) || existing.expectedOutcome,
      amountToman: input.amountToman !== undefined ? (input.amountToman != null ? String(Math.round(input.amountToman)) : null) : existing.amountToman,
      status: input.status ?? existing.status,
      updatedAt: new Date(),
    })
    .where(and(eq(financialDecisions.id, decisionId), eq(financialDecisions.userId, userId)))
    .returning();
  return serialize(updated);
}

export async function deleteFinancialDecision(userId: string, decisionId: string): Promise<void> {
  await ensureDecisionSchema();
  await db.delete(financialDecisions).where(and(eq(financialDecisions.id, decisionId), eq(financialDecisions.userId, userId)));
}

export async function listFinancialDecisions(
  userId: string,
  status?: FinancialDecisionRecord["status"],
): Promise<FinancialDecisionRecord[]> {
  await ensureDecisionSchema();
  const rows = await db
    .select()
    .from(financialDecisions)
    .where(
      status
        ? and(eq(financialDecisions.userId, userId), eq(financialDecisions.status, status))
        : eq(financialDecisions.userId, userId),
    )
    .orderBy(desc(financialDecisions.createdAt))
    .limit(50);
  return rows.map(serialize);
}

export type DueDecisionReview = {
  decision: FinancialDecisionRecord;
  cashDeltaToman: number;
  netWorthDeltaToman: number;
  readinessNote: string;
};

export async function reviewDueDecisions(
  userId: string,
  s: FinancialSnapshot,
): Promise<{
  dueReviews: DueDecisionReview[];
  learnedPreferences: string[];
}> {
  await ensureDecisionSchema();
  const today = s.asOf || todayIso();
  const all = await listFinancialDecisions(userId);
  const due = all.filter(
    (d) => (d.status === "active" || d.status === "deferred") && (!d.reviewDate || d.reviewDate <= today),
  );

  const dueReviews: DueDecisionReview[] = due.slice(0, 10).map((d) => {
    const oldReach = (d.financialContext.availableCashToman ?? 0) + (d.financialContext.convertibleToman ?? 0);
    const newReach = s.netWorth.availableCashToman + s.netWorth.convertibleToman;
    const cashDeltaToman = Math.round(newReach - oldReach);
    const netWorthDeltaToman = Math.round(s.netWorth.netWorthToman - (d.financialContext.netWorthToman ?? 0));

    let readinessNote = "وضعیت نقدینگی نسبت به زمان تصمیم تغییر محسوسی نداشته است.";
    if (d.status === "deferred" && d.amountToman && cashDeltaToman > 0 && newReach >= d.amountToman * 1.5) {
      readinessNote = `نقدینگی قابل‌دسترس ${cashDeltaToman.toLocaleString("fa-IR")} تومان بهبود یافته و شرایط برای اجرای این تصمیم مناسب‌تر شده است.`;
    } else if (cashDeltaToman < 0) {
      readinessNote = `نقدینگی قابل‌دسترس ${Math.abs(cashDeltaToman).toLocaleString("fa-IR")} تومان کاهش یافته؛ تداوم احتیاط توصیه می‌شود.`;
    }

    return { decision: d, cashDeltaToman, netWorthDeltaToman, readinessNote };
  });

  const learnedPreferences: string[] = [];
  const deferredCount = all.filter((d) => d.status === "deferred").length;
  const debtPayoffs = all.filter((d) => d.category === "debt_payoff").length;
  const sellHoldCount = all.filter((d) => d.category === "sell_hold" && d.chosenOption.includes("نگهداری")).length;
  if (deferredCount >= 2) learnedPreferences.push("تمایل بالا به حفظ نقدینگی و تعویق خریدهای غیرضروری هنگام فشار مالی.");
  if (debtPayoffs >= 2) learnedPreferences.push("اولویت بالا برای کاهش بدهی و تعهدات اقساطی.");
  if (sellHoldCount >= 2) learnedPreferences.push("اولویت حفظ دارایی‌های دلاری و اجتناب از فروش شتاب‌زده.");

  return { dueReviews, learnedPreferences };
}
