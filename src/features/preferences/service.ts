import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { recordAuditEvent } from "@/lib/audit";
import { normalizeOccupations } from "@/features/income/occupations";

/** The user's occupations (codes) — orders income suggestions. Empty on any error. */
export async function getUserOccupations(userId: string | null | undefined): Promise<string[]> {
  if (!userId) return [];
  try {
    const [row] = await db
      .select({ occupations: userPreferences.occupations })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return normalizeOccupations(row?.occupations ?? "");
  } catch {
    return [];
  }
}

export async function setUserOccupations(userId: string, input: unknown, client: any = db): Promise<string[]> {
  const occupations = normalizeOccupations(input);
  const value = occupations.join(",");
  await client.insert(userPreferences).values({ userId, occupations: value }).onConflictDoNothing();
  await client
    .update(userPreferences)
    .set({ occupations: value, updatedAt: new Date() })
    .where(eq(userPreferences.userId, userId));
  return occupations;
}

/*
 * ──────────────────────────────────────────────────────────────────────────
 * Global Pro Mode — per-user UI vocabulary preference (Directive §2).
 *
 * DEFAULT IS SIMPLE VIEW (proMode = false): the general UI never shows
 * accounting jargon (کد معین، بدهکار/بستانکار، جزئیات دفتر کل). Those details
 * are revealed across the WHOLE app only when the user enables Pro Mode in
 * تنظیمات → نمایش و حالت حرفه‌ای.
 *
 * TENANCY: every read/write is keyed by the authenticated userId. No shared
 * cache, no global state — the flag of one user can never influence another
 * tenant's render. A missing row, a missing user or a DB error all resolve
 * to the safe default (SIMPLE), never to a privileged view.
 * ──────────────────────────────────────────────────────────────────────────
 */

export const PRO_MODE_DEFAULT = false;

export const getShellPreferences = cache(async function getShellPreferences(
  userId: string | null | undefined,
): Promise<{ proMode: boolean; seenTour: boolean }> {
  if (!userId) return { proMode: PRO_MODE_DEFAULT, seenTour: true };
  try {
    const [row] = await db
      .select({
        proMode: userPreferences.proMode,
        tourSeenAt: userPreferences.tourSeenAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return {
      proMode: row ? row.proMode : PRO_MODE_DEFAULT,
      seenTour: !!row?.tourSeenAt,
    };
  } catch {
    return { proMode: PRO_MODE_DEFAULT, seenTour: true };
  }
});

export const getUserProMode = cache(async function getUserProMode(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return PRO_MODE_DEFAULT;
  try {
    const [row] = await db
      .select({ proMode: userPreferences.proMode })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row ? row.proMode : PRO_MODE_DEFAULT;
  } catch {
    // Fail-safe: any error resolves to the simple, non-jargon view.
    return PRO_MODE_DEFAULT;
  }
});

export async function setUserProMode(
  userId: string,
  proMode: boolean,
): Promise<{ ok: boolean; message: string; proMode: boolean }> {
  try {
    const [existing] = await db
      .select({ id: userPreferences.id, proMode: userPreferences.proMode })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    const now = new Date();
    if (existing) {
      await db
        .update(userPreferences)
        .set({ proMode, updatedAt: now })
        .where(eq(userPreferences.userId, userId));
    } else {
      await db.insert(userPreferences).values({ userId, proMode }).onConflictDoNothing();
      await db
        .update(userPreferences)
        .set({ proMode, updatedAt: now })
        .where(eq(userPreferences.userId, userId));
    }

    await recordAuditEvent({
      action: "UPDATE_USER_PREFERENCES",
      entityType: "user_preferences",
      entityId: userId,
      userId,
      before: { proMode: existing?.proMode ?? PRO_MODE_DEFAULT },
      after: { proMode },
      result: "SUCCESS",
    });

    return {
      ok: true,
      message: proMode ? "حالت حرفه‌ای فعال شد." : "نمای ساده فعال شد.",
      proMode,
    };
  } catch {
    return { ok: false, message: "ذخیره تنظیمات ممکن نشد — دوباره تلاش کنید.", proMode: !proMode };
  }
}

/*
 * ──────────────────────────────────────────────────────────────────────────
 * The one-time guided tour («راهنمای شروع»). Per account: a phone's installed
 * PWA keeps storage apart from its browser, so a device-local flag would show
 * the same person the tour twice. Any error reads as «seen» — a tour that
 * fails to stay dismissed is worse than one that never appears.
 */
export const hasSeenTour = cache(async function hasSeenTour(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return true;
  try {
    const [row] = await db
      .select({ at: userPreferences.tourSeenAt })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return !!row?.at;
  } catch {
    return true;
  }
});

export async function markTourSeen(userId: string): Promise<void> {
  await db.insert(userPreferences).values({ userId, tourSeenAt: new Date() }).onConflictDoNothing();
  await db.update(userPreferences).set({ tourSeenAt: new Date(), updatedAt: new Date() }).where(eq(userPreferences.userId, userId));
}

/*
 * ──────────────────────────────────────────────────────────────────────────
 * Employment & verified active monthly income — used by the Purchase Advisor
 * so stale past income is never treated as active income during unemployment.
 * ──────────────────────────────────────────────────────────────────────────
 */

export type EmploymentStatus = "unemployed" | "temporary_contract" | "stable" | "self_employed" | "unknown";

export type EmploymentProfile = {
  status: EmploymentStatus;
  activeMonthlyIncomeToman: number | null;
  verifiedAt: string | null;
};

const VALID_EMPLOYMENT: ReadonlySet<string> = new Set(["unemployed", "temporary_contract", "stable", "self_employed", "unknown"]);

export async function getEmploymentProfile(userId: string | null | undefined): Promise<EmploymentProfile> {
  if (!userId) return { status: "unknown", activeMonthlyIncomeToman: null, verifiedAt: null };
  try {
    const [row] = await db
      .select({
        employmentStatus: userPreferences.employmentStatus,
        activeMonthlyIncomeToman: userPreferences.activeMonthlyIncomeToman,
        incomeVerifiedAt: userPreferences.incomeVerifiedAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    const status: EmploymentStatus = row?.employmentStatus && VALID_EMPLOYMENT.has(row.employmentStatus)
      ? (row.employmentStatus as EmploymentStatus)
      : "unknown";
    const income = row?.activeMonthlyIncomeToman != null ? Math.round(Number(row.activeMonthlyIncomeToman)) : null;
    const verifiedAt = row?.incomeVerifiedAt instanceof Date
      ? row.incomeVerifiedAt.toISOString()
      : row?.incomeVerifiedAt
        ? String(row.incomeVerifiedAt)
        : null;
    return {
      status,
      activeMonthlyIncomeToman: Number.isFinite(income) ? income : null,
      verifiedAt,
    };
  } catch {
    return { status: "unknown", activeMonthlyIncomeToman: null, verifiedAt: null };
  }
}

export async function setEmploymentProfile(
  userId: string,
  input: { status: EmploymentStatus; activeMonthlyIncomeToman?: number | null },
): Promise<EmploymentProfile> {
  const status: EmploymentStatus = VALID_EMPLOYMENT.has(input.status) ? input.status : "unknown";
  const incomeNum =
    status === "unemployed"
      ? 0
      : input.activeMonthlyIncomeToman != null && Number.isFinite(input.activeMonthlyIncomeToman) && input.activeMonthlyIncomeToman >= 0
        ? Math.round(input.activeMonthlyIncomeToman)
        : null;
  const now = new Date();
  await db.insert(userPreferences).values({ userId }).onConflictDoNothing();
  await db
    .update(userPreferences)
    .set({
      employmentStatus: status,
      activeMonthlyIncomeToman: incomeNum != null ? String(incomeNum) : null,
      incomeVerifiedAt: now,
      updatedAt: now,
    })
    .where(eq(userPreferences.userId, userId));
  return { status, activeMonthlyIncomeToman: incomeNum, verifiedAt: now.toISOString() };
}

/*
 * ──────────────────────────────────────────────────────────────────────────
 * Structured Financial Profile — emergency cash floor, risk tolerance, and
 * preferred asset liquidation order used by the AI advisor.
 * ──────────────────────────────────────────────────────────────────────────
 */

export type RiskTolerance = "conservative" | "moderate" | "aggressive" | "unknown";

export type FinancialProfile = {
  emergencyCashFloorToman: number | null;
  riskTolerance: RiskTolerance;
  liquidationPriority: string[];
};

const VALID_RISK: ReadonlySet<string> = new Set(["conservative", "moderate", "aggressive", "unknown"]);
export const DEFAULT_LIQUIDATION_PRIORITY = [
  "bank_cash",
  "exchange_toman",
  "stablecoin",
  "gold",
  "crypto",
  "deposit",
  "property_vehicle",
];
const VALID_LIQUIDATION_STEPS: ReadonlySet<string> = new Set(DEFAULT_LIQUIDATION_PRIORITY);

function normalizeLiquidationPriority(input: unknown): string[] {
  if (!Array.isArray(input)) return [...DEFAULT_LIQUIDATION_PRIORITY];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    const s = typeof item === "string" ? item.trim() : "";
    if (s && VALID_LIQUIDATION_STEPS.has(s) && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out.length ? out : [...DEFAULT_LIQUIDATION_PRIORITY];
}

export async function getFinancialProfile(userId: string | null | undefined): Promise<FinancialProfile> {
  if (!userId) {
    return {
      emergencyCashFloorToman: null,
      riskTolerance: "unknown",
      liquidationPriority: [...DEFAULT_LIQUIDATION_PRIORITY],
    };
  }
  try {
    const [row] = await db
      .select({
        emergencyCashFloorToman: userPreferences.emergencyCashFloorToman,
        riskTolerance: userPreferences.riskTolerance,
        liquidationPriority: userPreferences.liquidationPriority,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    const floor = row?.emergencyCashFloorToman != null ? Math.round(Number(row.emergencyCashFloorToman)) : null;
    const riskTolerance: RiskTolerance =
      row?.riskTolerance && VALID_RISK.has(row.riskTolerance) ? (row.riskTolerance as RiskTolerance) : "unknown";
    return {
      emergencyCashFloorToman: floor != null && Number.isFinite(floor) && floor >= 0 ? floor : null,
      riskTolerance,
      liquidationPriority: normalizeLiquidationPriority(row?.liquidationPriority),
    };
  } catch {
    return {
      emergencyCashFloorToman: null,
      riskTolerance: "unknown",
      liquidationPriority: [...DEFAULT_LIQUIDATION_PRIORITY],
    };
  }
}

export async function setFinancialProfile(
  userId: string,
  input: {
    emergencyCashFloorToman?: number | null;
    riskTolerance?: RiskTolerance;
    liquidationPriority?: string[] | null;
  },
): Promise<FinancialProfile> {
  const existing = await getFinancialProfile(userId);
  const emergencyCashFloorToman =
    input.emergencyCashFloorToman !== undefined
      ? input.emergencyCashFloorToman != null && Number.isFinite(input.emergencyCashFloorToman) && input.emergencyCashFloorToman >= 0
        ? Math.round(input.emergencyCashFloorToman)
        : null
      : existing.emergencyCashFloorToman;
  const riskTolerance: RiskTolerance =
    input.riskTolerance !== undefined
      ? VALID_RISK.has(input.riskTolerance)
        ? input.riskTolerance
        : "unknown"
      : existing.riskTolerance;
  const liquidationPriority =
    input.liquidationPriority !== undefined
      ? normalizeLiquidationPriority(input.liquidationPriority)
      : existing.liquidationPriority;

  const now = new Date();
  await db.insert(userPreferences).values({ userId }).onConflictDoNothing();
  await db
    .update(userPreferences)
    .set({
      emergencyCashFloorToman: emergencyCashFloorToman != null ? String(emergencyCashFloorToman) : null,
      riskTolerance,
      liquidationPriority,
      updatedAt: now,
    })
    .where(eq(userPreferences.userId, userId));

  return { emergencyCashFloorToman, riskTolerance, liquidationPriority };
}
