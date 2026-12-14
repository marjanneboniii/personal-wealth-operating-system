import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { db } from "../src/db";
import { createSchemaIfNotExists } from "../src/db/init-schema";
import { users } from "../src/db/schema";
import { createReadySession } from "./support/ready-session";
import { detectWealthIntent } from "../src/features/assistant/orchestrator";
import { buildSystemInstruction } from "../src/features/assistant/prompt";
import { buildFinancialSnapshot, invalidateSnapshot } from "../src/features/assistant/snapshot";
import { runTool, TOOL_DECLARATIONS, type ToolContext } from "../src/features/assistant/tools";
import { upsertBnplCreditLine, recordBnplPurchase } from "../src/features/planning/bnplCreditService";

let cookie: string | null = null;
mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      get: () => (cookie ? { value: cookie } : undefined),
      set: () => {},
      delete: () => {},
    }),
    headers: async () => new Headers(),
  },
});
mock.module("next/cache", { namedExports: { revalidatePath: () => {} } });

test("orchestrator routes BNPL and periodic financial report queries to the right tools", () => {
  const bnplIntent = detectWealthIntent("سقف اعتبار اسنپ‌پی و دیجی‌پی چقدره؟");
  assert.ok(
    bnplIntent.recommendedTools.includes("get_bnpl_credit_lines"),
    `expected get_bnpl_credit_lines in ${JSON.stringify(bnplIntent.recommendedTools)}`,
  );

  const reportIntent = detectWealthIntent("گزارش دوره‌ای ۶ ماهه و قدرت خرید دلاری رو تحلیل کن");
  assert.ok(reportIntent.specialties.includes("periodic_report"));
  assert.ok(
    reportIntent.recommendedTools.includes("get_periodic_financial_report"),
    `expected get_periodic_financial_report in ${JSON.stringify(reportIntent.recommendedTools)}`,
  );
});

test("TOOL_DECLARATIONS expose BNPL & periodic report capabilities", () => {
  const names = new Set(TOOL_DECLARATIONS.map((t) => t.name));
  assert.ok(names.has("get_bnpl_credit_lines"));
  assert.ok(names.has("get_periodic_financial_report"));

  const proposeDecl = TOOL_DECLARATIONS.find((t) => t.name === "propose_financial_action");
  const actionEnum = (proposeDecl?.parameters?.properties?.action_type as { enum?: string[] } | undefined)?.enum ?? [];
  assert.ok(actionEnum.includes("record_bnpl_purchase"));
});

test("assistant snapshot, system prompt, get_bnpl_credit_lines, get_periodic_financial_report, and record_bnpl_purchase validation", async () => {
  await createSchemaIfNotExists();
  const [u] = await db
    .insert(users)
    .values({ name: "bnpl-test", username: `ai-bnpl-${Math.random().toString(36).slice(2, 8)}`, role: "user" } as never)
    .returning();
  cookie = (await createReadySession(u.id)).token;
  const userId = u.id;
  invalidateSnapshot(userId);

  const line = await upsertBnplCreditLine(userId, {
    providerCode: "snapppay",
    providerName: "اسنپ‌پی",
    title: "کیف اعتباری اسنپ‌پی",
    creditLimitToman: "20000000",
  });
  await recordBnplPurchase(userId, {
    creditLineId: line.id,
    providerName: "اسنپ‌پی",
    title: "خرید هدفون",
    totalAmountToman: "8000000",
    downPaymentToman: "0",
    installmentCount: 4,
    purchaseDate: "2026-12-01",
    firstDueDate: "2027-01-01",
  });

  const snapshot = await buildFinancialSnapshot(userId, { fresh: true });
  assert.ok(snapshot.bnplSummary);
  assert.equal(snapshot.bnplSummary.activeLinesCount, 1);
  assert.equal(snapshot.bnplSummary.totalLimitToman, 20_000_000);
  assert.equal(snapshot.bnplSummary.totalUsedToman, 8_000_000);
  assert.equal(snapshot.bnplSummary.totalAvailableToman, 12_000_000);
  assert.equal(snapshot.bnplCreditLines?.length, 1);
  assert.equal(snapshot.bnplCreditLines?.[0]?.utilizationPct, 40);

  const prompt = buildSystemInstruction(snapshot, [], {
    intent: {
      specialties: ["periodic_report", "debt_optimization"],
      isComplexAnalysis: true,
      recommendedTools: ["get_periodic_financial_report", "get_bnpl_credit_lines"],
      routingNote: "test",
    },
  });
  assert.ok(prompt.includes("get_bnpl_credit_lines"));
  assert.ok(prompt.includes("get_periodic_financial_report"));
  assert.ok(prompt.includes("record_bnpl_purchase"));

  const ctx: ToolContext = {
    userId,
    snapshot,
    proposals: [],
    purchaseCards: [],
    actionProposals: [],
    memoryChanged: false,
  };

  const bnplRes = await runTool("get_bnpl_credit_lines", {}, ctx);
  assert.equal(bnplRes.count, 1);
  assert.equal((bnplRes.summary as { totalAvailableToman: number }).totalAvailableToman, 12_000_000);

  const reportRes = await runTool("get_periodic_financial_report", { period_months: 3 }, ctx);
  assert.equal(reportRes.periodMonths, 3);
  assert.ok("aggregate" in reportRes);
  assert.ok("monthlySeries" in reportRes);
  assert.ok("expenseTrajectory" in reportRes);
  assert.ok("bankEngineering" in reportRes);
  assert.ok("stablecoinEngineering" in reportRes);
  assert.ok("fxMacroEngineering" in reportRes);
  assert.ok("groupPurchasingPower" in reportRes);
  assert.equal("rows" in (reportRes.aggregate as Record<string, unknown>), false);

  const badValidation = await runTool(
    "propose_financial_action",
    {
      action_type: "record_bnpl_purchase",
      title: "ثبت خرید",
      summary: "تست اعتبارسنجی",
      payload: {
        title: "خرید تست",
        totalAmountToman: 5_000_000,
        downPaymentToman: 5_000_000,
      },
    },
    ctx,
  );
  assert.ok(typeof badValidation.error === "string" && badValidation.error.includes("downPaymentToman"));
  cookie = null;
});
