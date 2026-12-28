/**
 * Subscriptions & Payment Intermediaries service layer.
 *
 * STRICT ACCOUNTING CONTRACT:
 *   • Creating, editing, toggling active/inactive, or deleting a subscription
 *     NEVER creates, reverses, or mutates any journal entry or posting.
 *   • A real subscription expense exists ONLY when the user records an actual
 *     payment transaction in `/new` (which inserts one row into
 *     `subscription_payments` linked 1-to-1 to `journal_entries.id`).
 *   • Periodic reports aggregate ONLY from `subscription_payments` joined with
 *     active (`status = 'posted'`) journal entries — never double-counted.
 */

import { and, asc, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  journalEntries,
  subscriptionIntermediaries,
  subscriptionPayments,
  subscriptions,
} from "@/db/schema";
import { D } from "@/domain/decimal";
import { ensureSubscriptionsSchema } from "./ensureSchema";
import {
  addCycleMonths,
  daysRemainingUntil,
  PRESET_INTERMEDIARIES,
  type SubscriptionCycle,
  type SubscriptionPaymentKind,
} from "./catalog";

export type IntermediaryRow = {
  id: string;
  slug: string | null;
  nameFa: string;
  logoUrl: string | null;
  isCustom: boolean;
};

export type SubscriptionRow = {
  id: string;
  serviceSlug: string | null;
  serviceName: string;
  logoUrl: string | null;
  amount: string;
  currency: "USD" | "IRT";
  cycle: SubscriptionCycle;
  startDate: string | null;
  endDate: string | null;
  nextRenewalDate: string | null;
  paymentAccountId: string | null;
  paymentAccountName: string | null;
  intermediaryId: string | null;
  intermediaryName: string | null;
  intermediarySlug: string | null;
  intermediaryLogoUrl: string | null;
  isActive: boolean;
  note: string | null;
  daysRemaining: number | null;
  renewalDueSoon: boolean;
};

export type SubscriptionPaymentSummary = {
  serviceSlug: string | null;
  serviceName: string;
  paymentKind: SubscriptionPaymentKind;
  intermediaryName: string | null;
  intermediarySlug: string | null;
  intermediaryLogoUrl: string | null;
  isSunrate: boolean;
  nativeAmount: string | null;
  nativeCurrency: string | null;
  tomanAmount: string;
  paymentDate: string;
};

export type SubscriptionPeriodReport = {
  totalToman: string;
  paymentCount: number;
  byService: Array<{
    key: string;
    name: string;
    slug: string | null;
    totalToman: string;
    count: number;
  }>;
  byMethod: Array<{
    key: string;
    label: string;
    kind: "sunrate" | "intermediary" | "bank";
    slug: string | null;
    logoUrl: string | null;
    totalToman: string;
    count: number;
  }>;
};

export async function listIntermediaries(userId?: string | null): Promise<IntermediaryRow[]> {
  await ensureSubscriptionsSchema();
  const rows = await db
    .select()
    .from(subscriptionIntermediaries)
    .where(
      and(
        eq(subscriptionIntermediaries.isActive, true),
        userId
          ? or(eq(subscriptionIntermediaries.userId, userId), isNull(subscriptionIntermediaries.userId))
          : isNull(subscriptionIntermediaries.userId),
      ),
    )
    .orderBy(asc(subscriptionIntermediaries.createdAt));

  // Ensure canonical presets are always available even on a fresh DB before seeding.
  const existingSlugs = new Set(rows.map((r) => r.slug).filter(Boolean));
  const missingPresets: IntermediaryRow[] = [];
  for (const preset of PRESET_INTERMEDIARIES) {
    if (!existingSlugs.has(preset.slug)) {
      missingPresets.push({
        id: `preset:${preset.slug}`,
        slug: preset.slug,
        nameFa: preset.nameFa,
        logoUrl: null,
        isCustom: false,
      });
    }
  }

  return [
    ...missingPresets,
    ...rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      nameFa: r.nameFa,
      logoUrl: r.logoUrl,
      isCustom: r.userId !== null && !r.slug,
    })),
  ];
}

export async function resolveOrCreateIntermediary(
  userId: string,
  input: { intermediaryId?: string | null; customName?: string | null; logoUrl?: string | null },
  client: any = db,
): Promise<{ id: string; slug: string | null; nameFa: string; logoUrl: string | null } | null> {
  const id = (input.intermediaryId ?? "").trim();
  const customName = (input.customName ?? "").trim();

  if (id.startsWith("preset:")) {
    const slug = id.slice("preset:".length);
    const preset = PRESET_INTERMEDIARIES.find((p) => p.slug === slug);
    if (!preset) return null;
    const [existing] = await client
      .select()
      .from(subscriptionIntermediaries)
      .where(and(eq(subscriptionIntermediaries.slug, slug), isNull(subscriptionIntermediaries.userId)))
      .limit(1);
    if (existing) {
      return { id: existing.id, slug: existing.slug, nameFa: existing.nameFa, logoUrl: existing.logoUrl };
    }
    const [created] = await client
      .insert(subscriptionIntermediaries)
      .values({ userId: null, slug: preset.slug, nameFa: preset.nameFa, logoUrl: null, isActive: true })
      .returning();
    return { id: created.id, slug: created.slug, nameFa: created.nameFa, logoUrl: created.logoUrl };
  }

  if (id && /^[0-9a-f-]{36}$/i.test(id)) {
    const [row] = await client
      .select()
      .from(subscriptionIntermediaries)
      .where(
        and(
          eq(subscriptionIntermediaries.id, id),
          or(eq(subscriptionIntermediaries.userId, userId), isNull(subscriptionIntermediaries.userId)),
        ),
      )
      .limit(1);
    if (row) return { id: row.id, slug: row.slug, nameFa: row.nameFa, logoUrl: row.logoUrl };
  }

  if (customName) {
    const [existing] = await client
      .select()
      .from(subscriptionIntermediaries)
      .where(and(eq(subscriptionIntermediaries.userId, userId), eq(subscriptionIntermediaries.nameFa, customName)))
      .limit(1);
    if (existing) {
      return { id: existing.id, slug: existing.slug, nameFa: existing.nameFa, logoUrl: existing.logoUrl };
    }
    const [created] = await client
      .insert(subscriptionIntermediaries)
      .values({
        userId,
        slug: null,
        nameFa: customName.slice(0, 80),
        logoUrl: input.logoUrl?.trim() || null,
        isActive: true,
      })
      .returning();
    return { id: created.id, slug: created.slug, nameFa: created.nameFa, logoUrl: created.logoUrl };
  }

  return null;
}

export async function listSubscriptions(userId: string, todayIso: string): Promise<SubscriptionRow[]> {
  await ensureSubscriptionsSchema();
  const rows = await db
    .select({
      sub: subscriptions,
      accountName: accounts.name,
      intermediaryName: subscriptionIntermediaries.nameFa,
      intermediarySlug: subscriptionIntermediaries.slug,
      intermediaryLogoUrl: subscriptionIntermediaries.logoUrl,
    })
    .from(subscriptions)
    .leftJoin(accounts, eq(accounts.id, subscriptions.paymentAccountId))
    .leftJoin(subscriptionIntermediaries, eq(subscriptionIntermediaries.id, subscriptions.intermediaryId))
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.isActive), asc(subscriptions.nextRenewalDate), asc(subscriptions.serviceName));

  return rows.map(({ sub, accountName, intermediaryName, intermediarySlug, intermediaryLogoUrl }) => {
    const days = daysRemainingUntil(sub.nextRenewalDate, todayIso);
    return {
      id: sub.id,
      serviceSlug: sub.serviceSlug,
      serviceName: sub.serviceName,
      logoUrl: sub.logoUrl,
      amount: D(sub.amount).toString(),
      currency: sub.currency === "IRT" ? "IRT" : "USD",
      cycle: (sub.cycle === "annual" || sub.cycle === "quarterly" ? sub.cycle : "monthly") as SubscriptionCycle,
      startDate: sub.startDate,
      endDate: sub.endDate,
      nextRenewalDate: sub.nextRenewalDate,
      paymentAccountId: sub.paymentAccountId,
      paymentAccountName: accountName ?? null,
      intermediaryId: sub.intermediaryId,
      intermediaryName: intermediaryName ?? null,
      intermediarySlug: intermediarySlug ?? null,
      intermediaryLogoUrl: intermediaryLogoUrl ?? null,
      isActive: sub.isActive,
      note: sub.note,
      daysRemaining: days,
      renewalDueSoon: sub.isActive && days !== null && days <= 7,
    };
  });
}

export async function createSubscription(
  userId: string,
  input: {
    serviceSlug?: string | null;
    serviceName: string;
    logoUrl?: string | null;
    amount: string;
    currency: "USD" | "IRT";
    cycle: SubscriptionCycle;
    startDate?: string | null;
    endDate?: string | null;
    nextRenewalDate?: string | null;
    paymentAccountId?: string | null;
    intermediaryId?: string | null;
    customIntermediaryName?: string | null;
    isActive?: boolean;
    note?: string | null;
  },
  client: any = db,
): Promise<string> {
  if (client === db) await ensureSubscriptionsSchema();
  const amountVal = D(input.amount);
  if (amountVal.lte(0)) throw new Error("مبلغ اشتراک باید بزرگ‌تر از صفر باشد.");
  const resolvedIntermediary = await resolveOrCreateIntermediary(
    userId,
    { intermediaryId: input.intermediaryId, customName: input.customIntermediaryName },
    client,
  );
  const startDate = input.startDate || null;
  const nextRenewalDate =
    input.nextRenewalDate || (startDate ? addCycleMonths(startDate, input.cycle) : null);

  const [created] = await client
    .insert(subscriptions)
    .values({
      userId,
      serviceSlug: input.serviceSlug?.trim() || null,
      serviceName: input.serviceName.trim().slice(0, 100),
      logoUrl: input.logoUrl?.trim() || null,
      amount: amountVal.toString(),
      currency: input.currency,
      cycle: input.cycle,
      startDate,
      endDate: input.endDate || null,
      nextRenewalDate,
      paymentAccountId:
        input.paymentAccountId && /^[0-9a-f-]{36}$/i.test(input.paymentAccountId) ? input.paymentAccountId : null,
      intermediaryId: resolvedIntermediary?.id ?? null,
      isActive: input.isActive ?? true,
      note: input.note?.trim() || null,
    })
    .returning({ id: subscriptions.id });

  return created.id;
}

export async function updateSubscription(
  userId: string,
  id: string,
  input: {
    serviceSlug?: string | null;
    serviceName?: string;
    logoUrl?: string | null;
    amount?: string;
    currency?: "USD" | "IRT";
    cycle?: SubscriptionCycle;
    startDate?: string | null;
    endDate?: string | null;
    nextRenewalDate?: string | null;
    paymentAccountId?: string | null;
    intermediaryId?: string | null;
    customIntermediaryName?: string | null;
    isActive?: boolean;
    note?: string | null;
  },
): Promise<void> {
  await ensureSubscriptionsSchema();
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.serviceSlug !== undefined) patch.serviceSlug = input.serviceSlug?.trim() || null;
  if (input.serviceName !== undefined) patch.serviceName = input.serviceName.trim().slice(0, 100);
  if (input.logoUrl !== undefined) patch.logoUrl = input.logoUrl?.trim() || null;
  if (input.amount !== undefined) {
    const amt = D(input.amount);
    if (amt.lte(0)) throw new Error("مبلغ اشتراک باید بزرگ‌تر از صفر باشد.");
    patch.amount = amt.toString();
  }
  if (input.currency !== undefined) patch.currency = input.currency;
  if (input.cycle !== undefined) patch.cycle = input.cycle;
  if (input.startDate !== undefined) patch.startDate = input.startDate || null;
  if (input.endDate !== undefined) patch.endDate = input.endDate || null;
  if (input.nextRenewalDate !== undefined) patch.nextRenewalDate = input.nextRenewalDate || null;
  if (input.paymentAccountId !== undefined) {
    patch.paymentAccountId =
      input.paymentAccountId && /^[0-9a-f-]{36}$/i.test(input.paymentAccountId) ? input.paymentAccountId : null;
  }
  if (input.intermediaryId !== undefined || input.customIntermediaryName !== undefined) {
    const resolved = await resolveOrCreateIntermediary(userId, {
      intermediaryId: input.intermediaryId,
      customName: input.customIntermediaryName,
    });
    patch.intermediaryId = resolved?.id ?? null;
  }
  if (input.isActive !== undefined) patch.isActive = input.isActive;
  if (input.note !== undefined) patch.note = input.note?.trim() || null;

  await db
    .update(subscriptions)
    .set(patch as any)
    .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)));
}

export async function toggleSubscriptionActive(userId: string, id: string, isActive: boolean): Promise<void> {
  await ensureSubscriptionsSchema();
  await db
    .update(subscriptions)
    .set({ isActive, updatedAt: new Date() })
    .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)));
}

export async function deleteSubscription(userId: string, id: string): Promise<void> {
  await ensureSubscriptionsSchema();
  await db.delete(subscriptions).where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)));
}

export async function getSubscriptionPaymentByEntryId(
  entryId: string,
  userId?: string | null,
): Promise<SubscriptionPaymentSummary | null> {
  await ensureSubscriptionsSchema();
  const [row] = await db
    .select({
      payment: subscriptionPayments,
      intermediarySlug: subscriptionIntermediaries.slug,
      intermediaryLogoUrl: subscriptionIntermediaries.logoUrl,
    })
    .from(subscriptionPayments)
    .leftJoin(subscriptionIntermediaries, eq(subscriptionIntermediaries.id, subscriptionPayments.intermediaryId))
    .where(
      userId
        ? and(eq(subscriptionPayments.entryId, entryId), eq(subscriptionPayments.userId, userId))
        : eq(subscriptionPayments.entryId, entryId),
    )
    .limit(1);

  if (!row) return null;
  return {
    serviceSlug: row.payment.serviceSlug,
    serviceName: row.payment.serviceName,
    paymentKind: row.payment.paymentKind === "renewal" ? "renewal" : "new",
    intermediaryName: row.payment.intermediaryName,
    intermediarySlug: row.intermediarySlug ?? null,
    intermediaryLogoUrl: row.intermediaryLogoUrl ?? null,
    isSunrate: row.payment.isSunrate,
    nativeAmount: row.payment.nativeAmount ? D(row.payment.nativeAmount).toString() : null,
    nativeCurrency: row.payment.nativeCurrency,
    tomanAmount: D(row.payment.tomanAmount).toFixed(0),
    paymentDate: row.payment.paymentDate,
  };
}

/**
 * Pure aggregation over real recorded subscription payment entries.
 * Only posted (non-void) ledger entries count.
 */
export async function getSubscriptionPeriodReport(
  userId: string,
  fromIso: string,
  toIso: string,
): Promise<SubscriptionPeriodReport> {
  await ensureSubscriptionsSchema();
  const rows = await db
    .select({
      payment: subscriptionPayments,
      accountName: accounts.name,
      intermediarySlug: subscriptionIntermediaries.slug,
      intermediaryLogoUrl: subscriptionIntermediaries.logoUrl,
    })
    .from(subscriptionPayments)
    .innerJoin(journalEntries, eq(journalEntries.id, subscriptionPayments.entryId))
    .leftJoin(accounts, eq(accounts.id, subscriptionPayments.paymentAccountId))
    .leftJoin(subscriptionIntermediaries, eq(subscriptionIntermediaries.id, subscriptionPayments.intermediaryId))
    .where(
      and(
        eq(subscriptionPayments.userId, userId),
        eq(journalEntries.status, "posted"),
        gte(subscriptionPayments.paymentDate, fromIso),
        lte(subscriptionPayments.paymentDate, toIso),
      ),
    );

  let total = D("0");
  const serviceMap = new Map<string, { key: string; name: string; slug: string | null; total: ReturnType<typeof D>; count: number }>();
  const methodMap = new Map<
    string,
    { key: string; label: string; kind: "sunrate" | "intermediary" | "bank"; slug: string | null; logoUrl: string | null; total: ReturnType<typeof D>; count: number }
  >();

  for (const { payment, accountName, intermediarySlug, intermediaryLogoUrl } of rows) {
    const amt = D(payment.tomanAmount);
    total = total.add(amt);

    const svcKey = payment.serviceSlug || payment.serviceName;
    const prevSvc = serviceMap.get(svcKey);
    if (prevSvc) {
      prevSvc.total = prevSvc.total.add(amt);
      prevSvc.count += 1;
    } else {
      serviceMap.set(svcKey, { key: svcKey, name: payment.serviceName, slug: payment.serviceSlug, total: amt, count: 1 });
    }

    const methodKind: "sunrate" | "intermediary" | "bank" = payment.isSunrate
      ? "sunrate"
      : payment.intermediaryName
        ? "intermediary"
        : "bank";
    const methodKey =
      methodKind === "sunrate"
        ? "sunrate"
        : methodKind === "intermediary"
          ? `intermediary:${intermediarySlug || payment.intermediaryName}`
          : `bank:${payment.paymentAccountId || "other"}`;
    const methodLabel =
      methodKind === "sunrate"
        ? "کارت مجازی سان‌رایت"
        : methodKind === "intermediary"
          ? payment.intermediaryName || "واسطه پرداخت"
          : accountName || "حساب بانکی";

    const prevMethod = methodMap.get(methodKey);
    if (prevMethod) {
      prevMethod.total = prevMethod.total.add(amt);
      prevMethod.count += 1;
    } else {
      methodMap.set(methodKey, {
        key: methodKey,
        label: methodLabel,
        kind: methodKind,
        slug: methodKind === "intermediary" ? (intermediarySlug ?? null) : null,
        logoUrl: methodKind === "intermediary" ? (intermediaryLogoUrl ?? null) : null,
        total: amt,
        count: 1,
      });
    }
  }

  return {
    totalToman: total.toFixed(0),
    paymentCount: rows.length,
    byService: [...serviceMap.values()]
      .sort((a, b) => b.total.cmp(a.total))
      .map((s) => ({ key: s.key, name: s.name, slug: s.slug, totalToman: s.total.toFixed(0), count: s.count })),
    byMethod: [...methodMap.values()]
      .sort((a, b) => b.total.cmp(a.total))
      .map((m) => ({
        key: m.key,
        label: m.label,
        kind: m.kind,
        slug: m.slug,
        logoUrl: m.logoUrl,
        totalToman: m.total.toFixed(0),
        count: m.count,
      })),
  };
}
