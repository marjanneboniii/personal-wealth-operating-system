import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { pgTable, text, timestamp, uuid, jsonb } from "drizzle-orm/pg-core";
import type { FinancialSnapshot } from "./snapshot";

export const assistantScenarios = pgTable("assistant_scenarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  inputsJson: jsonb("inputs_json").notNull().default({}),
  resultJson: jsonb("result_json").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

let scenarioSchemaReady: Promise<void> | null = null;

export async function ensureScenarioSchema(): Promise<void> {
  if (!scenarioSchemaReady) {
    scenarioSchemaReady = (async () => {
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS assistant_scenarios (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title text NOT NULL,
            description text,
            inputs_json jsonb NOT NULL DEFAULT '{}'::jsonb,
            result_json jsonb NOT NULL DEFAULT '{}'::jsonb,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          )
        `),
      );
      await db
        .execute(
          sql.raw(`CREATE INDEX IF NOT EXISTS assistant_scenarios_user_idx ON assistant_scenarios(user_id, created_at)`),
        )
        .catch(() => {});
    })().catch((err) => {
      scenarioSchemaReady = null;
      throw err;
    });
  }
  return scenarioSchemaReady;
}

export type ScenarioInput = {
  title: string;
  horizonMonths?: number;
  startMonthOffset?: number;
  unemploymentMonths?: number;
  monthlyIncomeDeltaToman?: number;
  monthlyExpenseDeltaToman?: number;
  usdRateShiftPct?: number;
  cryptoShiftPct?: number;
  goldShiftPct?: number;
  assetSaleToman?: number;
  newInvestmentToman?: number;
  oneTimePurchaseToman?: number;
  newLoanPrincipalToman?: number;
  newLoanInterestPct?: number;
  newLoanTermMonths?: number;
  debtPayoffToman?: number;
  monthlyInstallmentDeltaToman?: number;
  goalFundingToman?: number;
};

export type ScenarioMonthlyPoint = {
  monthIndex: number;
  liquidityToman: number;
  portfolioToman: number;
  debtToman: number;
  netWorthToman: number;
};

export type ScenarioResult = {
  title: string;
  horizonMonths: number;
  baseline: {
    netWorthToman: number;
    liquidityToman: number;
    portfolioToman: number;
    debtToman: number;
    runwayMonths: number;
  };
  projected: {
    netWorthToman: number;
    liquidityToman: number;
    portfolioToman: number;
    debtToman: number;
    totalOutflowToman: number;
    runwayMonths: number;
    deficitToman: number;
    goalImpactNote: string;
  };
  deltaFromBaseline: {
    netWorthDeltaToman: number;
    liquidityDeltaToman: number;
    debtDeltaToman: number;
    runwayDeltaMonths: number;
  };
  riskLevel: "low" | "medium" | "high";
  strengths: string[];
  risks: string[];
  timeline: ScenarioMonthlyPoint[];
};

const round = (v: number) => (Number.isFinite(v) ? Math.round(v) : 0);

export function runScenarioSimulation(s: FinancialSnapshot, input: ScenarioInput): ScenarioResult {
  const horizon = Math.max(1, Math.min(36, Math.round(input.horizonMonths ?? 6)));
  const startOffset = Math.max(0, Math.min(horizon - 1, Math.round(input.startMonthOffset ?? 0)));

  const baseBank = Math.max(0, s.netWorth.availableCashToman);
  const baseConvertible = Math.max(0, s.netWorth.convertibleToman);
  const baseLiquidity = baseBank + baseConvertible;
  const baseDebt = Math.max(0, s.netWorth.totalDebtToman);
  const baseNetWorth = s.netWorth.netWorthToman;

  let cryptoToman = 0;
  let goldToman = 0;
  let otherPortfolioToman = 0;
  for (const a of s.topAssets) {
    const cls = a.className.toLowerCase();
    if (cls.includes("نقد") || cls.includes("استیبل")) continue;
    if (cls.includes("طلا") || cls.includes("سکه")) goldToman += a.valueToman;
    else if (cls.includes("رمزارز") || cls.includes("crypto")) cryptoToman += a.valueToman;
    else otherPortfolioToman += a.valueToman;
  }
  const basePortfolio = Math.max(0, s.netWorth.totalAssetsToman - baseLiquidity);

  const fxMult = 1 + (input.usdRateShiftPct ?? 0) / 100;
  const cryptoMult = 1 + (input.cryptoShiftPct ?? 0) / 100;
  const goldMult = 1 + (input.goldShiftPct ?? 0) / 100;

  const baseIncome = Math.max(s.employment?.activeMonthlyIncomeToman ?? 0, s.cashflow.avgMonthlyIncomeToman);
  const baseExpense = Math.max(s.cashflow.avgMonthlyExpenseToman, s.cashflow.currentMonth.expenseToman, 1);
  const baseMonthlyInstallment = s.obligations.monthly[0]?.totalToman ?? 0;

  // New loan math
  const loanPrincipal = Math.max(0, round(input.newLoanPrincipalToman ?? 0));
  const loanMonths = Math.max(1, Math.round(input.newLoanTermMonths ?? 12));
  const loanRate = Math.max(0, input.newLoanInterestPct ?? 23);
  const loanTotalInterest = round(loanPrincipal * (loanRate / 100) * (loanMonths / 12) * 0.55);
  const newLoanMonthly = loanPrincipal > 0 ? round((loanPrincipal + loanTotalInterest) / loanMonths) : 0;

  const baseRunway = baseExpense > 0 ? Math.round((baseLiquidity / baseExpense) * 10) / 10 : 0;

  let curConvertible = round(baseConvertible * fxMult);
  let curBank = baseBank;
  let curPortfolio =
    round(cryptoToman * cryptoMult * fxMult) +
    round(goldToman * goldMult * fxMult) +
    round(Math.max(0, basePortfolio - cryptoToman - goldToman));
  let curDebt = baseDebt;

  let totalOutflow = 0;
  let maxDeficit = 0;
  const timeline: ScenarioMonthlyPoint[] = [];

  for (let m = 1; m <= horizon; m++) {
    const active = m > startOffset;
    if (m === startOffset + 1 && active) {
      const sale = Math.min(curPortfolio, Math.max(0, round(input.assetSaleToman ?? 0)));
      curPortfolio -= sale;
      curBank += sale;

      const invest = Math.max(0, round(input.newInvestmentToman ?? 0));
      curBank -= invest;
      curPortfolio += invest;

      const purchase = Math.max(0, round(input.oneTimePurchaseToman ?? 0));
      curBank -= purchase;

      const payoff = Math.min(curDebt, Math.max(0, round(input.debtPayoffToman ?? 0)));
      curBank -= payoff;
      curDebt -= payoff;

      const goalFund = Math.max(0, round(input.goalFundingToman ?? 0));
      curBank -= goalFund;

      if (loanPrincipal > 0) {
        curBank += loanPrincipal;
        curDebt += loanPrincipal + loanTotalInterest;
      }
    }

    const isUnemployedThisMonth =
      active && (input.unemploymentMonths ?? 0) > 0 && m - startOffset <= (input.unemploymentMonths ?? 0);
    const monthIncome = isUnemployedThisMonth
      ? 0
      : Math.max(0, baseIncome + (active ? round(input.monthlyIncomeDeltaToman ?? 0) : 0));

    const monthExpense = Math.max(0, baseExpense + (active ? round(input.monthlyExpenseDeltaToman ?? 0) : 0));
    const monthDebtPay =
      Math.min(
        curDebt,
        Math.max(
          0,
          baseMonthlyInstallment +
            (active ? round(input.monthlyInstallmentDeltaToman ?? 0) : 0) +
            (active && m - startOffset <= loanMonths ? newLoanMonthly : 0),
        ),
      );

    totalOutflow += monthExpense + monthDebtPay;
    curBank += monthIncome - monthExpense - monthDebtPay;
    curDebt = Math.max(0, curDebt - monthDebtPay);

    if (curBank < 0 && curConvertible > 0) {
      const pull = Math.min(curConvertible, Math.abs(curBank));
      curConvertible -= pull;
      curBank += pull;
    }

    const totalLiq = curBank + curConvertible;
    if (totalLiq < 0) {
      maxDeficit = Math.max(maxDeficit, Math.abs(totalLiq));
    }

    timeline.push({
      monthIndex: m,
      liquidityToman: round(totalLiq),
      portfolioToman: round(curPortfolio),
      debtToman: round(curDebt),
      netWorthToman: round(totalLiq + curPortfolio - curDebt),
    });
  }

  const end = timeline[timeline.length - 1] ?? {
    liquidityToman: baseLiquidity,
    portfolioToman: basePortfolio,
    debtToman: baseDebt,
    netWorthToman: baseNetWorth,
  };
  const endMonthlyBurn = Math.max(1, baseExpense + round(input.monthlyExpenseDeltaToman ?? 0));
  const projectedRunway = Math.max(0, Math.round((end.liquidityToman / endMonthlyBurn) * 10) / 10);

  const activeGoalsShortfall = s.goals
    .filter((g) => g.status === "active")
    .reduce((sum, g) => sum + Math.max(0, g.targetToman - g.savedToman), 0);
  const goalImpactNote =
    activeGoalsShortfall <= 0
      ? "تمامی اهداف فعلی تأمین شده‌اند."
      : end.liquidityToman >= activeGoalsShortfall
        ? "نقدینگی پایانی پوشش کامل کسری اهداف فعلی را دارد."
        : maxDeficit > 0
          ? "کسری نقدینگی در این سناریو تحقق اهداف مالی را به تعویق می‌اندازد."
          : "تحقق اهداف نیاز به تداوم جریان پس‌انداز پس از افق سناریو دارد.";

  const riskLevel: ScenarioResult["riskLevel"] =
    maxDeficit > 0 || projectedRunway < 2 ? "high" : projectedRunway < 4 || end.debtToman > baseDebt * 1.25 ? "medium" : "low";

  const strengths: string[] = [];
  const risks: string[] = [];
  if (end.netWorthToman > baseNetWorth) {
    strengths.push(`افزایش ارزش خالص دارایی به میزان ${(end.netWorthToman - baseNetWorth).toLocaleString("fa-IR")} تومان.`);
  }
  if (end.debtToman < baseDebt) {
    strengths.push(`کاهش بدهی کل به میزان ${(baseDebt - end.debtToman).toLocaleString("fa-IR")} تومان.`);
  }
  if (projectedRunway >= 6) {
    strengths.push(`حفظ پوشش هزینه‌ها (Runway) برای ${projectedRunway.toLocaleString("fa-IR")} ماه.`);
  }
  if (maxDeficit > 0) {
    risks.push(`احتمال کسری نقدینگی تا سقف ${maxDeficit.toLocaleString("fa-IR")} تومان در طول دوره.`);
  }
  if (projectedRunway < 3) {
    risks.push(`کاهش ذخیره نقدینگی به ${projectedRunway.toLocaleString("fa-IR")} ماه هزینه.`);
  }
  if (strengths.length === 0) strengths.push("پایداری نسبی ساختار دارایی در طول افق بررسی‌شده.");
  if (risks.length === 0) risks.push("ریسک بحرانی نقدینگی در این سناریو مشاهده نشد.");

  return {
    title: input.title,
    horizonMonths: horizon,
    baseline: {
      netWorthToman: baseNetWorth,
      liquidityToman: baseLiquidity,
      portfolioToman: round(basePortfolio),
      debtToman: baseDebt,
      runwayMonths: baseRunway,
    },
    projected: {
      netWorthToman: end.netWorthToman,
      liquidityToman: end.liquidityToman,
      portfolioToman: end.portfolioToman,
      debtToman: end.debtToman,
      totalOutflowToman: round(totalOutflow),
      runwayMonths: projectedRunway,
      deficitToman: round(maxDeficit),
      goalImpactNote,
    },
    deltaFromBaseline: {
      netWorthDeltaToman: round(end.netWorthToman - baseNetWorth),
      liquidityDeltaToman: round(end.liquidityToman - baseLiquidity),
      debtDeltaToman: round(end.debtToman - baseDebt),
      runwayDeltaMonths: Math.round((projectedRunway - baseRunway) * 10) / 10,
    },
    riskLevel,
    strengths,
    risks,
    timeline,
  };
}

export function buildDefaultScenarioPresets(s: FinancialSnapshot): ScenarioInput[] {
  const avgExp = Math.max(s.cashflow.avgMonthlyExpenseToman, s.cashflow.currentMonth.expenseToman, 10_000_000);
  return [
    {
      title: "سناریوی محافظه‌کارانه (بیکاری ۳ ماهه + افت ۱۵٪ رمزارز)",
      horizonMonths: 6,
      unemploymentMonths: 3,
      monthlyExpenseDeltaToman: round(avgExp * 0.1),
      usdRateShiftPct: 10,
      cryptoShiftPct: -15,
      goldShiftPct: 5,
    },
    {
      title: "سناریوی میانه (تداوم وضع موجود)",
      horizonMonths: 6,
      usdRateShiftPct: 5,
      cryptoShiftPct: 0,
      goldShiftPct: 5,
    },
    {
      title: "سناریوی خوش‌بینانه (افزایش ۲۰٪ درآمد + رشد ۲۰٪ پرتفوی)",
      horizonMonths: 6,
      monthlyIncomeDeltaToman: round((s.cashflow.avgMonthlyIncomeToman || avgExp) * 0.2),
      usdRateShiftPct: 8,
      cryptoShiftPct: 20,
      goldShiftPct: 15,
    },
  ];
}

export function compareFinancialScenarios(
  s: FinancialSnapshot,
  scenarios?: ScenarioInput[],
): {
  scenarios: ScenarioResult[];
  bestNetWorthTitle: string;
  safestLiquidityTitle: string;
} {
  const list = scenarios && scenarios.length >= 2 ? scenarios : buildDefaultScenarioPresets(s);
  const results = list.map((item) => runScenarioSimulation(s, item));
  const bestNw = [...results].sort((a, b) => b.projected.netWorthToman - a.projected.netWorthToman)[0];
  const safest = [...results].sort((a, b) => b.projected.runwayMonths - a.projected.runwayMonths)[0];
  return {
    scenarios: results,
    bestNetWorthTitle: bestNw?.title ?? "",
    safestLiquidityTitle: safest?.title ?? "",
  };
}

export type SavedScenarioRow = {
  id: string;
  title: string;
  description: string | null;
  inputs: ScenarioInput;
  result: ScenarioResult;
  createdAt: string;
};

export async function listSavedScenarios(userId: string): Promise<SavedScenarioRow[]> {
  await ensureScenarioSchema();
  const rows = await db
    .select()
    .from(assistantScenarios)
    .where(eq(assistantScenarios.userId, userId))
    .orderBy(desc(assistantScenarios.createdAt))
    .limit(20);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description ?? null,
    inputs: (r.inputsJson ?? {}) as ScenarioInput,
    result: (r.resultJson ?? {}) as ScenarioResult,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  }));
}

export async function saveScenario(
  userId: string,
  s: FinancialSnapshot,
  input: ScenarioInput & { description?: string | null },
): Promise<SavedScenarioRow> {
  await ensureScenarioSchema();
  const result = runScenarioSimulation(s, input);
  const [created] = await db
    .insert(assistantScenarios)
    .values({
      userId,
      title: input.title.trim().slice(0, 140),
      description: input.description?.trim().slice(0, 400) ?? null,
      inputsJson: input,
      resultJson: result,
    })
    .returning();
  return {
    id: created.id,
    title: created.title,
    description: created.description ?? null,
    inputs: (created.inputsJson ?? {}) as ScenarioInput,
    result: (created.resultJson ?? {}) as ScenarioResult,
    createdAt: created.createdAt instanceof Date ? created.createdAt.toISOString() : String(created.createdAt),
  };
}

export async function updateSavedScenario(
  userId: string,
  id: string,
  s: FinancialSnapshot,
  input: ScenarioInput & { description?: string | null },
): Promise<SavedScenarioRow> {
  await ensureScenarioSchema();
  const result = runScenarioSimulation(s, input);
  const [updated] = await db
    .update(assistantScenarios)
    .set({
      title: input.title.trim().slice(0, 140),
      description: input.description?.trim().slice(0, 400) ?? null,
      inputsJson: input,
      resultJson: result,
      updatedAt: new Date(),
    })
    .where(and(eq(assistantScenarios.id, id), eq(assistantScenarios.userId, userId)))
    .returning();
  if (!updated) throw new Error("سناریو پیدا نشد.");
  return {
    id: updated.id,
    title: updated.title,
    description: updated.description ?? null,
    inputs: (updated.inputsJson ?? {}) as ScenarioInput,
    result: (updated.resultJson ?? {}) as ScenarioResult,
    createdAt: updated.createdAt instanceof Date ? updated.createdAt.toISOString() : String(updated.createdAt),
  };
}

export async function deleteSavedScenario(userId: string, id: string): Promise<void> {
  await ensureScenarioSchema();
  await db.delete(assistantScenarios).where(and(eq(assistantScenarios.id, id), eq(assistantScenarios.userId, userId)));
}
