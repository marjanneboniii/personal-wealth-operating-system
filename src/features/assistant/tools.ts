import crypto from "node:crypto";
import { Type, type FunctionDeclaration } from "@google/genai";
import { and, asc, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { commodityItems, commodityPriceRecords, journalEntries, marketReferenceQuotes, purchaseDecisions, wallexAssetCatalog } from "@/db/schema";
import { Decimal } from "@/domain/decimal";
import { getAnalyticsSummary } from "@/features/analytics/service";
import { listSmsDrafts } from "@/features/bankImport/sms";
import { listPurchaseCases } from "@/features/budgets/purchaseCaseService";
import { listCheques } from "@/features/cheques/service";
import { listDeposits } from "@/features/deposits/service";
import { getFxRateHistory } from "@/features/fx/rates";
import { buildPeriodFinancialReport, parseReportPeriod, reportPeriodWindow } from "@/features/ledger/periodReport";
import { getRealizedPnl, getTransactions } from "@/features/ledger/queries";
import { getCategoryById, getFlowByCategory, listCategoryTree, type CategoryRow } from "@/features/categories/service";
import { getLiquidityOverview, listFundingFlows } from "@/features/liquidity/service";
import { listBnplCreditLines } from "@/features/planning/bnplCreditService";
import { listDebts, listInstallmentSchedule } from "@/features/planning/service";
import { getCurrentNetWorth } from "@/features/portfolio/service";
import { isStablecoinSymbol } from "@/lib/stablecoins";
import { setEmploymentProfile, setFinancialProfile, type EmploymentStatus, type RiskTolerance } from "@/features/preferences/service";
import { listPropertyEconomics } from "@/features/properties/service";
import { listRecurringPayments } from "@/features/recurring/service";
import { reconcileMismatches } from "@/features/reconcile/service";
import { getInflationDashboard } from "@/features/inflation/service";
import { listVehicleOverview } from "@/features/vehicles/service";
import { JALALI_MONTHS, recentJalaliMonths, todayIso, toJalali } from "@/lib/format";
import { evaluatePurchase, type CommodityPriceHistory, type PurchaseUrgency } from "./purchaseAdvisor";
import { invalidateSnapshot, txToman, type FinancialSnapshot } from "./snapshot";
import { createAgentProposal, type AgentActionType } from "./proposals";
import { addMemory, deleteMemory, type AgentProposalMeta, type MemoryKind, type PurchaseCardMeta, type RecategorizeProposal } from "./store";
import {
  computeAdvancedPortfolioIntelligence,
  computeDebtOptimization,
  computeGoalAndFamilyFunding,
  computeMonthlyWealthReview,
  computeSmartFinancingOptions,
  computeWealthStrategy,
} from "./wealthEngine";
import { compareFinancialScenarios, type ScenarioInput } from "./scenarioStudio";
import {
  createFinancialDecision,
  listFinancialDecisions,
  reviewDueDecisions,
  updateFinancialDecisionOutcome,
  type DecisionCategory,
  type FinancialDecisionRecord,
} from "./decisionIntelligence";

/**
 * Tools the model may call to look deeper than the summary snapshot.
 *
 * Every executor runs with the AUTHENTICATED user's id, fixed by the server —
 * the model can never name a user, and every read goes through the same
 * tenant-scoped services the pages use. No tool ever posts to the ledger or
 * sells assets automatically; purchase actions require explicit user approval.
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_transactions",
    description:
      "Search the user's posted transactions. Use it for questions about specific spending, merchants, descriptions, duplicates, or to inspect transactions before suggesting a category. Returns at most 60 rows, newest first; amounts in Toman.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        from: { type: Type.STRING, description: "Start date, ISO YYYY-MM-DD (Gregorian). Default: 30 days ago." },
        to: { type: Type.STRING, description: "End date inclusive, ISO YYYY-MM-DD. Default: today." },
        type: {
          type: Type.STRING,
          description: "Entry type filter.",
          enum: ["expense", "income", "transfer", "debt_repayment", "buy", "sell", "fx", "adjustment"],
        },
        query: { type: Type.STRING, description: "Text that must appear in the description (merchant, keyword)." },
        category: { type: Type.STRING, description: "Category or category-group name to filter by (substring match)." },
        min_toman: { type: Type.NUMBER, description: "Only transactions of at least this many Toman." },
        max_toman: { type: Type.NUMBER, description: "Only transactions of at most this many Toman." },
        limit: { type: Type.INTEGER, description: "Max rows (1-60). Default 40." },
      },
    },
  },
  {
    name: "get_category_history",
    description: "Monthly totals per category group for the last N Jalali months (current month included, partial). Use for trends and month-over-month comparisons.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        months: { type: Type.INTEGER, description: "Number of months, 2-12. Default 6." },
        kind: { type: Type.STRING, enum: ["expense", "income"], description: "Default expense." },
      },
    },
  },
  {
    name: "get_installment_schedule",
    description: "Every unpaid installment (payable and receivable) due within the next N months, grouped by month. Use for the obligations calendar and cash-pressure questions.",
    parameters: {
      type: Type.OBJECT,
      properties: { months: { type: Type.INTEGER, description: "Horizon in months, 1-24. Default 6." } },
    },
  },
  {
    name: "list_categories",
    description: "The user's category tree (leaf ids, names and their group). Call before propose_recategorization to get a valid category_id.",
    parameters: {
      type: Type.OBJECT,
      properties: { kind: { type: Type.STRING, enum: ["expense", "income"], description: "Default expense." } },
    },
  },
  {
    name: "propose_recategorization",
    description:
      "Record a SUGGESTION to move one transaction to another category. Nothing changes until the user approves it in the UI. Only suggest when the evidence (description, amount, similar transactions) supports it; state confidence honestly. Max 10 per answer.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        entry_id: { type: Type.STRING, description: "Transaction id from search_transactions." },
        category_id: { type: Type.STRING, description: "Target leaf category id from list_categories." },
        confidence: { type: Type.NUMBER, description: "0..1 — how sure you are." },
        reason: { type: Type.STRING, description: "One short sentence, in the user's language, why." },
      },
      required: ["entry_id", "category_id", "confidence", "reason"],
    },
  },
  {
    name: "save_memory",
    description:
      "Remember a durable fact the user stated about themselves: a financial goal, a preference, a constraint (e.g. 'rent is fixed, cannot be reduced'), or a fact the data cannot show. Never store numbers that the app's data already holds (balances, totals) — those must always be read fresh.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: { type: Type.STRING, enum: ["goal", "preference", "constraint", "fact"] },
        content: { type: Type.STRING, description: "One short sentence." },
      },
      required: ["kind", "content"],
    },
  },
  {
    name: "delete_memory",
    description: "Forget a remembered note that the user says is wrong or no longer true (id from the memory list). Save the corrected version with save_memory.",
    parameters: { type: Type.OBJECT, properties: { id: { type: Type.STRING } }, required: ["id"] },
  },
  {
    name: "evaluate_purchase",
    description:
      "Run the deterministic Purchase Advisor for any item or product the user is considering buying (budgeted or unbudgeted). Checks whether it is already in budgets/plans, assesses liquidity, runway, obligations, data completeness/freshness, and prioritizes real bank/USDT/USDC wallet sources with estimated fees. Renders a structured 7-section advisor card in the UI. NEVER invent estimated_toman — omit if the user did not provide a price.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Name of the item or product in Persian (e.g. 'ماشین لباسشویی')." },
        estimated_toman: { type: Type.NUMBER, description: "Approximate price in Toman provided by the user. Omit if unknown." },
        urgency: { type: Type.STRING, enum: ["critical", "high", "medium", "low"], description: "Urgency level extracted from the user's message." },
        reason: { type: Type.STRING, description: "Short reason for the purchase stated by the user." },
        current_item_broken: { type: Type.BOOLEAN, description: "True if the user's current appliance/item is broken or unusable." },
        repair_cost_toman: { type: Type.NUMBER, description: "Estimated repair cost in Toman if mentioned." },
        cheaper_alternative_toman: { type: Type.NUMBER, description: "Price of a cheaper acceptable alternative in Toman if mentioned." },
        can_defer_months: { type: Type.INTEGER, description: "Number of months the purchase could be deferred (e.g. 1-3) if mentioned." },
        custom_usd_rate_toman: { type: Type.NUMBER, description: "User-provided USD/USDT to Toman rate if they specified one." },
      },
      required: ["title"],
    },
  },
  {
    name: "update_employment_status",
    description:
      "Save the user's verified current employment status and active monthly income in Toman (0 when unemployed) so future purchase and cash-flow analyses never rely on stale past income.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: { type: Type.STRING, enum: ["unemployed", "temporary_contract", "stable", "self_employed", "unknown"] },
        active_monthly_income_toman: { type: Type.NUMBER, description: "Verified active monthly income in Toman (0 when unemployed)." },
      },
      required: ["status"],
    },
  },
  {
    name: "list_saved_purchases",
    description: "List the user's saved purchase decisions (considering, deferred, budgeted) so they can revisit postponed items.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_liquidity_flows",
    description:
      "Read live bank free balance (after pending issued cheques and earmarked goals), exchange Toman, stablecoins, and all active/historical 3-step liquidity funding flows (FX sale -> bank transfer -> expense/installment/cheque).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          enum: ["planned", "converted", "transferred", "paid", "cancelled"],
          description: "Optional status filter.",
        },
      },
    },
  },
  {
    name: "get_purchase_cases",
    description:
      "List unified multi-leg purchase cases (cash, asset sale, installment/loan, Sayad cheque) including return status and installment counts.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "list_cheques",
    description:
      "List the user's issued and received cheques (pending, cleared, bounced, cancelled) with Sayad IDs, due dates, and funding flow status.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          enum: ["pending", "cleared", "bounced", "cancelled"],
          description: "Optional status filter.",
        },
      },
    },
  },
  {
    name: "get_debts_and_deposits",
    description:
      "Return full details of active debts/loans/receivables and bank deposits/funds (principal, interest rates, maturity dates, remaining balances).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "list_pending_sms_drafts",
    description:
      "List unreviewed bank SMS inbox drafts waiting for user import confirmation (amount, date, counterparty/note, suggested account).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_portfolio_analytics",
    description:
      "Return portfolio-level analytics: cumulative growth, asset-class attribution, benchmarks, and risk metrics (drawdown, volatility, Sharpe-like ratios).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "list_accounts",
    description:
      "List the user's active bank, cash, exchange, and stablecoin accounts with their exact UUID `accountId`, balances in native units and Toman, and flags (`spendFrom`, `isTradingMargin`, `restrictedToman`). Call this BEFORE proposing actions that need an `accountId`.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_recurring_payments",
    description:
      "List recurring bills, detected monthly subscriptions, active insurance premiums, and the 12-month recurring obligations schedule.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_reconciliation_status",
    description:
      "List bank/wallet accounts whose latest reported bank balance disagrees with the ledger, including `checkpointId`, `accountId`, `difference`, and `asOf`.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_inflation_summary",
    description:
      "Return the user's Personal Inflation Tracker summary (6-month basket inflation, top rising items, and observation count).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_physical_assets",
    description:
      "Return real estate properties and vehicles owned by the user: current & purchase values, 12-month rent/maintenance costs, gross/net yields, monthly vehicle cost, and upcoming vehicle due dates.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "simulate_what_if",
    description:
      "Run a deterministic what-if financial simulation (without saving anything) to check the impact of an extra monthly expense/income, a one-time expense, a USD/IRT rate change, selling a physical asset (to cash, stablecoin, or interest-bearing deposit), or taking a new loan (computing monthly PMT installment) on runway, monthly net cashflow, and convertible liquidity.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        extra_monthly_expense_toman: { type: Type.NUMBER, description: "Additional recurring monthly expense in Toman (e.g. new installment or rent hike)." },
        extra_monthly_income_toman: { type: Type.NUMBER, description: "Additional recurring monthly income in Toman." },
        one_time_expense_toman: { type: Type.NUMBER, description: "One-time purchase or outflow in Toman." },
        usd_rate_change_pct: { type: Type.NUMBER, description: "Hypothetical USD/IRT rate change in percent (e.g. 20 for +20%, -10 for -10%)." },
        sell_asset_toman: { type: Type.NUMBER, description: "Proceeds in Toman from selling a physical/illiquid asset (e.g. car, property, gold)." },
        convert_proceeds_to: { type: Type.STRING, enum: ["bank_cash", "stablecoin", "deposit"], description: "Where asset sale proceeds go. Default bank_cash." },
        deposit_annual_rate_pct: { type: Type.NUMBER, description: "Annual deposit interest rate (%) when convert_proceeds_to is 'deposit'." },
        new_loan_amount_toman: { type: Type.NUMBER, description: "Principal amount of a hypothetical new loan in Toman." },
        new_loan_annual_rate_pct: { type: Type.NUMBER, description: "Annual interest rate (%) of the new loan (e.g. 23)." },
        new_loan_term_months: { type: Type.INTEGER, description: "Repayment term in months for the new loan (e.g. 12, 24, 36)." },
        horizon_months: { type: Type.INTEGER, description: "Simulation horizon in months (1-12). Default 6." },
      },
    },
  },
  {
    name: "get_market_rates",
    description:
      "Return the user's live USD/IRT rate plus latest market reference quotes (FX, gold, coins) and active crypto/stablecoin/gold catalog prices (both Toman `priceTmn` and Tether `priceUsdt`). Supports optional `query` (e.g. 'USD', 'BTC', 'USDT', 'طلا', 'سکه') and `kind` filter.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Optional symbol or Persian/Latin name filter (e.g. 'BTC', 'USDT', 'طلا', 'EUR')." },
        kind: { type: Type.STRING, enum: ["all", "fx", "crypto", "stablecoin", "gold"], description: "Optional category filter. Default 'all'." },
      },
    },
  },
  {
    name: "update_financial_profile",
    description:
      "Save the user's structured financial profile preferences: minimum emergency bank cash floor in Toman, risk tolerance (`conservative` | `moderate` | `aggressive`), and preferred asset liquidation order (`bank_cash`, `exchange_toman`, `stablecoin`, `gold`, `crypto`, `deposit`, `property_vehicle`).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        emergency_cash_floor_toman: { type: Type.NUMBER, description: "Minimum bank cash floor in Toman to preserve (0 or positive number)." },
        risk_tolerance: { type: Type.STRING, enum: ["conservative", "moderate", "aggressive", "unknown"], description: "User risk appetite." },
        liquidation_priority: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Ordered asset liquidation priority (e.g. ['bank_cash', 'exchange_toman', 'stablecoin', 'gold', 'crypto', 'deposit', 'property_vehicle']).",
        },
      },
    },
  },
  {
    name: "propose_financial_action",
    description:
      "Create a human-in-the-loop financial action proposal for the user to explicitly approve or reject in the UI. NEVER mutates the ledger or database until the user clicks Approve. Always fetch real UUIDs first (`list_accounts`, `get_liquidity_flows`, `list_cheques`, `get_reconciliation_status`, `list_pending_sms_drafts`).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action_type: {
          type: Type.STRING,
          enum: [
            "create_liquidity_flow",
            "execute_liquidity_fx",
            "execute_liquidity_transfer",
            "execute_liquidity_expense",
            "pay_installment",
            "import_bank_sms",
            "record_transaction",
            "create_budget",
            "update_budget",
            "clear_cheque",
            "reconcile_adjust",
            "record_bnpl_purchase",
          ],
          description: "Type of financial action to propose.",
        },
        title: { type: Type.STRING, description: "Short Persian title (max 140 chars) for the approval card." },
        summary: { type: Type.STRING, description: "Clear Persian explanation of what will be recorded upon approval (max 600 chars)." },
        payload: {
          type: Type.OBJECT,
          description: "Structured parameters required for execution (e.g. accountId, amountToman, targetToman, flowId, installmentId, chequeId, checkpointId, budgetId, name, etc.).",
        },
        impact_preview: {
          type: Type.OBJECT,
          description: "Optional summary of expected balance/obligation impact shown to the user.",
        },
        idempotency_key: { type: Type.STRING, description: "Optional deduplication key." },
      },
      required: ["action_type", "title", "summary"],
    },
  },
  {
    name: "get_wealth_strategy",
    description:
      "Run the deterministic Wealth Strategy Engine: calculates net worth structure, 4 liquidity tiers, asset-to-debt ratio, USD dependency, concentration alerts, personalized target asset allocation %, rebalancing method comparison, and top strategic priorities.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_advanced_portfolio_intelligence",
    description:
      "Run the deterministic Portfolio Intelligence Engine across crypto, stablecoins, gold/coins, foreign stocks, and Iran market funds: decomposes every asset's return into dual-currency USD vs Toman (separating pure asset price effect from FX rate effect), plus benchmarks and concentration risk.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "optimize_debt_repayment",
    description:
      "Compare 5 deterministic debt repayment strategies (Avalanche, Snowball, Current Schedule, Partial Payoff, Hold USD & Pay Installments), prioritize debts by penalty/rate, and assess new loan capacity.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        extra_monthly_payment_toman: {
          type: Type.NUMBER,
          description: "Optional extra monthly payment in Toman toward debt reduction. Default 0.",
        },
      },
    },
  },
  {
    name: "compare_financing_options",
    description:
      "Compare 6 deterministic financing methods for a planned purchase or payment (Bank Cash, Stablecoin Sale, Other Asset Sale, Sayad Cheques, Installments/BNPL, Hybrid Split) including fees, monthly pressure, new debt, and post-purchase emergency buffer. Never defaults to selling stablecoins if safe bank cash covers it.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Item or payment title in Persian." },
        amount_toman: { type: Type.NUMBER, description: "Total required amount in Toman (> 0)." },
        down_payment_toman: { type: Type.NUMBER, description: "Optional upfront down payment in Toman for installments." },
        installment_months: { type: Type.INTEGER, description: "Optional installment term in months (2-36). Default 6." },
        annual_interest_pct: { type: Type.NUMBER, description: "Optional annual interest rate (%) for installments. Default 24." },
        cheque_count: { type: Type.INTEGER, description: "Optional number of Sayad cheques (1-6). Default 3." },
      },
      required: ["title", "amount_toman"],
    },
  },
  {
    name: "compare_financial_scenarios",
    description:
      "Run and compare multiple multi-month financial scenarios side by side (e.g. conservative/unemployment/FX shock vs baseline vs optimistic, or custom scenarios with income/expense/crypto/gold/loan/purchase/goal levers).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        scenarios: {
          type: Type.ARRAY,
          description: "Optional list of 2-4 custom scenario objects (title, horizonMonths, unemploymentMonths, monthlyIncomeDeltaToman, monthlyExpenseDeltaToman, usdRateShiftPct, cryptoShiftPct, goldShiftPct, oneTimePurchaseToman, newLoanPrincipalToman, debtPayoffToman). If omitted, compares 3 default presets.",
          items: { type: Type.OBJECT },
        },
      },
    },
  },
  {
    name: "analyze_goal_funding",
    description:
      "Run the Goal & Family Funding Optimizer across all active goals and reserve/emergency/family_support funds: calculates shortfalls, horizon classification, monthly surplus allocation, conflicts, and estimated months to reach each goal.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "generate_monthly_wealth_review",
    description:
      "Generate the 7-section deterministic Monthly Wealth Review (wealth change, income/expense & spikes, budget pace, portfolio P&L, debt progress, goal progress, next-month forecast) plus top 3 prioritized actions.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        month_start: { type: Type.STRING, description: "Optional Gregorian YYYY-MM-DD start of target Jalali month. Defaults to current month." },
      },
    },
  },
  {
    name: "manage_financial_decision",
    description:
      "Read, record, update, or review due structured financial decisions in the Decision Intelligence memory (`create`, `update_outcome`, `list`, `review_due`) to track rationale, expected vs actual outcomes, and learned preferences.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        operation: {
          type: Type.STRING,
          enum: ["create", "update_outcome", "list", "review_due"],
          description: "Operation to perform.",
        },
        decision_id: { type: Type.STRING, description: "Required for update_outcome." },
        title: { type: Type.STRING, description: "Decision title (for create)." },
        category: {
          type: Type.STRING,
          enum: ["purchase", "sell_hold", "invest_exit", "loan", "debt_payoff", "budget_change", "allocation", "goal_funding", "portfolio"],
        },
        options_considered: { type: Type.ARRAY, items: { type: Type.STRING } },
        chosen_option: { type: Type.STRING },
        reason: { type: Type.STRING },
        amount_toman: { type: Type.NUMBER },
        asset_symbol: { type: Type.STRING },
        expected_outcome: { type: Type.STRING },
        review_date: { type: Type.STRING, description: "ISO YYYY-MM-DD date to revisit this decision." },
        status: { type: Type.STRING, enum: ["active", "executed", "deferred", "reviewed", "cancelled"] },
        actual_outcome: { type: Type.STRING },
        outcome_variance_note: { type: Type.STRING },
        was_as_expected: { type: Type.STRING, enum: ["yes", "partial", "no", "unknown"] },
      },
      required: ["operation"],
    },
  },
  {
    name: "get_bnpl_credit_lines",
    description:
      "List all active BNPL / credit-line services (SnappPay, Digipay, Tara, Lendo, etc.) with credit limit, used amount, available credit, utilization %, active purchases count, and next installment due date/amount.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_periodic_financial_report",
    description:
      "Compute the comprehensive periodic financial report (1, 3, 6, 9, or 12 Jalali months) with aggregated income/expense/savings, monthly series, expense trajectory, bank engineering, stablecoin engineering, FX macro purchasing-power impact, and group inflation.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        period_months: {
          type: Type.INTEGER,
          description: "Report window length in Jalali months: 1, 3, 6, 9, or 12. Default 1.",
        },
        month: {
          type: Type.STRING,
          description: "Optional end Jalali month as YYYY-MM (e.g. '1405-09'). Defaults to current Jalali month.",
        },
      },
    },
  },
];

export type ToolContext = {
  userId: string;
  conversationId?: string;
  snapshot: FinancialSnapshot;
  proposals: RecategorizeProposal[];
  purchaseCards?: PurchaseCardMeta[];
  actionProposals?: AgentProposalMeta[];
  memoryChanged: boolean;
};

const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : dflt;
};
const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);

export async function runTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  try {
    switch (name) {
      case "search_transactions":
        return await searchTransactions(args, ctx);
      case "get_category_history":
        return await categoryHistory(args, ctx);
      case "get_installment_schedule":
        return await installmentSchedule(args, ctx);
      case "list_categories":
        return await categories(args, ctx);
      case "propose_recategorization":
        return await propose(args, ctx);
      case "save_memory": {
        const kind = String(args.kind) as MemoryKind;
        if (!["goal", "preference", "constraint", "fact"].includes(kind)) return { error: "invalid kind" };
        const m = await addMemory(ctx.userId, kind, String(args.content ?? ""));
        ctx.memoryChanged = ctx.memoryChanged || m != null;
        return m ? { saved: true, id: m.id } : { saved: false, reason: "empty or already remembered" };
      }
      case "delete_memory": {
        const id = String(args.id ?? "");
        if (!UUID.test(id)) return { error: "invalid id" };
        await deleteMemory(ctx.userId, id);
        ctx.memoryChanged = true;
        return { deleted: true };
      }
      case "evaluate_purchase":
        return await runEvaluatePurchase(args, ctx);
      case "update_employment_status":
        return await runUpdateEmployment(args, ctx);
      case "list_saved_purchases":
        return await runListSavedPurchases(ctx);
      case "get_liquidity_flows":
        return await runGetLiquidityFlows(args, ctx);
      case "get_purchase_cases":
        return await runGetPurchaseCases(ctx);
      case "list_cheques":
        return await runListCheques(args, ctx);
      case "get_debts_and_deposits":
        return await runGetDebtsAndDeposits(ctx);
      case "list_pending_sms_drafts":
        return await runListPendingSmsDrafts(ctx);
      case "get_portfolio_analytics":
        return await runGetPortfolioAnalytics(ctx);
      case "list_accounts":
        return await runListAccounts(ctx);
      case "get_recurring_payments":
        return await runGetRecurringPayments(ctx);
      case "get_reconciliation_status":
        return await runGetReconciliationStatus(ctx);
      case "get_inflation_summary":
        return await runGetInflationSummary(ctx);
      case "get_physical_assets":
        return await runGetPhysicalAssets(ctx);
      case "get_market_rates":
        return await runGetMarketRates(args, ctx);
      case "update_financial_profile":
        return await runUpdateFinancialProfile(args, ctx);
      case "simulate_what_if":
        return runSimulateWhatIf(args, ctx);
      case "propose_financial_action":
        return await runProposeFinancialAction(args, ctx);
      case "get_wealth_strategy":
        return computeWealthStrategy(ctx.snapshot) as unknown as Record<string, unknown>;
      case "get_advanced_portfolio_intelligence":
        return (await computeAdvancedPortfolioIntelligence(ctx.userId, ctx.snapshot)) as unknown as Record<string, unknown>;
      case "optimize_debt_repayment":
        return computeDebtOptimization(ctx.snapshot, Math.max(0, Number(args.extra_monthly_payment_toman) || 0)) as unknown as Record<string, unknown>;
      case "compare_financing_options":
        return runCompareFinancingOptions(args, ctx);
      case "compare_financial_scenarios":
        return runCompareFinancialScenarios(args, ctx);
      case "analyze_goal_funding":
        return (await computeGoalAndFamilyFunding(ctx.userId, ctx.snapshot)) as unknown as Record<string, unknown>;
      case "generate_monthly_wealth_review":
        return (await computeMonthlyWealthReview(
          ctx.userId,
          ctx.snapshot,
          typeof args.month_start === "string" && ISO.test(args.month_start) ? args.month_start : undefined,
        )) as unknown as Record<string, unknown>;
      case "manage_financial_decision":
        return await runManageFinancialDecision(args, ctx);
      case "get_bnpl_credit_lines":
        return await runGetBnplCreditLines(ctx);
      case "get_periodic_financial_report":
        return await runGetPeriodicFinancialReport(args, ctx);
      default:
        return { error: `unknown tool ${name}` };
    }
  } catch (e) {
    console.error("[assistant] tool failed:", name, e instanceof Error ? e.message : e);
    return { error: "tool failed; answer from the summary data and say this detail could not be loaded" };
  }
}

async function searchTransactions(args: Record<string, unknown>, ctx: ToolContext) {
  const today = todayIso();
  const from = typeof args.from === "string" && ISO.test(args.from) ? args.from : addDays(today, -30);
  const to = typeof args.to === "string" && ISO.test(args.to) ? args.to : today;
  const limit = clampInt(args.limit, 1, 60, 40);
  const query = typeof args.query === "string" ? args.query.trim().slice(0, 60) : "";
  const category = typeof args.category === "string" ? args.category.trim() : "";
  const minToman = Number(args.min_toman) || 0;
  const maxTomanRaw = Number(args.max_toman);
  const maxToman = Number.isFinite(maxTomanRaw) && maxTomanRaw > 0 ? maxTomanRaw : Infinity;
  const type = typeof args.type === "string" && /^[a-z_]{2,20}$/.test(args.type) ? args.type : undefined;
  const hasClientFilter = Boolean(category || minToman > 0 || maxToman < Infinity);
  const fetchLimit = hasClientFilter ? 1500 : limit;
  const rows = await getTransactions({ userId: ctx.userId, from, to, type, q: query || undefined, limit: fetchLimit });
  const rate = ctx.snapshot.usdToToman;
  const filtered = rows
    .map((t) => {
      const assetLeg = t.lines.find((l) => l.accountType === "asset" && Number(l.quantity) < 0) ?? t.lines.find((l) => l.accountType === "asset");
      return {
        id: t.id,
        date: t.entryDate,
        type: t.type,
        description: (t.description ?? "").slice(0, 90),
        amountToman: txToman(t, rate),
        category: t.categoryName ?? null,
        group: t.categoryParentName ?? null,
        account: assetLeg?.account ?? null,
        reviewed: t.reviewed,
      };
    })
    .filter((t) => !category || `${t.category ?? ""} ${t.group ?? ""}`.includes(category))
    .filter((t) => t.amountToman >= minToman && t.amountToman <= maxToman);
  const out = filtered.slice(0, limit);
  return {
    from,
    to,
    count: out.length,
    truncated: filtered.length > limit || (hasClientFilter && rows.length >= fetchLimit),
    transactions: out,
  };
}

async function categoryHistory(args: Record<string, unknown>, ctx: ToolContext) {
  const months = clampInt(args.months, 2, 12, 6);
  const kind = args.kind === "income" ? "income" : "expense";
  const rate = ctx.snapshot.usdToToman;
  const today = todayIso();
  const buckets = recentJalaliMonths(months, today);
  const results = await Promise.all(
    buckets.map((b) => getFlowByCategory(1, ctx.userId, kind, { from: b.start, to: b.end > today ? addDays(today, 1) : b.end })),
  );
  return {
    kind,
    months: buckets.map((b, i) => {
      const groups = new Map<string, number>();
      for (const r of results[i]) {
        const toman = r.entries > 0 && r.entriesWithSnap === r.entries ? Number(r.totalToman) : Number(r.total) * rate;
        const g = r.parentName ?? r.name;
        groups.set(g, (groups.get(g) ?? 0) + toman);
      }
      return {
        monthStart: b.start,
        partial: b.end > today,
        totalToman: Math.round([...groups.values()].reduce((s, v) => s + v, 0)),
        groups: Object.fromEntries([...groups.entries()].sort((a, c) => c[1] - a[1]).map(([k, v]) => [k, Math.round(v)])),
      };
    }),
  };
}

async function installmentSchedule(args: Record<string, unknown>, ctx: ToolContext) {
  const months = clampInt(args.months, 1, 24, 6);
  const today = todayIso();
  const end = addDays(today, months * 31);
  const { rows } = await listInstallmentSchedule(ctx.userId);
  const open = rows.filter((r) => r.status !== "paid" && r.dueDate <= end && Number(r.dueToman) > 0);
  const byMonth = new Map<string, { label: string; payableToman: number; receivableToman: number; items: unknown[] }>();
  for (const r of open) {
    const j = toJalali(r.dueDate);
    const key = `${j.y}-${String(j.m).padStart(2, "0")}`;
    const label = `${JALALI_MONTHS[j.m - 1]} ${j.y}`;
    const b = byMonth.get(key) ?? { label, payableToman: 0, receivableToman: 0, items: [] };
    const toman = Math.round(Number(r.dueToman));
    if (r.direction === "receivable") b.receivableToman += toman;
    else b.payableToman += toman;
    b.items.push({ id: r.id, date: r.dueDate, title: r.title, toman, direction: r.direction, overdue: r.dueDate < today });
    byMonth.set(key, b);
  }
  return { horizonEnd: end, months: Object.fromEntries([...byMonth.entries()].sort()) };
}

async function categories(args: Record<string, unknown>, ctx: ToolContext) {
  const kind = args.kind === "income" ? "income" : "expense";
  const tree = await listCategoryTree(ctx.userId, kind);
  return {
    kind,
    groups: tree.map((g) => ({
      group: g.name,
      leaves: (g.children.length ? g.children : [g]).filter((c) => c.nature === "cash").map((c) => ({ id: c.id, name: c.name, rule: c.description?.slice(0, 80) ?? undefined })),
    })),
  };
}

/** Validates a suggestion against the same rules the apply step enforces, so the UI never offers one that would be refused. */
export async function validateRecategorization(userId: string, entryId: string, categoryId: string): Promise<{ ok: true; entry: { type: string; categoryId: string | null }; category: CategoryRow; from: CategoryRow | null } | { ok: false; error: string }> {
  if (!UUID.test(entryId) || !UUID.test(categoryId)) return { ok: false, error: "invalid id" };
  const [entry] = await db
    .select({ id: journalEntries.id, type: journalEntries.type, status: journalEntries.status, categoryId: journalEntries.categoryId })
    .from(journalEntries)
    .where(and(eq(journalEntries.id, entryId), eq(journalEntries.userId, userId)))
    .limit(1);
  if (!entry) return { ok: false, error: "transaction not found" };
  if (entry.status !== "posted") return { ok: false, error: "transaction is not posted" };
  if (entry.type !== "expense" && entry.type !== "income") return { ok: false, error: "only expense/income transactions carry a category" };
  const category = await getCategoryById(categoryId, userId);
  if (!category || !category.isActive) return { ok: false, error: "category not found" };
  if (category.kind !== entry.type) return { ok: false, error: `category kind ${category.kind} does not match transaction type ${entry.type}` };
  if (category.nature !== "cash") return { ok: false, error: "non-cash categories cannot be assigned here" };
  const from = entry.categoryId ? await getCategoryById(entry.categoryId, userId) : null;
  if (from && from.nature !== "cash") return { ok: false, error: "transaction is in a non-cash category" };
  if (entry.categoryId === categoryId) return { ok: false, error: "already in that category" };
  return { ok: true, entry, category, from };
}

async function propose(args: Record<string, unknown>, ctx: ToolContext) {
  if (ctx.proposals.length >= 10) return { error: "limit of 10 suggestions per answer reached" };
  const entryId = String(args.entry_id ?? "");
  const categoryId = String(args.category_id ?? "");
  const v = await validateRecategorization(ctx.userId, entryId, categoryId);
  if (!v.ok) return { accepted: false, error: v.error };
  const [tx] = await getTransactions({ userId: ctx.userId, id: entryId, limit: 1 });
  const confidence = Math.min(1, Math.max(0, Number(args.confidence) || 0));
  const proposal: RecategorizeProposal = {
    id: crypto.randomUUID(),
    kind: "recategorize",
    entryId,
    entryDate: tx?.entryDate ?? "",
    description: (tx?.description ?? "").slice(0, 90),
    amountToman: tx ? txToman(tx, ctx.snapshot.usdToToman) : 0,
    fromCategory: v.from?.name ?? null,
    toCategoryId: categoryId,
    toCategoryName: v.category.name,
    confidence,
    reason: String(args.reason ?? "").slice(0, 200),
    status: "pending",
  };
  ctx.proposals.push(proposal);
  return { accepted: true, note: "Shown to the user as a suggestion with an approve button. Do not claim it has been applied." };
}

export async function lookupCommodityHistory(userId: string, title: string): Promise<CommodityPriceHistory | null> {
  const keyword = title.trim().slice(0, 40);
  if (keyword.length < 2) return null;
  try {
    const [item] = await db
      .select({ id: commodityItems.id, name: commodityItems.name })
      .from(commodityItems)
      .where(and(ilike(commodityItems.name, `%${keyword}%`), or(eq(commodityItems.userId, userId), isNull(commodityItems.userId))))
      .limit(1);
    if (!item) return null;
    const rows = await db
      .select({ unitPrice: commodityPriceRecords.unitPrice, purchasedAt: commodityPriceRecords.purchasedAt })
      .from(commodityPriceRecords)
      .where(and(eq(commodityPriceRecords.commodityId, item.id), or(eq(commodityPriceRecords.userId, userId), isNull(commodityPriceRecords.userId))))
      .orderBy(asc(commodityPriceRecords.purchasedAt))
      .limit(30);
    if (rows.length === 0) return null;
    const earliest = rows[0];
    const latest = rows[rows.length - 1];
    const earliestPrice = Math.round(Number(earliest.unitPrice) || 0);
    const latestPrice = Math.round(Number(latest.unitPrice) || 0);
    let annualizedInflationPct: number | null = null;
    if (rows.length >= 2 && earliestPrice > 0 && latestPrice > 0) {
      const ms = new Date(latest.purchasedAt).getTime() - new Date(earliest.purchasedAt).getTime();
      const years = ms / (365.25 * 86_400_000);
      if (years >= 0.08) {
        annualizedInflationPct = Math.round((Math.pow(latestPrice / earliestPrice, 1 / years) - 1) * 1000) / 10;
      }
    }
    return {
      itemName: item.name,
      latestPriceToman: latestPrice,
      earliestPriceToman: earliestPrice,
      annualizedInflationPct,
      recordCount: rows.length,
      latestDate: new Date(latest.purchasedAt).toISOString().slice(0, 10),
    };
  } catch {
    return null;
  }
}

async function runEvaluatePurchase(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const title = String(args.title ?? "").trim().slice(0, 120);
  if (!title) return { error: "title is required" };
  const numOrNull = (v: unknown) => {
    const x = Number(v);
    return Number.isFinite(x) && x > 0 ? x : null;
  };
  const urgencyRaw = String(args.urgency ?? "");
  const urgency: PurchaseUrgency | undefined = ["critical", "high", "medium", "low"].includes(urgencyRaw) ? (urgencyRaw as PurchaseUrgency) : undefined;
  const commodityHistory = await lookupCommodityHistory(ctx.userId, title);
  const result = evaluatePurchase(
    {
      title,
      estimatedToman: numOrNull(args.estimated_toman),
      urgency,
      reason: typeof args.reason === "string" ? args.reason.trim().slice(0, 200) : null,
      currentItemBroken: typeof args.current_item_broken === "boolean" ? args.current_item_broken : null,
      repairCostToman: numOrNull(args.repair_cost_toman),
      cheaperAlternativeToman: numOrNull(args.cheaper_alternative_toman),
      canDeferMonths: numOrNull(args.can_defer_months),
      customUsdRateToman: numOrNull(args.custom_usd_rate_toman),
      commodityHistory,
    },
    ctx.snapshot,
  );
  ctx.purchaseCards ??= [];
  if (ctx.purchaseCards.length < 3) {
    ctx.purchaseCards.push({
      id: crypto.randomUUID(),
      result,
      actionStatus: result.budgetCheck.alreadyRegistered ? "budgeted" : "idle",
    });
  }
  return {
    cardRenderedInUi: true,
    note: "A structured 7-section Purchase Advisor card has been attached to your response. Explain the verdict and key figures clearly in Persian without repeating raw JSON or inventing numbers.",
    result,
  };
}

async function runUpdateEmployment(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const statusRaw = String(args.status ?? "unknown");
  const status: EmploymentStatus = ["unemployed", "temporary_contract", "stable", "self_employed", "unknown"].includes(statusRaw)
    ? (statusRaw as EmploymentStatus)
    : "unknown";
  const income = args.active_monthly_income_toman != null ? Number(args.active_monthly_income_toman) : null;
  const profile = await setEmploymentProfile(ctx.userId, {
    status,
    activeMonthlyIncomeToman: income != null && Number.isFinite(income) && income >= 0 ? income : null,
  });
  ctx.snapshot.employment = profile;
  invalidateSnapshot(ctx.userId);
  return { updated: true, employment: profile };
}

async function runListSavedPurchases(ctx: ToolContext): Promise<Record<string, unknown>> {
  const rows = await db
    .select({
      id: purchaseDecisions.id,
      title: purchaseDecisions.title,
      estimatedToman: purchaseDecisions.estimatedToman,
      urgency: purchaseDecisions.urgency,
      status: purchaseDecisions.status,
      verdict: purchaseDecisions.verdict,
      plannedDate: purchaseDecisions.plannedDate,
    })
    .from(purchaseDecisions)
    .where(and(eq(purchaseDecisions.userId, ctx.userId), isNull(purchaseDecisions.deletedAt)))
    .orderBy(desc(purchaseDecisions.createdAt))
    .limit(30);
  return {
    count: rows.length,
    purchases: rows.map((r) => ({
      ...r,
      estimatedToman: Math.round(Number(r.estimatedToman) || 0),
    })),
  };
}

async function runGetLiquidityFlows(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const statusFilter = typeof args.status === "string" ? args.status : null;
  const [overview, flows] = await Promise.all([getLiquidityOverview(ctx.userId), listFundingFlows(ctx.userId)]);
  const filtered = statusFilter ? flows.filter((f) => f.status === statusFilter) : flows;
  return {
    rateIrtPerUsd: overview.rateIrtPerUsd,
    totalBankToman: overview.totalBankToman,
    pendingIssuedChequesToman: overview.pendingIssuedChequesToman,
    earmarkedToman: overview.earmarkedToman,
    freeBankToman: overview.freeBankToman,
    totalExchangeToman: overview.totalExchangeToman,
    totalStablecoinToman: overview.totalStablecoinToman,
    bankAccounts: overview.bankAccounts,
    exchangeTomanAccounts: overview.exchangeTomanAccounts,
    stablecoinAccounts: overview.stablecoinAccounts,
    flowCount: filtered.length,
    flows: filtered.slice(0, 25),
  };
}

async function runGetPurchaseCases(ctx: ToolContext): Promise<Record<string, unknown>> {
  const cases = await listPurchaseCases(ctx.userId);
  return {
    count: cases.length,
    cases: cases.slice(0, 30),
  };
}

async function runListCheques(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const statusFilter = typeof args.status === "string" ? args.status : null;
  const rows = await listCheques(ctx.userId);
  const filtered = statusFilter ? rows.filter((c) => c.status === statusFilter) : rows;
  return {
    count: filtered.length,
    cheques: filtered.slice(0, 40),
  };
}

async function runGetDebtsAndDeposits(ctx: ToolContext): Promise<Record<string, unknown>> {
  const [debts, deposits] = await Promise.all([listDebts(ctx.userId), listDeposits(ctx.userId)]);
  return {
    debtCount: debts.length,
    debts: debts.map((d) => ({
      id: d.id,
      title: d.title,
      creditor: d.creditor,
      direction: d.direction,
      status: d.status,
      principalToman: Math.round(Number(d.principalToman) || 0),
      outstandingToman: Math.round(Number(d.outstandingToman) || 0),
      paidToman: Math.round(Number(d.paidToman) || 0),
      nextDue: d.nextDue,
    })),
    depositCount: deposits.length,
    deposits: deposits.map((d) => ({
      id: d.id,
      kind: d.kind,
      title: d.title,
      institution: d.institution,
      principalToman: Math.round(Number(d.principalToman) || 0),
      annualRate: d.annualRate,
      monthlyInterestToman: Math.round(Number(d.monthlyInterestToman) || 0),
      maturityDate: d.maturityDate,
      status: d.status,
      nextPayoutDate: d.nextPayoutDate,
    })),
  };
}

async function runGetBnplCreditLines(ctx: ToolContext): Promise<Record<string, unknown>> {
  const lines = await listBnplCreditLines(ctx.userId);
  const totalLimitToman = lines.reduce((s, l) => s + Math.round(Number(l.creditLimitToman) || 0), 0);
  const totalUsedToman = lines.reduce((s, l) => s + Math.round(Number(l.usedToman) || 0), 0);
  const totalAvailableToman = lines.reduce((s, l) => s + Math.round(Number(l.availableToman) || 0), 0);
  return {
    count: lines.length,
    summary: {
      totalLimitToman,
      totalUsedToman,
      totalAvailableToman,
      utilizationPct: totalLimitToman > 0 ? Math.round((totalUsedToman / totalLimitToman) * 1000) / 10 : 0,
      activePurchasesCount: lines.reduce((s, l) => s + Number(l.activePurchasesCount || 0), 0),
    },
    lines: lines.map((l) => ({
      id: l.id,
      providerCode: l.providerCode,
      providerName: l.providerName,
      title: l.title,
      creditLimitToman: Math.round(Number(l.creditLimitToman) || 0),
      usedToman: Math.round(Number(l.usedToman) || 0),
      availableToman: Math.round(Number(l.availableToman) || 0),
      utilizationPct: Math.round(Number(l.utilizationPct || 0) * 10) / 10,
      activePurchasesCount: l.activePurchasesCount,
      nextDueDate: l.nextDueDate,
      nextInstallmentToman: l.nextInstallmentToman ? Math.round(Number(l.nextInstallmentToman) || 0) : null,
      note: l.note,
    })),
  };
}

async function runGetPeriodicFinancialReport(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const periodMonths = parseReportPeriod(args.period_months != null ? String(args.period_months) : undefined);
  const nowJ = toJalali(todayIso());
  const match = typeof args.month === "string" ? /^(\d{4})-(\d{1,2})$/.exec(args.month.trim()) : null;
  const parsedMonth = match
    ? { y: Number(match[1]), m: Number(match[2]) }
    : null;
  const validMonth =
    parsedMonth && parsedMonth.y >= 1300 && parsedMonth.y <= 1500 && parsedMonth.m >= 1 && parsedMonth.m <= 12
      ? parsedMonth
      : null;
  const endMonth =
    validMonth && (validMonth.y < nowJ.y || (validMonth.y === nowJ.y && validMonth.m <= nowJ.m))
      ? validMonth
      : { y: nowJ.y, m: nowJ.m };
  const periodWin = reportPeriodWindow(endMonth, periodMonths);

  const [nw, pnl, fxHistory, txs] = await Promise.all([
    getCurrentNetWorth(ctx.userId),
    getRealizedPnl(ctx.userId),
    getFxRateHistory("USD", "IRT", 400).catch(() => []),
    getTransactions({
      userId: ctx.userId,
      from: periodWin.from,
      to: periodWin.to,
      sort: "old",
      limit: 5000,
    }),
  ]);

  const realizedStablecoinPnlToman = pnl.bySymbol
    .filter((s) => isStablecoinSymbol(s.symbol))
    .reduce((acc, s) => acc.add(s.pnlToman), Decimal.zero())
    .toFixed(0);

  const report = buildPeriodFinancialReport(txs, endMonth, periodMonths, String(ctx.snapshot.usdToToman || 0), {
    fxHistory: fxHistory.map((h) => ({ effectiveDate: h.effectiveDate, rate: h.rate })),
    liquidToman: nw.liquidToman,
    totalLiabilitiesToman: nw.totalLiabilitiesToman,
    realizedStablecoinPnlToman,
  });

  const { rows: _txRows, ...aggregateWithoutRawRows } = report.aggregate;
  return {
    periodMonths: report.periodMonths,
    periodLabel: report.periodLabel,
    startMonth: report.startMonth,
    endMonth: report.endMonth,
    from: report.from,
    to: report.to,
    totalDays: report.totalDays,
    aggregate: aggregateWithoutRawRows,
    monthlySeries: report.monthlySeries,
    expenseTrajectory: report.expenseTrajectory,
    bankEngineering: report.bankEngineering,
    stablecoinEngineering: report.stablecoinEngineering,
    fxMacroEngineering: report.fxMacroEngineering,
    groupPurchasingPower: report.groupPurchasingPower,
  };
}

async function runListPendingSmsDrafts(ctx: ToolContext): Promise<Record<string, unknown>> {
  const drafts = await listSmsDrafts(ctx.userId);
  return {
    count: drafts.length,
    drafts: drafts.slice(0, 30),
  };
}

async function runGetPortfolioAnalytics(ctx: ToolContext): Promise<Record<string, unknown>> {
  const analytics = await getAnalyticsSummary(ctx.userId);
  return {
    growth: analytics.growth,
    attribution: analytics.attribution,
    benchmarks: analytics.benchmarks,
    risk: analytics.risk,
  };
}

async function runListAccounts(ctx: ToolContext): Promise<Record<string, unknown>> {
  const sources = ctx.snapshot.fundingSources ?? [];
  return {
    count: sources.length,
    accounts: sources.map((a) => ({
      accountId: a.accountId,
      name: a.name,
      walletName: a.walletName,
      walletKind: a.walletKind,
      symbol: a.symbol,
      balance: a.balance,
      balanceToman: a.balanceToman,
      spendFrom: a.spendFrom,
      isTradingMargin: a.isTradingMargin,
      restrictedToman: a.restrictedToman,
      lastActivity: a.lastActivity,
    })),
  };
}

async function runGetRecurringPayments(ctx: ToolContext): Promise<Record<string, unknown>> {
  const overview = await listRecurringPayments(ctx.userId);
  return {
    next12Toman: Math.round(Number(overview.next12Toman) || 0),
    detectedSubscriptions: overview.detected,
    insurancePremiums: overview.premiums,
    installments: overview.installments,
    endingThisMonth: overview.endingThisMonth,
    startingNextMonth: overview.startingNextMonth,
    monthlySchedule: overview.months.slice(0, 12),
  };
}

async function runGetReconciliationStatus(ctx: ToolContext): Promise<Record<string, unknown>> {
  const mismatches = await reconcileMismatches(ctx.userId);
  return {
    mismatchCount: mismatches.length,
    mismatches: mismatches.map((m) => ({
      accountId: m.accountId,
      name: m.name,
      symbol: m.symbol,
      ledgerNow: m.ledgerNow,
      ledgerAtCheckpoint: m.ledgerAtCheckpoint,
      difference: m.difference,
      stale: m.stale,
      checkpoint: m.checkpoint,
    })),
  };
}

async function runGetInflationSummary(ctx: ToolContext): Promise<Record<string, unknown>> {
  const dash = await getInflationDashboard(ctx.userId);
  return {
    totalItems: dash.totalItems,
    totalObservations: dash.totalObservations,
    headline6m: dash.headline,
    windows: dash.windows,
    topRisers: dash.topRisers.slice(0, 5),
    leastRisers: dash.leastRisers.slice(0, 5),
  };
}

async function runGetPhysicalAssets(ctx: ToolContext): Promise<Record<string, unknown>> {
  const [properties, vehicles] = await Promise.all([listPropertyEconomics(ctx.userId), listVehicleOverview(ctx.userId)]);
  return {
    propertyCount: properties.length,
    properties,
    vehicleCount: vehicles.length,
    vehicles,
  };
}

async function runGetMarketRates(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const query = typeof args.query === "string" ? args.query.trim().toLowerCase().slice(0, 40) : "";
  const kind = typeof args.kind === "string" ? args.kind : "all";

  const [refRows, wallexRows] = await Promise.all([
    kind === "crypto" || kind === "stablecoin"
      ? Promise.resolve([])
      : db
          .select({
            source: marketReferenceQuotes.source,
            ref: marketReferenceQuotes.ref,
            instrumentId: marketReferenceQuotes.instrumentId,
            price: marketReferenceQuotes.price,
            currency: marketReferenceQuotes.currency,
            quantityUnit: marketReferenceQuotes.quantityUnit,
            basis: marketReferenceQuotes.basis,
            observedAt: marketReferenceQuotes.observedAt,
          })
          .from(marketReferenceQuotes)
          .orderBy(desc(marketReferenceQuotes.observedAt))
          .limit(60),
    kind === "fx"
      ? Promise.resolve([])
      : db
          .select({
            symbol: wallexAssetCatalog.symbol,
            displayName: wallexAssetCatalog.displayName,
            latinName: wallexAssetCatalog.latinName,
            kind: wallexAssetCatalog.kind,
            priceTmn: wallexAssetCatalog.priceTmn,
            priceUsdt: wallexAssetCatalog.priceUsdt,
            syncedAt: wallexAssetCatalog.syncedAt,
            source: wallexAssetCatalog.source,
          })
          .from(wallexAssetCatalog)
          .where(
            kind === "crypto" || kind === "stablecoin" || kind === "gold"
              ? and(eq(wallexAssetCatalog.isActive, true), eq(wallexAssetCatalog.kind, kind))
              : eq(wallexAssetCatalog.isActive, true),
          )
          .orderBy(desc(wallexAssetCatalog.syncedAt))
          .limit(80),
  ]);

  const matches = (text: string | null | undefined) => !query || (text ?? "").toLowerCase().includes(query);

  const referenceQuotes = refRows
    .filter((r) => {
      if (kind === "fx" && r.currency === "USD") return true;
      if (kind === "gold" && !r.instrumentId.toLowerCase().includes("gold") && !r.instrumentId.toLowerCase().includes("xau") && !r.instrumentId.toLowerCase().includes("coin") && !r.instrumentId.toLowerCase().includes("seke")) {
        return false;
      }
      return matches(r.instrumentId) || matches(r.ref) || matches(r.basis);
    })
    .slice(0, 30)
    .map((r) => ({
      source: r.source,
      instrumentId: r.instrumentId,
      price: Number(r.price) || 0,
      currency: r.currency,
      quantityUnit: r.quantityUnit,
      basis: r.basis,
      observedAt: r.observedAt,
    }));

  const cryptoAndGoldCatalog = wallexRows
    .filter((r) => matches(r.symbol) || matches(r.displayName) || matches(r.latinName))
    .slice(0, 30)
    .map((r) => ({
      symbol: r.symbol,
      displayName: r.displayName,
      latinName: r.latinName,
      kind: r.kind,
      priceTmn: r.priceTmn != null ? Math.round(Number(r.priceTmn) || 0) : null,
      priceUsdt: r.priceUsdt != null ? Number(r.priceUsdt) || 0 : null,
      source: r.source,
      syncedAt: r.syncedAt,
    }));

  return {
    userUsdToToman: ctx.snapshot.usdToToman,
    fx: ctx.snapshot.fx ?? null,
    referenceQuoteCount: referenceQuotes.length,
    referenceQuotes,
    catalogCount: cryptoAndGoldCatalog.length,
    cryptoAndGoldCatalog,
  };
}

async function runUpdateFinancialProfile(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const input: {
    emergencyCashFloorToman?: number | null;
    riskTolerance?: RiskTolerance;
    liquidationPriority?: string[];
  } = {};

  if (args.emergency_cash_floor_toman !== undefined) {
    const n = Number(args.emergency_cash_floor_toman);
    input.emergencyCashFloorToman = Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  }
  if (typeof args.risk_tolerance === "string") {
    const rt = args.risk_tolerance;
    if (["conservative", "moderate", "aggressive", "unknown"].includes(rt)) {
      input.riskTolerance = rt as RiskTolerance;
    }
  }
  if (Array.isArray(args.liquidation_priority)) {
    input.liquidationPriority = args.liquidation_priority.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
  }

  const profile = await setFinancialProfile(ctx.userId, input);
  ctx.snapshot.financialProfile = profile;
  invalidateSnapshot(ctx.userId);
  return { updated: true, financialProfile: profile };
}

function runSimulateWhatIf(args: Record<string, unknown>, ctx: ToolContext): Record<string, unknown> {
  const s = ctx.snapshot;
  const extraMonthlyExpense = Math.max(0, Number(args.extra_monthly_expense_toman) || 0);
  const extraMonthlyIncome = Math.max(0, Number(args.extra_monthly_income_toman) || 0);
  const oneTimeExpense = Math.max(0, Number(args.one_time_expense_toman) || 0);
  const fxPct = Number(args.usd_rate_change_pct) || 0;
  const horizonMonths = clampInt(args.horizon_months, 1, 12, 6);

  const sellAssetToman = Math.max(0, Number(args.sell_asset_toman) || 0);
  const convertProceedsTo = (["bank_cash", "stablecoin", "deposit"].includes(String(args.convert_proceeds_to ?? "")) ? String(args.convert_proceeds_to) : "bank_cash") as "bank_cash" | "stablecoin" | "deposit";
  const depositAnnualRatePct = Math.max(0, Number(args.deposit_annual_rate_pct) || 0);
  const depositMonthlyIncomeToman =
    sellAssetToman > 0 && convertProceedsTo === "deposit" && depositAnnualRatePct > 0
      ? Math.round((sellAssetToman * (depositAnnualRatePct / 100)) / 12)
      : 0;

  const newLoanAmountToman = Math.max(0, Number(args.new_loan_amount_toman) || 0);
  const newLoanAnnualRatePct = Math.max(0, Number(args.new_loan_annual_rate_pct) || 0);
  const newLoanTermMonths = newLoanAmountToman > 0 ? clampInt(args.new_loan_term_months, 1, 120, 12) : 0;
  let newLoanMonthlyInstallmentToman = 0;
  if (newLoanAmountToman > 0 && newLoanTermMonths > 0) {
    if (newLoanAnnualRatePct > 0) {
      const r = newLoanAnnualRatePct / 100 / 12;
      const factor = Math.pow(1 + r, newLoanTermMonths);
      newLoanMonthlyInstallmentToman = Math.round((newLoanAmountToman * (r * factor)) / (factor - 1));
    } else {
      newLoanMonthlyInstallmentToman = Math.round(newLoanAmountToman / newLoanTermMonths);
    }
  }

  const baseIncome =
    s.employment?.activeMonthlyIncomeToman != null ? s.employment.activeMonthlyIncomeToman : s.cashflow.avgMonthlyIncomeToman;
  const baseExpense = s.cashflow.avgMonthlyExpenseToman;
  const newMonthlyIncome = Math.round(baseIncome + extraMonthlyIncome + depositMonthlyIncomeToman);
  const newMonthlyExpense = Math.round(baseExpense + extraMonthlyExpense + newLoanMonthlyInstallmentToman);
  const newMonthlyNet = newMonthlyIncome - newMonthlyExpense;

  const baseCash = s.netWorth.availableCashToman;
  const baseStable = s.netWorth.stablecoinToman;
  const addedStableToman = sellAssetToman > 0 && convertProceedsTo === "stablecoin" ? sellAssetToman : 0;
  const addedBankFromAsset = sellAssetToman > 0 && convertProceedsTo === "bank_cash" ? sellAssetToman : 0;
  const simulatedStable = Math.round((baseStable + addedStableToman) * (1 + fxPct / 100));
  const simulatedRate = Math.round(s.usdToToman * (1 + fxPct / 100));

  const cashAfterOneTime = baseCash + addedBankFromAsset + newLoanAmountToman - oneTimeExpense;
  const totalLiquidAfter = cashAfterOneTime + s.netWorth.exchangeTomanToman + simulatedStable;
  const monthlyBurn = newMonthlyNet < 0 ? Math.abs(newMonthlyNet) : 0;
  const runwayMonths = monthlyBurn > 0 ? Math.round((Math.max(0, totalLiquidAfter) / monthlyBurn) * 10) / 10 : null;
  const projectedNetChangeHorizon = newMonthlyNet * horizonMonths - oneTimeExpense;

  return {
    inputs: {
      extraMonthlyExpenseToman: extraMonthlyExpense,
      extraMonthlyIncomeToman: extraMonthlyIncome,
      oneTimeExpenseToman: oneTimeExpense,
      usdRateChangePct: fxPct,
      sellAssetToman,
      convertProceedsTo,
      depositAnnualRatePct,
      newLoanAmountToman,
      newLoanAnnualRatePct,
      newLoanTermMonths,
      horizonMonths,
    },
    baseline: {
      monthlyIncomeToman: baseIncome,
      monthlyExpenseToman: baseExpense,
      monthlyNetToman: baseIncome - baseExpense,
      availableCashToman: baseCash,
      convertibleToman: s.netWorth.convertibleToman,
      usdToToman: s.usdToToman,
    },
    simulated: {
      monthlyIncomeToman: newMonthlyIncome,
      monthlyExpenseToman: newMonthlyExpense,
      monthlyNetToman: newMonthlyNet,
      depositMonthlyIncomeToman,
      newLoanMonthlyInstallmentToman,
      newLoanTotalRepaymentToman: newLoanMonthlyInstallmentToman * newLoanTermMonths,
      cashAfterOneTimeToman: cashAfterOneTime,
      bankShortfallToman: cashAfterOneTime < 0 ? Math.abs(cashAfterOneTime) : 0,
      simulatedUsdToToman: simulatedRate,
      simulatedStablecoinToman: simulatedStable,
      totalLiquidAfterToman: totalLiquidAfter,
      projectedNetChangeOverHorizonToman: projectedNetChangeHorizon,
      runwayMonthsIfDeficit: runwayMonths,
    },
  };
}

const ALLOWED_ACTION_TYPES = new Set<AgentActionType>([
  "create_liquidity_flow",
  "execute_liquidity_fx",
  "execute_liquidity_transfer",
  "execute_liquidity_expense",
  "pay_installment",
  "import_bank_sms",
  "record_transaction",
  "create_budget",
  "update_budget",
  "clear_cheque",
  "reconcile_adjust",
  "record_bnpl_purchase",
]);

const hasStr = (v: unknown) => typeof v === "string" && v.trim().length > 0;
const hasPosNum = (v: unknown) => Number.isFinite(Number(v)) && Number(v) > 0;

function validateActionPayload(actionType: AgentActionType, p: Record<string, unknown>): string | null {
  switch (actionType) {
    case "create_liquidity_flow":
      return hasPosNum(p.targetToman ?? p.target_toman) ? null : "payload.targetToman is required and must be > 0";
    case "execute_liquidity_fx":
      return hasStr(p.flowId ?? p.flow_id) && hasPosNum(p.actualSellQty ?? p.actual_sell_qty) && hasPosNum(p.exchangeRateToman ?? p.exchange_rate_toman)
        ? null
        : "payload.flowId, actualSellQty, and exchangeRateToman are required";
    case "execute_liquidity_transfer":
      return hasStr(p.flowId ?? p.flow_id) && hasPosNum(p.actualTransferToman ?? p.actual_transfer_toman)
        ? null
        : "payload.flowId and actualTransferToman are required";
    case "execute_liquidity_expense":
      return hasStr(p.flowId ?? p.flow_id) && hasPosNum(p.actualExpenseToman ?? p.actual_expense_toman)
        ? null
        : "payload.flowId and actualExpenseToman are required";
    case "pay_installment":
      return hasStr(p.installmentId ?? p.installment_id) && hasStr(p.cashAccountId ?? p.cash_account_id ?? p.accountId ?? p.account_id)
        ? null
        : "payload.installmentId and cashAccountId are required (call get_installment_schedule and list_accounts first)";
    case "import_bank_sms":
      return hasStr(p.accountId ?? p.account_id) && hasPosNum(p.amountToman ?? p.amount_toman)
        ? null
        : "payload.accountId and amountToman are required (call list_accounts and list_pending_sms_drafts first)";
    case "record_transaction":
      return hasStr(p.accountId ?? p.account_id) && hasPosNum(p.amountToman ?? p.amount_toman)
        ? null
        : "payload.accountId and amountToman are required (call list_accounts first)";
    case "create_budget":
      return hasStr(p.name ?? p.title) && hasPosNum(p.amountToman ?? p.amount_toman ?? p.amountBase)
        ? null
        : "payload.name and amountToman are required";
    case "update_budget": {
      if (!hasStr(p.budgetId ?? p.budget_id)) return "payload.budgetId is required";
      const amt = p.amountToman ?? p.amount_toman ?? p.amountBase;
      if (amt !== undefined && !hasPosNum(amt)) return "payload.amountToman must be > 0";
      const hasAnyField =
        hasStr(p.name ?? p.title) ||
        amt !== undefined ||
        hasStr(p.periodStart ?? p.period_start) ||
        hasStr(p.periodEnd ?? p.period_end) ||
        hasStr(p.priority) ||
        hasStr(p.itemStatus ?? p.item_status) ||
        hasStr(p.tag);
      return hasAnyField ? null : "at least one updatable field (name, amountToman, periodStart, periodEnd, priority, itemStatus, tag) is required";
    }
    case "clear_cheque":
      return hasStr(p.chequeId ?? p.cheque_id)
        ? null
        : "payload.chequeId is required (call list_cheques first)";
    case "reconcile_adjust":
      return hasStr(p.checkpointId ?? p.checkpoint_id) || (hasStr(p.accountId ?? p.account_id) && p.reportedQty !== undefined)
        ? null
        : "payload.checkpointId or (accountId + reportedQty) is required (call get_reconciliation_status first)";
    case "record_bnpl_purchase": {
      const title = p.title;
      const total = Number(p.totalAmountToman ?? p.total_amount_toman ?? p.amountToman ?? p.amount_toman);
      const down = Number(p.downPaymentToman ?? p.down_payment_toman ?? 0);
      if (!hasStr(title) || !Number.isFinite(total) || total <= 0) {
        return "payload.title and payload.totalAmountToman (> 0) are required";
      }
      if (!Number.isFinite(down) || down < 0 || down >= total) {
        return "payload.downPaymentToman must be >= 0 and < totalAmountToman";
      }
      return null;
    }
  }
}

function parseObj(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  if (typeof v === "string" && v.trim()) {
    try {
      const parsed = JSON.parse(v);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

async function runProposeFinancialAction(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const actionType = String(args.action_type ?? "") as AgentActionType;
  if (!ALLOWED_ACTION_TYPES.has(actionType)) {
    return { error: "invalid action_type" };
  }
  const title = String(args.title ?? "").trim().slice(0, 140);
  const summary = String(args.summary ?? "").trim().slice(0, 600);
  if (!title || !summary) {
    return { error: "title and summary are required" };
  }
  const payload = parseObj(args.payload);
  const validationError = validateActionPayload(actionType, payload);
  if (validationError) {
    return { proposed: false, error: validationError };
  }
  const impactPreview = parseObj(args.impact_preview);
  const idempotencyKey = typeof args.idempotency_key === "string" && args.idempotency_key.trim() ? args.idempotency_key.trim() : null;

  const proposal = await createAgentProposal({
    userId: ctx.userId,
    conversationId: ctx.conversationId ?? null,
    actionType,
    title,
    summary,
    payload,
    impactPreview,
    idempotencyKey,
  });

  ctx.actionProposals ??= [];
  if (!ctx.actionProposals.some((x) => x.id === proposal.id)) {
    ctx.actionProposals.push(proposal);
  }
  return {
    proposed: true,
    proposal,
    note: "پیشنهاد در کارت تأیید به کاربر نمایش داده شد و تا زمان تأیید صریح کاربر اجرا نمی‌شود.",
  };
}

function runCompareFinancingOptions(args: Record<string, unknown>, ctx: ToolContext): Record<string, unknown> {
  const title = String(args.title ?? "").trim().slice(0, 120) || "خرید پیشنهادی";
  const amountToman = Number(args.amount_toman);
  if (!Number.isFinite(amountToman) || amountToman <= 0) {
    return { error: "amount_toman must be > 0" };
  }
  return computeSmartFinancingOptions(ctx.snapshot, {
    title,
    amountToman,
    downPaymentToman: args.down_payment_toman != null ? Number(args.down_payment_toman) : undefined,
    installmentMonths: args.installment_months != null ? clampInt(args.installment_months, 2, 36, 6) : undefined,
    annualInterestPct: args.annual_interest_pct != null ? Number(args.annual_interest_pct) : undefined,
    chequeCount: args.cheque_count != null ? clampInt(args.cheque_count, 1, 6, 3) : undefined,
  }) as unknown as Record<string, unknown>;
}

function runCompareFinancialScenarios(args: Record<string, unknown>, ctx: ToolContext): Record<string, unknown> {
  const raw = Array.isArray(args.scenarios) ? (args.scenarios as ScenarioInput[]) : undefined;
  const sanitized = raw
    ?.filter((s) => s && typeof s === "object" && typeof s.title === "string" && s.title.trim())
    .slice(0, 4);
  return compareFinancialScenarios(ctx.snapshot, sanitized && sanitized.length >= 2 ? sanitized : undefined) as unknown as Record<string, unknown>;
}

const DECISION_CATEGORIES = new Set<DecisionCategory>([
  "purchase",
  "sell_hold",
  "invest_exit",
  "loan",
  "debt_payoff",
  "budget_change",
  "allocation",
  "goal_funding",
  "portfolio",
]);

async function runManageFinancialDecision(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const op = String(args.operation ?? "list");
  if (op === "review_due") {
    return (await reviewDueDecisions(ctx.userId, ctx.snapshot)) as unknown as Record<string, unknown>;
  }
  if (op === "list") {
    const statusRaw = typeof args.status === "string" ? args.status : undefined;
    const status = statusRaw && ["active", "executed", "deferred", "reviewed", "cancelled"].includes(statusRaw)
      ? (statusRaw as FinancialDecisionRecord["status"])
      : undefined;
    const items = await listFinancialDecisions(ctx.userId, status);
    return { count: items.length, decisions: items };
  }
  if (op === "create") {
    const title = String(args.title ?? "").trim();
    const cat = String(args.category ?? "allocation") as DecisionCategory;
    const chosenOption = String(args.chosen_option ?? "").trim();
    const reason = String(args.reason ?? "").trim();
    const expectedOutcome = String(args.expected_outcome ?? "").trim();
    if (!title || !chosenOption || !reason || !expectedOutcome) {
      return { error: "title, chosen_option, reason, and expected_outcome are required for create" };
    }
    const record = await createFinancialDecision(ctx.userId, ctx.snapshot, {
      title,
      category: DECISION_CATEGORIES.has(cat) ? cat : "allocation",
      optionsConsidered: Array.isArray(args.options_considered) ? args.options_considered.map(String) : undefined,
      chosenOption,
      reason,
      amountToman: args.amount_toman != null && Number.isFinite(Number(args.amount_toman)) ? Number(args.amount_toman) : null,
      assetSymbol: typeof args.asset_symbol === "string" ? args.asset_symbol : null,
      expectedOutcome,
      reviewDate: typeof args.review_date === "string" && ISO.test(args.review_date) ? args.review_date : null,
      status: args.status === "executed" || args.status === "deferred" ? args.status : "active",
    });
    return { created: true, decision: record };
  }
  if (op === "update_outcome") {
    const decisionId = String(args.decision_id ?? "");
    if (!UUID.test(decisionId)) return { error: "valid decision_id is required" };
    const updated = await updateFinancialDecisionOutcome(ctx.userId, decisionId, {
      status: typeof args.status === "string" && ["active", "executed", "deferred", "reviewed", "cancelled"].includes(args.status)
        ? (args.status as FinancialDecisionRecord["status"])
        : undefined,
      actualOutcome: typeof args.actual_outcome === "string" ? args.actual_outcome : undefined,
      outcomeVarianceNote: typeof args.outcome_variance_note === "string" ? args.outcome_variance_note : undefined,
      wasAsExpected: typeof args.was_as_expected === "string" && ["yes", "partial", "no", "unknown"].includes(args.was_as_expected)
        ? (args.was_as_expected as "yes" | "partial" | "no" | "unknown")
        : undefined,
    });
    return { updated: true, decision: updated };
  }
  return { error: "invalid operation" };
}

