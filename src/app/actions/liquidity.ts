"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { budgets } from "@/db/schema";
import { D } from "@/domain/decimal";
import { getSetupReadyUser } from "@/lib/authGuard";
import { normalizeNumericInput } from "@/lib/numericInput";
import { todayIso } from "@/lib/format";
import {
  cancelFundingFlow,
  correctFlowStep,
  createFundingFlow,
  ensureLiquiditySchema,
  executeCryptoTransferStep,
  executeExpenseStep,
  executeFxStep,
  executeTransferStep,
  updateBudgetItemMetadata,
  updateBudgetMetadata,
  type BudgetItemStatus,
  type BudgetPriority,
  type LiquidityFlowItem,
  type LiquidityTargetKind,
} from "@/features/liquidity/service";

export type LiquidityActionResult<T = LiquidityFlowItem> = {
  ok: boolean;
  message: string;
  flow?: T;
  budgetId?: string;
};

async function requireActorId(): Promise<string> {
  const user = await getSetupReadyUser();
  if (!user?.id) throw new Error("ابتدا وارد حساب کاربری شوید.");
  return user.id;
}

function revalidateLiquidityViews() {
  for (const p of ["/budgets", "/accounts", "/transactions", "/planning", "/assistant", "/net-worth", "/"]) {
    revalidatePath(p);
  }
}

function cleanInt(raw: string | null | undefined): string {
  return normalizeNumericInput(String(raw ?? ""), { decimal: false }) || "0";
}

function cleanDec(raw: string | null | undefined): string {
  return normalizeNumericInput(String(raw ?? ""), { decimal: true }) || "0";
}

const VALID_PRIORITIES = new Set<BudgetPriority>(["urgent", "essential", "optional", "forgotten"]);
const VALID_STATUSES = new Set<BudgetItemStatus>(["registered", "awaiting_funding", "funded", "paid", "cancelled"]);

export async function createFundingFlowAction(input: {
  title: string;
  targetToman: string;
  targetKind?: LiquidityTargetKind | null;
  bankShortfallToman?: string | null;
  budgetId?: string | null;
  budgetItemId?: string | null;
  installmentId?: string | null;
  chequeId?: string | null;
  budgetTag?: string | null;
  sourceAccountId?: string | null;
  exchangeTomanAccountId?: string | null;
  destBankAccountId?: string | null;
  exchangeRateToman?: string | null;
  plannedSellQty?: string | null;
  alreadyTransferredToExchange?: boolean;
  notes?: string | null;
}): Promise<LiquidityActionResult> {
  try {
    const userId = await requireActorId();
    const flow = await createFundingFlow(userId, {
      ...input,
      targetToman: cleanInt(input.targetToman),
      bankShortfallToman:
        input.bankShortfallToman != null && input.bankShortfallToman !== ""
          ? cleanInt(input.bankShortfallToman)
          : null,
      exchangeRateToman:
        input.exchangeRateToman != null && input.exchangeRateToman !== ""
          ? cleanInt(input.exchangeRateToman)
          : null,
      plannedSellQty:
        input.plannedSellQty != null && input.plannedSellQty !== ""
          ? cleanDec(input.plannedSellQty)
          : null,
    });
    revalidateLiquidityViews();
    return {
      ok: true,
      message: input.alreadyTransferredToExchange
        ? "مسیر تأمین با وضعیت «منتقل‌شده به صرافی · در انتظار فروش» ثبت شد."
        : "مسیر تأمین نقدینگی ایجاد شد.",
      flow,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ایجاد مسیر تأمین نقدینگی." };
  }
}

export async function executeCryptoTransferStepAction(input: {
  flowId: string;
  fromCryptoAccountId: string;
  toCryptoAccountId: string;
  qty: string;
  entryDate?: string | null;
}): Promise<LiquidityActionResult> {
  try {
    const userId = await requireActorId();
    const flow = await executeCryptoTransferStep(userId, input.flowId, {
      fromCryptoAccountId: input.fromCryptoAccountId,
      toCryptoAccountId: input.toCryptoAccountId,
      qty: cleanDec(input.qty),
      entryDate: input.entryDate || todayIso(),
    });
    revalidateLiquidityViews();
    return {
      ok: true,
      message: "انتقال استیبل‌کوین به صرافی در دفتر کل ثبت شد (در انتظار فروش).",
      flow,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ثبت انتقال استیبل‌کوین." };
  }
}

export async function executeFxStepAction(input: {
  flowId: string;
  sourceAccountId?: string | null;
  exchangeTomanAccountId?: string | null;
  actualSellQty: string;
  exchangeRateToman: string;
  tradeFeeToman?: string | null;
  entryDate?: string | null;
  isSupplementary?: boolean;
}): Promise<LiquidityActionResult> {
  try {
    const userId = await requireActorId();
    const flow = await executeFxStep(userId, input.flowId, {
      sourceAccountId: input.sourceAccountId,
      exchangeTomanAccountId: input.exchangeTomanAccountId,
      actualSellQty: cleanDec(input.actualSellQty),
      exchangeRateToman: cleanInt(input.exchangeRateToman),
      tradeFeeToman: cleanInt(input.tradeFeeToman),
      entryDate: input.entryDate || todayIso(),
      isSupplementary: input.isSupplementary,
    });
    revalidateLiquidityViews();
    return {
      ok: true,
      message: input.isSupplementary
        ? "فروش تکمیلی استیبل‌کوین در دفتر کل ثبت شد."
        : "فروش استیبل‌کوین به تومان صرافی در دفتر کل ثبت شد (بدون ثبت درآمد اشتباه).",
      flow,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ثبت فروش استیبل‌کوین." };
  }
}

export async function executeTransferStepAction(input: {
  flowId: string;
  exchangeTomanAccountId?: string | null;
  destBankAccountId?: string | null;
  actualTransferToman: string;
  transferFeeToman?: string | null;
  entryDate?: string | null;
}): Promise<LiquidityActionResult> {
  try {
    const userId = await requireActorId();
    const flow = await executeTransferStep(userId, input.flowId, {
      exchangeTomanAccountId: input.exchangeTomanAccountId,
      destBankAccountId: input.destBankAccountId,
      actualTransferToman: cleanInt(input.actualTransferToman),
      transferFeeToman: cleanInt(input.transferFeeToman),
      entryDate: input.entryDate || todayIso(),
    });
    revalidateLiquidityViews();
    return {
      ok: true,
      message: "انتقال وجه از صرافی به حساب بانکی ثبت شد (انتقال داخلی).",
      flow,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ثبت انتقال بانکی." };
  }
}

export async function executeExpenseStepAction(input: {
  flowId: string;
  payAccountId?: string | null;
  actualExpenseToman: string;
  entryDate?: string | null;
  description?: string | null;
  categoryId?: string | null;
  closeItem?: boolean;
}): Promise<LiquidityActionResult> {
  try {
    const userId = await requireActorId();
    const flow = await executeExpenseStep(userId, input.flowId, {
      payAccountId: input.payAccountId,
      actualExpenseToman: cleanInt(input.actualExpenseToman),
      entryDate: input.entryDate || todayIso(),
      description: input.description,
      categoryId: input.categoryId,
      closeItem: input.closeItem,
    });
    revalidateLiquidityViews();
    return {
      ok: true,
      message:
        input.closeItem === false
          ? "پرداخت جزئی ثبت شد و قلم همچنان باز ماند."
          : "هزینه نهایی با موفقیت در دفتر کل و بودجه ثبت شد.",
      flow,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ثبت هزینه نهایی." };
  }
}

export async function correctFlowStepAction(
  flowId: string,
  step: "fx" | "transfer" | "expense",
): Promise<LiquidityActionResult> {
  try {
    const userId = await requireActorId();
    const flow = await correctFlowStep(userId, flowId, step);
    revalidateLiquidityViews();
    return {
      ok: true,
      message: "سند قبلی به‌صورت ایمن برگشت خورد؛ اکنون می‌توانید مبلغ اصلاح‌شده را ثبت کنید.",
      flow,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در برگشت سند." };
  }
}

export async function cancelFundingFlowAction(flowId: string): Promise<LiquidityActionResult> {
  try {
    const userId = await requireActorId();
    const flow = await cancelFundingFlow(userId, flowId);
    revalidateLiquidityViews();
    return { ok: true, message: "جریان تأمین نقدینگی لغو شد.", flow };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در لغو جریان." };
  }
}

/**
 * Fast registration of an urgent, unplanned, or forgotten budget purchase.
 * Creates a clean tag-based budget with priority & status, ready for immediate
 * payment or Liquidity Funding Flow.
 */
export async function quickCreateBudgetPurchaseAction(input: {
  name: string;
  amountToman: string;
  priority: BudgetPriority;
  itemStatus?: BudgetItemStatus;
  periodStart?: string;
  periodEnd?: string;
  tag?: string;
}): Promise<LiquidityActionResult<never>> {
  try {
    const userId = await requireActorId();
    await ensureLiquiditySchema();
    const name = input.name.trim();
    if (!name) throw new Error("عنوان خرید یا هزینه را وارد کنید.");
    const amount = D(cleanInt(input.amountToman));
    if (!amount.gt(0)) throw new Error("مبلغ بودجه باید بزرگ‌تر از صفر باشد.");

    const priority: BudgetPriority = VALID_PRIORITIES.has(input.priority) ? input.priority : "urgent";
    const itemStatus: BudgetItemStatus =
      input.itemStatus && VALID_STATUSES.has(input.itemStatus) ? input.itemStatus : "registered";

    const start = input.periodStart?.trim() || todayIso();
    const defaultEndDate = new Date(start + "T00:00:00Z");
    defaultEndDate.setUTCDate(defaultEndDate.getUTCDate() + 30);
    const end = input.periodEnd?.trim() || defaultEndDate.toISOString().slice(0, 10);

    const slugBase = (input.tag?.trim() || name)
      .replace(/^#+/, "")
      .replace(/\s+/g, "_")
      .replace(/[^\u0600-\u06FFa-zA-Z0-9_]/g, "")
      .slice(0, 26);
    const tag = slugBase || `خرید_${Date.now().toString().slice(-4)}`;

    const [created] = await db
      .insert(budgets)
      .values({
        userId,
        name: name.slice(0, 80),
        periodStart: start,
        periodEnd: end,
        tag,
        template: "custom",
        amountBase: amount.toFixed(0),
        priority,
        itemStatus,
      })
      .returning({ id: budgets.id });

    revalidateLiquidityViews();
    return { ok: true, message: "در بودجه ثبت شد.", budgetId: created.id };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ثبت سریع بودجه." };
  }
}

export async function updateBudgetMetaAction(input: {
  budgetId: string;
  priority?: BudgetPriority;
  itemStatus?: BudgetItemStatus;
}): Promise<LiquidityActionResult<never>> {
  try {
    const userId = await requireActorId();
    if (input.priority && !VALID_PRIORITIES.has(input.priority)) throw new Error("اولویت نامعتبر است.");
    if (input.itemStatus && !VALID_STATUSES.has(input.itemStatus)) throw new Error("وضعیت نامعتبر است.");
    await updateBudgetMetadata(userId, input);
    revalidateLiquidityViews();
    return { ok: true, message: "وضعیت بودجه به‌روز شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در به‌روزرسانی بودجه." };
  }
}

export async function updateBudgetItemMetaAction(input: {
  budgetId: string;
  itemId: string;
  priority?: BudgetPriority;
  itemStatus?: BudgetItemStatus;
}): Promise<LiquidityActionResult<never>> {
  try {
    const userId = await requireActorId();
    if (input.priority && !VALID_PRIORITIES.has(input.priority)) throw new Error("اولویت نامعتبر است.");
    if (input.itemStatus && !VALID_STATUSES.has(input.itemStatus)) throw new Error("وضعیت نامعتبر است.");
    await updateBudgetItemMetadata(userId, input);
    revalidateLiquidityViews();
    return { ok: true, message: "وضعیت قلم بودجه به‌روز شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در به‌روزرسانی قلم بودجه." };
  }
}
