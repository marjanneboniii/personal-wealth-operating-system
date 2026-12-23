import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts, deposits,
  assetClasses,
  assets,
  currencies,
  portfolioSnapshots,
  portfolioValuations,
  realEstateProperties,
  rwaOwnershipRecords,
  rwaValuationEvents,
  vehicleAssets,
  vehicleValuationSnapshots,
  wallexAssetCatalog,
} from "@/db/schema";
import {
  getAccountBalances,
  getHoldings,
  getOpenLots,
  hasMultipleUsers,
} from "@/features/ledger/queries";
import { D, Decimal } from "@/domain/decimal";
import { persianAssetName, todayIso } from "@/lib/format";
import { getLatestUsdIrtRateForUser } from "@/lib/fx";
import { calculateMarketValuation, valueCoinGeckoAssets } from "@/features/valuation/service";
import { calculateRoi, calculateUnrealizedPnl } from "./valuation";
import { loadDcaForAssets, type AssetDca } from "./dca";
import { loadStablecoinTomanCost, type StablecoinCost } from "./stablecoinCost";
import { isStablecoinSymbol } from "@/lib/stablecoins";
import { calculateAssetAllocation } from "./allocation";
import type { AssetValuation, PortfolioSummary, ValuationBasis } from "./types";
import { REAL_ESTATE_LOGO } from "@/features/branding/persianIcons";
import { resolveAssetLogo } from "@/features/branding/assetLogo";
import { isOrphanedRwaAssetWithClass } from "@/features/rwa/orphanFilter";
import { isTomanBankAccount } from "@/features/trade/rules";
import { isReceivable } from "@/features/planning/obligations";

/**
 * Vehicle logo. `existing` is the STORED asset logo and always wins, so a
 * vehicle a user registered earlier keeps the artwork it was saved with.
 */
function logoForVehicleBrand(brand: string | null | undefined, existing?: string | null): string {
  return resolveAssetLogo({ logoUrl: existing, brandName: brand, assetType: "vehicle" });
}

/**
 * Logo for a ledger-held asset. Order is the canonical resolver order:
 * stored metadata → PersianLabs brand → CoinGecko → placeholder.
 */
function logoForSymbol(
  symbol: string,
  existing?: string | null,
  meta?: { className?: string | null; coingeckoId?: string | null; name?: string | null },
): string | null {
  return resolveAssetLogo({
    logoUrl: existing,
    symbol,
    name: meta?.name ?? null,
    className: meta?.className ?? null,
    coingeckoId: meta?.coingeckoId ?? null,
  });
}

const MARKET_CLASS_CODES = new Set([
  "crypto",
  "stable",
  "stock",
  "security",
]);

async function resolveValuationUserId(explicitUserId?: string): Promise<string | null> {
  if (explicitUserId) return explicitUserId;
  try {
    const { getCurrentUser } = await import("@/lib/auth");
    return (await getCurrentUser())?.id ?? null;
  } catch (error: any) {
    if (error?.message?.includes("Authentication/Database error")) throw error;
    return null;
  }
}

/**
 * The DCA card of a stablecoin, from its average Toman cost — never from lots.
 * Totals are the HELD position (a tether balance turns over constantly, so a
 * lifetime "invested" sum would only inflate the portfolio's invested figure).
 */
function stablecoinDca(
  assetId: string,
  quantity: string,
  costUsd: string,
  model: StablecoinCost | undefined,
  fxRate: string,
): AssetDca {
  const qty = D(quantity);
  const avgToman = model && D(model.avgToman).gt(0) ? D(model.avgToman) : null;
  const costToman = avgToman ? avgToman.mul(qty) : D(costUsd).mul(fxRate);
  const paid = model ? D(model.tomanPaidQuantity) : Decimal.zero();
  const tomanQty = paid.lt(qty) ? paid : qty;
  return {
    assetId,
    quantityHeld: qty.toString(),
    totalCostUsd: D(costUsd).toString(),
    totalCostToman: costToman.toFixed(0),
    dcaUnitPriceUsd: qty.gt(0) ? D(costUsd).div(qty).toFixed(2) : "0",
    dcaUnitPriceToman: qty.gt(0) ? costToman.div(qty).toFixed(0) : "0",
    quantityBought: qty.toString(),
    totalInvestedUsd: D(costUsd).toString(),
    totalInvestedToman: costToman.toFixed(0),
    tomanDenominatedQuantity: tomanQty.toString(),
    usdDenominatedQuantity: qty.sub(tomanQty).toString(),
    hasEstimatedFx: !avgToman || !!model?.estimated,
    fallbackFxRate: fxRate,
    lotCount: 0,
  };
}

async function historicalTomanCostByAsset(userId: string | null): Promise<Map<string, string>> {
  const response = await db.execute(sql`
    select l.asset_id as "assetId",
           sum(l.qty_remaining * l.unit_cost_base * coalesce(l.purchase_fx_rate, fx.fx_rate))::text as "costToman"
    from lots l
      join assets ast on ast.id = l.asset_id
      join asset_classes ac on ac.id = ast.class_id
      join entry_fx_snapshots fx on fx.entry_id = l.open_entry_id
    where l.qty_remaining > 0
      and ast.deleted_at is null
      and not ${isOrphanedRwaAssetWithClass("ast", "ac")}
      ${userId ? sql`and l.user_id = ${userId}` : sql``}
    group by l.asset_id
  `);
  return new Map((response.rows as Array<{ assetId: string; costToman: string }>).map((row) => [row.assetId, row.costToman]));
}

/**
 * Real assets (property / vehicle / generic RWA) that live in their own
 * registry tables but have no remaining ledger quantity. Overlay is READ ONLY:
 * it never posts, never opens lots, and never rewrites cost basis.
 */
async function loadUnheldRealAssets(input: {
  userId: string | null;
  fxRate: string;
  alreadyHeld: Set<string>;
}): Promise<AssetValuation[]> {
  const { userId, fxRate, alreadyHeld } = input;
  const extras: AssetValuation[] = [];
  const seen = new Set(alreadyHeld);

  const push = (row: AssetValuation) => {
    if (seen.has(row.assetId)) return;
    if (!D(row.currentValue).abs().gt("0.00000001") && !D(row.costBasis).abs().gt("0.00000001")) return;
    seen.add(row.assetId);
    extras.push(row);
  };

  const [propertyRows, vehicleRows, ownershipRows] = await Promise.all([
    db
      .select({
        assetId: realEstateProperties.assetId,
        symbol: assets.symbol,
        name: assets.name,
        logoUrl: assets.logoUrl,
        decimals: assets.decimals,
        className: assetClasses.name,
        classColor: assetClasses.color,
        currentValueUsd: realEstateProperties.currentValueUsd,
        currentValueToman: realEstateProperties.currentValueToman,
        purchaseValueUsd: realEstateProperties.purchaseValueUsd,
        purchasePriceToman: realEstateProperties.purchasePriceToman,
        valuationDate: realEstateProperties.valuationDate,
      })
      .from(realEstateProperties)
      .innerJoin(assets, eq(assets.id, realEstateProperties.assetId))
      .innerJoin(assetClasses, eq(assetClasses.id, assets.classId))
      .where(and(
        isNull(assets.deletedAt),
        userId ? eq(realEstateProperties.userId, userId) : sql`1=1`,
      )),
    db
      .select({
        vehicleId: vehicleAssets.id,
        assetId: vehicleAssets.assetId,
        catalogId: vehicleAssets.catalogId,
        symbol: assets.symbol,
        name: assets.name,
        logoUrl: assets.logoUrl,
        decimals: assets.decimals,
        className: assetClasses.name,
        classColor: assetClasses.color,
        status: vehicleAssets.status,
        brand: vehicleAssets.brand,
        purchaseValueUsd: vehicleAssets.purchaseValueUsd,
        purchasePriceToman: vehicleAssets.purchasePriceToman,
      })
      .from(vehicleAssets)
      .innerJoin(assets, eq(assets.id, vehicleAssets.assetId))
      .innerJoin(assetClasses, eq(assetClasses.id, assets.classId))
      .where(and(
        isNull(assets.deletedAt),
        userId ? eq(vehicleAssets.userId, userId) : sql`1=1`,
        sql`coalesce(${vehicleAssets.status}, 'active') <> 'sold'`,
      )),
    db
      .select({
        assetId: rwaOwnershipRecords.assetId,
        symbol: assets.symbol,
        name: assets.name,
        logoUrl: assets.logoUrl,
        decimals: assets.decimals,
        className: assetClasses.name,
        classColor: assetClasses.color,
        purchaseToman: rwaOwnershipRecords.acquisitionPriceIRR,
      })
      .from(rwaOwnershipRecords)
      .innerJoin(assets, eq(assets.id, rwaOwnershipRecords.assetId))
      .innerJoin(assetClasses, eq(assetClasses.id, assets.classId))
      .where(and(
        isNull(assets.deletedAt),
        eq(rwaOwnershipRecords.isActive, true),
        userId ? eq(rwaOwnershipRecords.userId, userId) : sql`1=1`,
      )),
  ]);

  for (const row of propertyRows) {
    const currentValue = row.currentValueUsd?.toString()
      ?? (row.currentValueToman && D(fxRate).gt(0) ? D(row.currentValueToman).div(fxRate).toString() : "0");
    const currentValueToman = row.currentValueToman
      ? D(row.currentValueToman).toFixed(0)
      : D(currentValue).mul(fxRate).toFixed(0);
    const costBasis = row.purchaseValueUsd?.toString() ?? currentValue;
    const historicalCostToman = row.purchasePriceToman ? D(row.purchasePriceToman).toFixed(0) : null;
    push({
      assetId: row.assetId,
      symbol: row.symbol,
      name: row.name,
      logoUrl: row.logoUrl ?? REAL_ESTATE_LOGO,
      className: row.className,
      classColor: row.classColor,
      decimals: row.decimals,
      quantity: "1",
      marketPrice: currentValue,
      marketCurrencyCode: "USD",
      costBasisToman: "0",
      currentValue,
      currentValueToman,
      costBasis,
      historicalCostToman,
      unrealizedPnl: calculateUnrealizedPnl(currentValue, costBasis),
      unrealizedPnlToman: historicalCostToman
        ? D(currentValueToman).sub(historicalCostToman).toFixed(0)
        : D(calculateUnrealizedPnl(currentValue, costBasis)).mul(fxRate).toFixed(0),
      roiPercentage: calculateRoi(currentValue, costBasis),
      sharePercentage: "0",
      valuationBasis: "manual_real_asset",
      priceFreshness: "fresh",
      priceObservedAt: row.valuationDate ? `${row.valuationDate}T00:00:00.000Z` : null,
    });
  }

  const vehicleIds = vehicleRows.map((row) => row.vehicleId);
  const ownedIds = ownershipRows.map((row) => row.assetId).filter((id) => !seen.has(id));
  const [snapshotRows, genericValuationRows] = await Promise.all([
    vehicleIds.length
      ? db
          .select()
          .from(vehicleValuationSnapshots)
          .where(inArray(vehicleValuationSnapshots.userVehicleId, vehicleIds))
          .orderBy(desc(vehicleValuationSnapshots.snapshotDate), desc(vehicleValuationSnapshots.createdAt))
      : Promise.resolve([]),
    ownedIds.length
      ? db
          .select()
          .from(rwaValuationEvents)
          .where(and(
            inArray(rwaValuationEvents.assetId, ownedIds),
            userId ? eq(rwaValuationEvents.userId, userId) : sql`1=1`,
          ))
          .orderBy(desc(rwaValuationEvents.valuationDate), desc(rwaValuationEvents.createdAt))
      : Promise.resolve([]),
  ]);

  const latestByVehicle = new Map<string, (typeof snapshotRows)[number]>();
  for (const snap of snapshotRows) {
    if (snap.userVehicleId && !latestByVehicle.has(snap.userVehicleId)) {
      latestByVehicle.set(snap.userVehicleId, snap);
    }
  }

  for (const row of vehicleRows) {
    const snap = latestByVehicle.get(row.vehicleId);
    const currentValue = snap?.currentValueUsd?.toString()
      ?? row.purchaseValueUsd?.toString()
      ?? "0";
    const currentValueToman = snap?.currentValueToman
      ? D(snap.currentValueToman).toFixed(0)
      : row.purchasePriceToman
        ? D(row.purchasePriceToman).toFixed(0)
        : D(currentValue).mul(fxRate).toFixed(0);
    const costBasis = row.purchaseValueUsd?.toString() ?? currentValue;
    const historicalCostToman = row.purchasePriceToman ? D(row.purchasePriceToman).toFixed(0) : null;
    push({
      assetId: row.assetId,
      symbol: row.symbol,
      name: row.name,
      logoUrl: logoForVehicleBrand(row.brand, row.logoUrl),
      className: row.className,
      classColor: row.classColor,
      decimals: row.decimals,
      quantity: "1",
      marketPrice: currentValue,
      marketCurrencyCode: "USD",
      costBasisToman: "0",
      currentValue,
      currentValueToman,
      costBasis,
      historicalCostToman,
      unrealizedPnl: calculateUnrealizedPnl(currentValue, costBasis),
      unrealizedPnlToman: historicalCostToman
        ? D(currentValueToman).sub(historicalCostToman).toFixed(0)
        : D(calculateUnrealizedPnl(currentValue, costBasis)).mul(fxRate).toFixed(0),
      roiPercentage: calculateRoi(currentValue, costBasis),
      sharePercentage: "0",
      valuationBasis: "manual_real_asset",
      priceFreshness: snap ? "fresh" : "unavailable",
      priceObservedAt: snap?.snapshotDate ? `${snap.snapshotDate}T00:00:00.000Z` : null,
    });
  }
  const latestGeneric = new Map<string, (typeof genericValuationRows)[number]>();
  for (const row of genericValuationRows) {
    if (!latestGeneric.has(row.assetId)) latestGeneric.set(row.assetId, row);
  }

  for (const row of ownershipRows) {
    const generic = latestGeneric.get(row.assetId);
    const purchaseToman = row.purchaseToman ? D(row.purchaseToman).toFixed(0) : null;
    let currentValue = "0";
    let currentValueToman = purchaseToman ?? "0";
    if (generic?.priceUSD) {
      currentValue = D(generic.priceUSD).toString();
      currentValueToman = generic.priceIRR
        ? D(generic.priceIRR).toFixed(0)
        : D(currentValue).mul(fxRate).toFixed(0);
    } else if (generic?.priceIRR) {
      currentValueToman = D(generic.priceIRR).toFixed(0);
      currentValue = D(fxRate).gt(0) ? D(currentValueToman).div(fxRate).toString() : "0";
    } else if (purchaseToman && D(fxRate).gt(0)) {
      currentValue = D(purchaseToman).div(fxRate).toString();
      currentValueToman = purchaseToman;
    }
    const costBasis = purchaseToman && D(fxRate).gt(0) ? D(purchaseToman).div(fxRate).toString() : currentValue;
    push({
      assetId: row.assetId,
      symbol: row.symbol,
      name: row.name,
      logoUrl: row.logoUrl ?? null,
      className: row.className,
      classColor: row.classColor,
      decimals: row.decimals,
      quantity: "1",
      marketPrice: currentValue,
      marketCurrencyCode: "USD",
      costBasisToman: "0",
      currentValue,
      currentValueToman,
      costBasis,
      historicalCostToman: purchaseToman,
      unrealizedPnl: calculateUnrealizedPnl(currentValue, costBasis),
      unrealizedPnlToman: purchaseToman
        ? D(currentValueToman).sub(purchaseToman).toFixed(0)
        : "0",
      roiPercentage: calculateRoi(currentValue, costBasis),
      sharePercentage: "0",
      valuationBasis: "manual_real_asset",
      priceFreshness: generic ? "fresh" : "unavailable",
      priceObservedAt: generic?.valuationDate ? `${generic.valuationDate}T00:00:00.000Z` : null,
    });
  }

  return extras;
}

/**
 * دارایی‌های ثبت‌شده بدون موجودی — registered identities that carry no position.
 *
 * THE UX CLIFF THIS CLOSES
 * This app separates an asset's IDENTITY (the global `assets` catalogue: «این
 * صندوق وجود دارد») from a user's POSITION in it (the tenant-scoped ledger:
 * «چقدر از آن دارم»). That separation is correct — a registration is not a
 * purchase, and only a real transaction may open a FIFO lot.
 *
 * But `getPortfolioValuation` drops every zero-quantity holding, and every
 * asset page reads from it. So a user who registered eight funds and had not
 * yet recorded their buys saw EIGHT EMPTY SCREENS and reasonably concluded the
 * feature was broken. Nothing was broken; the work they had done was invisible.
 *
 * This returns exactly those rows so a page can say «ثبت شده، ولی خریدی برایش
 * وارد نشده» and link to the purchase flow. It is a pure DERIVATION of
 * `getHoldings` — no new query, no write, no change to what counts as a
 * holding and no change to any valuation figure.
 *
 * Tenant scoping is inherited from `getHoldings`, which is fail-closed.
 */
export type UnheldRegistration = {
  assetId: string;
  symbol: string;
  name: string;
  className: string;
  classColor: string | null;
};

export async function listRegisteredWithoutHoldings(
  userId?: string,
): Promise<UnheldRegistration[]> {
  const u = await resolveValuationUserId(userId);
  // Fail-closed, exactly like every other read model here: with no resolvable
  // identity in a multi-tenant database this returns nothing rather than
  // degrading to a global read.
  if (!u && (await hasMultipleUsers())) return [];

  /*
   * Scoped by the tenant's OWN ASSET ACCOUNTS, not by the global `assets`
   * catalogue.
   *
   * This distinction is the whole correctness of the query. `assets` is a
   * SHARED catalogue — «صندوق طلای عیار مفید exists» is not private
   * information, and one row serves every tenant. What is private is whether a
   * given person registered it, and that lives in `accounts.user_id`.
   *
   * Deriving this from `getHoldings` was wrong for exactly that reason: it
   * selects `from assets` and left-joins the ledger, so every tenant got a
   * zero-quantity row for every asset any tenant had ever registered. The
   * valuation never showed it because it drops zero rows — surfacing those rows
   * is what made the leak reachable, and a regression test caught it.
   */
  const response = await db.execute(sql`
    select ast.id          as "assetId",
           ast.symbol      as "symbol",
           ast.name        as "name",
           ac.name         as "className",
           ac.color        as "classColor"
      from accounts acc
      join assets ast        on ast.id = acc.asset_id
      join asset_classes ac  on ac.id = ast.class_id
      left join postings p   on p.account_id = acc.id
      left join journal_entries je
             on je.id = p.entry_id and je.status = 'posted'
     where acc.type = 'asset'
       and acc.deleted_at is null
       and ast.deleted_at is null
       and not ${isOrphanedRwaAssetWithClass("ast", "ac")}
       -- A zero bank balance is a fact about this month, not an unfinished
       -- registration; listing it here would bury the instruments the user
       -- actually needs to act on.
       and ac.name not in ('نقد و بانک', 'Cash', 'استیبل‌کوین', 'Stablecoin')
       ${u ? sql`and acc.user_id = ${u}` : sql``}
     group by ast.id, ast.symbol, ast.name, ac.name, ac.color
    having coalesce(sum(case when je.id is not null then p.quantity else 0 end), 0) = 0
     order by ast.symbol
  `);

  return (response.rows as Array<{
    assetId: string;
    symbol: string;
    name: string;
    className: string;
    classColor: string | null;
  }>).map((row) => ({
    ...row,
    name: persianAssetName(row.symbol, row.name),
    classColor: row.classColor ?? null,
  }));
}

/**
 * Complete current Portfolio Valuation.
 *
 * Accounting is READ ONLY: holdings, quantities, FIFO lots, cost basis and
 * balances are consumed through existing query primitives. This service has
 * no journal/posting/lot/account mutation path.
 *
 * FAIL-CLOSED (multi-user isolation): with no resolvable identity in a
 * multi-tenant database the valuation returns an EMPTY summary — it never
 * degrades to a global (tenant-blending) read via `WHERE 1=1`.
 */
export async function getPortfolioValuation(
  valuationDate = todayIso(),
  explicitUserId?: string,
): Promise<PortfolioSummary> {
  const userId = await resolveValuationUserId(explicitUserId);
  if (!userId && (await hasMultipleUsers())) {
    return {
      totalNetWorth: "0",
      totalNetWorthToman: "0",
      totalCostBasis: "0",
      totalCostBasisToman: "0",
      totalUnrealizedPnl: "0",
      totalUnrealizedPnlToman: "0",
      overallRoiPercentage: "0",
      assetValuations: [],
      allocationByClass: [],
      valuationDate,
      baseCurrencyCode: "USD",
      currentFxRate: "0",
      priceStatus: { fresh: 0, stale: 0, unavailable: 0 },
    };
  }

  const [holdings, openLots, fx, historicalTomanCosts] = await Promise.all([
    getHoldings(userId ?? undefined),
    getOpenLots(undefined, userId ?? undefined),
    getLatestUsdIrtRateForUser(userId),
    historicalTomanCostByAsset(userId),
  ]);

  const activeHoldings = holdings.filter((holding) => D(holding.quantity).abs().gt("0.00000001"));
  const assetIds = activeHoldings.map((holding) => holding.assetId);

  const stableHoldings = activeHoldings.filter((holding) => isStablecoinSymbol(holding.symbol));
  const [
    metadataRows,
    realEstateRows,
    heldVehicleRows,
    genericOwnershipRows,
    genericValuationRows,
    stableCost,
  ] = await Promise.all([
    assetIds.length
      ? db
          .select({
            assetId: assets.id,
            pricingMethod: assets.pricingMethod,
            coingeckoId: assets.coingeckoId,
            logoUrl: assets.logoUrl,
            classCode: assetClasses.code,
          })
          .from(assets)
          .innerJoin(assetClasses, eq(assetClasses.id, assets.classId))
          .where(inArray(assets.id, assetIds))
      : Promise.resolve([]),
    assetIds.length
      ? db
          .select({
            assetId: realEstateProperties.assetId,
            currentValueUsd: realEstateProperties.currentValueUsd,
            currentValueToman: realEstateProperties.currentValueToman,
            purchasePriceToman: realEstateProperties.purchasePriceToman,
            valuationDate: realEstateProperties.valuationDate,
          })
          .from(realEstateProperties)
          .where(and(
            inArray(realEstateProperties.assetId, assetIds),
            userId ? eq(realEstateProperties.userId, userId) : sql`1=1`,
          ))
      : Promise.resolve([]),
    // A vehicle bought from a bank account is carried in the ledger (quantity 1),
    // so it arrives here as a holding and `loadUnheldRealAssets` skips it. Its
    // value must still be its latest valuation snapshot — never the purchase price
    // frozen in the ledger's cost basis.
    assetIds.length
      ? db
          .select({
            vehicleId: vehicleAssets.id,
            assetId: vehicleAssets.assetId,
            purchaseValueUsd: vehicleAssets.purchaseValueUsd,
            purchasePriceToman: vehicleAssets.purchasePriceToman,
          })
          .from(vehicleAssets)
          .where(and(
            inArray(vehicleAssets.assetId, assetIds),
            userId ? eq(vehicleAssets.userId, userId) : sql`1=1`,
            sql`coalesce(${vehicleAssets.status}, 'active') <> 'sold'`,
          ))
      : Promise.resolve([]),
    assetIds.length
      ? db
          .select({
            assetId: rwaOwnershipRecords.assetId,
            purchaseToman: rwaOwnershipRecords.acquisitionPriceIRR,
          })
          .from(rwaOwnershipRecords)
          .where(and(
            inArray(rwaOwnershipRecords.assetId, assetIds),
            eq(rwaOwnershipRecords.isActive, true),
            userId ? eq(rwaOwnershipRecords.userId, userId) : sql`1=1`,
          ))
      : Promise.resolve([]),
    assetIds.length
      ? db
          .select()
          .from(rwaValuationEvents)
          .where(and(
            inArray(rwaValuationEvents.assetId, assetIds),
            userId ? eq(rwaValuationEvents.userId, userId) : sql`1=1`,
          ))
          .orderBy(desc(rwaValuationEvents.valuationDate), desc(rwaValuationEvents.createdAt))
      : Promise.resolve([]),
    // Stablecoins are money: their cost never comes from FIFO lots (a swap opens
    // and consumes none, so a setup lot would linger forever). Dollars: tether
    // is face value (cost = quantity, P&L 0), other coins their book value.
    // Toman: the weighted average of what each acquisition actually cost.
    loadStablecoinTomanCost(
      stableHoldings.map((holding) => holding.assetId),
      userId,
      fx.rate,
    ),
  ]);

  const metadata = new Map(metadataRows.map((row) => [row.assetId, row]));
  const realEstate = new Map(realEstateRows.map((row) => [row.assetId, row]));
  const genericPurchaseToman = new Map(genericOwnershipRows.map((row) => [row.assetId, row.purchaseToman?.toString() ?? null]));
  const latestGenericValuation = new Map<string, (typeof genericValuationRows)[number]>();
  for (const row of genericValuationRows) {
    if (!latestGenericValuation.has(row.assetId)) latestGenericValuation.set(row.assetId, row);
  }

  const heldVehicleSnapshots = heldVehicleRows.length
    ? await db
        .select()
        .from(vehicleValuationSnapshots)
        .where(inArray(vehicleValuationSnapshots.userVehicleId, heldVehicleRows.map((row) => row.vehicleId)))
        .orderBy(desc(vehicleValuationSnapshots.snapshotDate), desc(vehicleValuationSnapshots.createdAt))
    : [];
  const latestHeldVehicleSnapshot = new Map<string, (typeof heldVehicleSnapshots)[number]>();
  for (const snap of heldVehicleSnapshots) {
    if (snap.userVehicleId && !latestHeldVehicleSnapshot.has(snap.userVehicleId)) {
      latestHeldVehicleSnapshot.set(snap.userVehicleId, snap);
    }
  }
  const heldVehicles = new Map(
    heldVehicleRows.map((row) => [row.assetId, { ...row, snap: latestHeldVehicleSnapshot.get(row.vehicleId) ?? null }]),
  );
  for (const holding of stableHoldings) {
    const model = stableCost.get(holding.assetId);
    if (model && D(model.avgToman).gt(0)) {
      historicalTomanCosts.set(holding.assetId, D(model.avgToman).mul(D(holding.quantity)).toFixed(0));
    } else {
      historicalTomanCosts.delete(holding.assetId);
    }
  }

  const costBasisByAsset = new Map<string, string>();
  for (const holding of activeHoldings) {
    if (isStablecoinSymbol(holding.symbol)) {
      costBasisByAsset.set(holding.assetId, holding.symbol.toUpperCase() === "USDT" ? holding.quantity : holding.costBase);
      continue;
    }
    if (holding.symbol === "IRT" || holding.symbol === "IRR") {
      const tomanQty = holding.symbol === "IRR" ? D(holding.quantity).div("10") : D(holding.quantity);
      costBasisByAsset.set(holding.assetId, tomanQty.div(fx.rate).toString());
      continue;
    }
    const assetLots = openLots.filter((lot) => lot.assetId === holding.assetId);
    const cost = assetLots.length
      ? assetLots.reduce((sum, lot) => sum.add(D(lot.qtyRemaining).mul(lot.unitCostBase)), Decimal.zero())
      : D(holding.costBase);
    costBasisByAsset.set(holding.assetId, cost.toString());
  }

  const marketInputs = activeHoldings.flatMap((holding) => {
    const meta = metadata.get(holding.assetId);
    if (!meta?.coingeckoId || meta.pricingMethod !== "coingecko") return [];
    return [{
      assetId: holding.assetId,
      symbol: holding.symbol,
      coingeckoId: meta.coingeckoId,
      quantity: holding.quantity,
      costBasisUsd: costBasisByAsset.get(holding.assetId) ?? holding.costBase,
      currentTomanPerUsd: fx.rate,
      historicalCostToman: historicalTomanCosts.get(holding.assetId) ?? null,
    }];
  });
  const marketValuations = await valueCoinGeckoAssets(marketInputs);

  let totalNetWorth = Decimal.zero();
  let totalNetWorthToman = Decimal.zero();
  let totalCostBasis = Decimal.zero();
  let totalUnrealizedPnl = Decimal.zero();
  let totalUnrealizedPnlToman = Decimal.zero();
  const assetValuations: AssetValuation[] = [];

  for (const holding of activeHoldings) {
    const qty = D(holding.quantity);
    const costBasis = costBasisByAsset.get(holding.assetId) ?? holding.costBase;
    const meta = metadata.get(holding.assetId);
    const market = marketValuations.get(holding.assetId);
    const property = realEstate.get(holding.assetId);
    const vehicle = heldVehicles.get(holding.assetId);
    const generic = latestGenericValuation.get(holding.assetId);
    const isMarketClass = !!meta && MARKET_CLASS_CODES.has(meta.classCode.toLowerCase());

    let marketPrice = "0";
    let currentValue = costBasis;
    let currentValueToman = D(costBasis).mul(fx.rate).toFixed(0);
    let historicalCostToman = historicalTomanCosts.get(holding.assetId) ?? null;
    let unrealizedPnl = "0";
    let unrealizedPnlToman = "0";
    let valuationBasis: ValuationBasis = "cost_basis_fallback";
    // Which side is the anchor of THIS row (see AssetValuation.valuationBase):
    // "usd" = a market/face USD figure with Toman derived, "toman" = a stored
    // Toman figure with USD derived. Default is the USD-anchored market path.
    let valuationBase: NonNullable<AssetValuation["valuationBase"]> = "usd";
    let priceFreshness: AssetValuation["priceFreshness"] = "unavailable";
    let priceObservedAt: string | null = null;
    let priceFailureCode: string | undefined;

    // The settings rate IS the Tether rate (owner decision): in the Iranian
    // market «نرخ دلار» is quoted as USDT/Toman, so a Tether balance must land
    // on exactly the rate the user sees — not on rate × CoinGecko's $0.9997,
    // which rendered 235,000 as 234,933. Tether is therefore face-valued like
    // USD instead of taking the market-price branch below.
    const isTetherFaceValue = holding.symbol === "USDT";

    if (market && !isTetherFaceValue) {
      marketPrice = market.currentPriceUsd ?? "0";
      currentValue = market.currentValueUsd;
      currentValueToman = market.currentValueToman;
      historicalCostToman = market.historicalCostToman;
      unrealizedPnl = market.unrealizedPnlUsd;
      unrealizedPnlToman = market.unrealizedPnlToman;
      valuationBasis = market.currentPriceUsd ? "coingecko" : "cost_basis_fallback";
      priceFreshness = market.freshness;
      priceObservedAt = market.observedAt;
      priceFailureCode = market.failureCode;
    } else if (holding.symbol === "USD" || isTetherFaceValue) {
      // USD Balance = Z USD (canonical, fixed vs FX), Toman Valuation = Z * Rate (derived, changes)
      marketPrice = "1";
      currentValue = qty.toString();
      currentValueToman = qty.mul(fx.rate).toFixed(0);
      unrealizedPnl = D(currentValue).sub(costBasis).toString();
      unrealizedPnlToman = historicalCostToman
        ? D(currentValueToman).sub(historicalCostToman).toFixed(0)
        : D(unrealizedPnl).mul(fx.rate).toFixed(0);
      valuationBasis = "face_value";
      priceFreshness = "fresh";
      valuationBase = "usd"; // USD balance is canonical; Toman is derived ×rate
    } else if (holding.symbol === "IRT" || holding.symbol === "IRR") {
      // IRT Balance = X IRT (canonical from ledger, fixed vs FX), USD Valuation = X / Rate (derived)
      const tomanQuantity = holding.symbol === "IRR" ? qty.div("10") : qty;
      currentValueToman = tomanQuantity.toFixed(0);
      currentValue = tomanQuantity.div(fx.rate).toString();
      marketPrice = qty.isZero() ? "0" : D(currentValue).div(qty).toString();
      historicalCostToman = currentValueToman;
      unrealizedPnl = "0";
      unrealizedPnlToman = "0";
      valuationBasis = "face_value";
      priceFreshness = "fresh";
      valuationBase = "toman"; // the rial balance IS the value; USD = Toman ÷ rate
    } else if (property?.currentValueUsd && property.currentValueToman) {
      currentValue = property.currentValueUsd.toString();
      currentValueToman = D(property.currentValueToman).toFixed(0);
      marketPrice = qty.isZero() ? "0" : D(currentValue).div(qty).toString();
      historicalCostToman = property.purchasePriceToman ? D(property.purchasePriceToman).toFixed(0) : null;
      unrealizedPnl = calculateUnrealizedPnl(currentValue, costBasis);
      unrealizedPnlToman = historicalCostToman
        ? D(currentValueToman).sub(historicalCostToman).toFixed(0)
        : D(unrealizedPnl).mul(fx.rate).toFixed(0);
      valuationBasis = "manual_real_asset";
      priceFreshness = "fresh";
      priceObservedAt = property.valuationDate ? `${property.valuationDate}T00:00:00.000Z` : null;
      // A property is valued in Toman by its owner; the USD figure is derived.
      valuationBase = "toman";
    } else if (vehicle) {
      const snap = vehicle.snap;
      currentValue = snap?.currentValueUsd?.toString() ?? vehicle.purchaseValueUsd?.toString() ?? costBasis;
      currentValueToman = snap?.currentValueToman
        ? D(snap.currentValueToman).toFixed(0)
        : vehicle.purchasePriceToman
          ? D(vehicle.purchasePriceToman).toFixed(0)
          : D(currentValue).mul(fx.rate).toFixed(0);
      marketPrice = qty.isZero() ? "0" : D(currentValue).div(qty).toString();
      historicalCostToman = vehicle.purchasePriceToman ? D(vehicle.purchasePriceToman).toFixed(0) : null;
      unrealizedPnl = calculateUnrealizedPnl(currentValue, costBasis);
      unrealizedPnlToman = historicalCostToman
        ? D(currentValueToman).sub(historicalCostToman).toFixed(0)
        : D(unrealizedPnl).mul(fx.rate).toFixed(0);
      valuationBasis = "manual_real_asset";
      priceFreshness = snap ? "fresh" : "unavailable";
      priceObservedAt = snap?.snapshotDate ? `${snap.snapshotDate}T00:00:00.000Z` : null;
      valuationBase = "toman";
    } else if (generic && (generic.priceUSD || generic.priceIRR || generic.priceBase)) {
      const unitUsd = generic.priceUSD?.toString() ?? generic.priceBase?.toString() ?? null;
      if (unitUsd) {
        const calculated = calculateMarketValuation({
          quantity: qty.toString(),
          currentPriceUsd: unitUsd,
          costBasisUsd: costBasis,
          currentTomanPerUsd: fx.rate,
          historicalCostToman: genericPurchaseToman.get(holding.assetId) ?? historicalCostToman,
        });
        marketPrice = unitUsd;
        currentValue = calculated.currentValueUsd;
        currentValueToman = generic.priceIRR
          ? D(generic.priceIRR).mul(qty).toFixed(0)
          : calculated.currentValueToman;
        historicalCostToman = calculated.historicalCostToman;
        unrealizedPnl = calculated.unrealizedPnlUsd;
        unrealizedPnlToman = historicalCostToman
          ? D(currentValueToman).sub(historicalCostToman).toFixed(0)
          : calculated.unrealizedPnlToman;
      } else if (generic.priceIRR) {
        currentValueToman = D(generic.priceIRR).mul(qty).toFixed(0);
        currentValue = D(currentValueToman).div(fx.rate).toString();
        marketPrice = D(currentValue).div(qty).toString();
        historicalCostToman = genericPurchaseToman.get(holding.assetId) ?? historicalCostToman;
        unrealizedPnl = D(currentValue).sub(costBasis).toString();
        unrealizedPnlToman = historicalCostToman ? D(currentValueToman).sub(historicalCostToman).toFixed(0) : "0";
      }
      valuationBasis = "manual_real_asset";
      priceFreshness = "fresh";
      priceObservedAt = `${generic.valuationDate}T00:00:00.000Z`;
      valuationBase = !unitUsd && generic.priceIRR ? "toman" : "usd";
    } else if (!isMarketClass && holding.price && D(holding.price).gt(0)) {
      marketPrice = holding.price;
      const calculated = calculateMarketValuation({
        quantity: qty.toString(),
        currentPriceUsd: marketPrice,
        costBasisUsd: costBasis,
        currentTomanPerUsd: fx.rate,
        historicalCostToman,
      });
      currentValue = calculated.currentValueUsd;
      currentValueToman = calculated.currentValueToman;
      unrealizedPnl = calculated.unrealizedPnlUsd;
      unrealizedPnlToman = calculated.unrealizedPnlToman;
      valuationBasis = meta?.pricingMethod === "face_value" ? "face_value" : "manual_reference";
      priceFreshness = "fresh";
    }

    totalNetWorth = totalNetWorth.add(currentValue);
    totalNetWorthToman = totalNetWorthToman.add(currentValueToman);
    totalCostBasis = totalCostBasis.add(costBasis);
    totalUnrealizedPnl = totalUnrealizedPnl.add(unrealizedPnl);
    totalUnrealizedPnlToman = totalUnrealizedPnlToman.add(unrealizedPnlToman);

    assetValuations.push({
      assetId: holding.assetId,
      symbol: holding.symbol,
      name: holding.name,
      logoUrl: meta?.logoUrl ?? null,
      className: holding.className,
      classColor: holding.classColor,
      decimals: holding.decimals,
      costBasisToman: "0",
      quantity: qty.toString(),
      marketPrice,
      marketCurrencyCode: "USD",
      currentValue,
      currentValueToman,
      costBasis,
      historicalCostToman,
      unrealizedPnl,
      unrealizedPnlToman,
      roiPercentage: calculateRoi(currentValue, costBasis),
      sharePercentage: "0",
      valuationBasis,
      valuationBase,
      priceFreshness,
      priceObservedAt,
      priceFailureCode,
    });
  }

  // ── Mixed-currency DCA (presentation layer) ───────────────────────────────
  // Aggregated from `lots` with the FX rate frozen on each BUY entry, so an
  // average acquisition cost measured in Toman is the Toman actually paid at
  // the time — never today's rate applied to yesterday's purchase. Additive
  // only: `costBasis`, `unrealizedPnl*` and the headline totals above are
  // untouched, and no lot is opened, consumed or re-costed.
  const [dcaByAsset, extras] = await Promise.all([
    loadDcaForAssets(assetIds, userId, fx.rate),
    loadUnheldRealAssets({
      userId,
      fxRate: fx.rate,
      alreadyHeld: new Set(assetValuations.map((row) => row.assetId)),
    }),
  ]);
  for (const holding of stableHoldings) {
    dcaByAsset.set(
      holding.assetId,
      stablecoinDca(holding.assetId, holding.quantity, costBasisByAsset.get(holding.assetId) ?? holding.costBase, stableCost.get(holding.assetId), fx.rate),
    );
  }
  for (const holding of activeHoldings) {
    if (holding.symbol === "IRT" || holding.symbol === "IRR") {
      dcaByAsset.delete(holding.assetId);
    }
  }
  let investedUsd = Decimal.zero();
  let investedToman = Decimal.zero();
  for (const valuation of assetValuations) {
    const dca = dcaByAsset.get(valuation.assetId);
    if (!dca) continue;
    valuation.dca = dca;
    // Toman-anchored rows are those whose value was taken from a stored Toman
    // figure (rial cash, a property or vehicle recorded in Toman); USD-anchored
    // rows come from an API price / face value in dollars.
    if (!valuation.valuationBase) {
      valuation.valuationBase =
        valuation.symbol === "IRT" || valuation.symbol === "IRR" || valuation.valuationBasis === "manual_real_asset"
          ? "toman"
          : "usd";
    }
    investedUsd = investedUsd.add(dca.totalInvestedUsd);
    investedToman = investedToman.add(dca.totalInvestedToman);
  }


  for (const extra of extras) {
    totalNetWorth = totalNetWorth.add(extra.currentValue);
    totalNetWorthToman = totalNetWorthToman.add(extra.currentValueToman);
    totalCostBasis = totalCostBasis.add(extra.costBasis);
    totalUnrealizedPnl = totalUnrealizedPnl.add(extra.unrealizedPnl);
    totalUnrealizedPnlToman = totalUnrealizedPnlToman.add(extra.unrealizedPnlToman);
    assetValuations.push(extra);
  }

  // ── Presentation-layer Toman consistency (read-model only — no accounting,
  // FIFO or GL change) ────────────────────────────────────────────────────────
  // Every row carries a canonical Toman cost basis equal to
  // `currentValueToman − unrealizedPnlToman`. For inherently-Toman assets
  // (ملک، خودرو، نقد تومانی) `unrealizedPnlToman` is already the static
  // Toman P&L (current − purchase, frozen), so `costBasisToman` resolves back
  // to the static purchase Toman. For USD-denominated assets it is their USD
  // cost translated at the reference rate. Either way the three Toman figures
  // per row and the headline aggregate are consistent, so the «سبد دارایی»
  // page can never show a positive unrealized P&L next to a value below cost.
  for (const valuation of assetValuations) {
    if (valuation.symbol === "IRT" || valuation.symbol === "IRR") {
      valuation.costBasisToman = valuation.currentValueToman;
      valuation.unrealizedPnlToman = "0";
      valuation.unrealizedPnl = "0";
      valuation.costBasis = valuation.currentValue;
      valuation.roiPercentage = "0";
      continue;
    }
    valuation.costBasisToman = D(valuation.currentValueToman)
      .sub(valuation.unrealizedPnlToman)
      .toFixed(0);
  }
  // Enforce the identity on the headline totals: value = cost + P&L (Toman).
  const totalCostBasisToman = totalNetWorthToman.sub(totalUnrealizedPnlToman);

  const logoAssetIds = assetValuations.map((row) => row.assetId);
  if (logoAssetIds.length) {
    const brandRows = await db
      .select({ assetId: vehicleAssets.assetId, brand: vehicleAssets.brand })
      .from(vehicleAssets)
      .where(inArray(vehicleAssets.assetId, logoAssetIds));
    const brandByAsset = new Map(brandRows.map((row) => [row.assetId, row.brand]));
    for (const valuation of assetValuations) {
      const brand = brandByAsset.get(valuation.assetId);
      if (brand) {
        valuation.logoUrl = logoForVehicleBrand(brand, valuation.logoUrl);
      } else if (realEstate.has(valuation.assetId)) {
        valuation.logoUrl = valuation.logoUrl || REAL_ESTATE_LOGO;
      } else {
        valuation.logoUrl = logoForSymbol(valuation.symbol, valuation.logoUrl, {
          className: valuation.className,
          coingeckoId: metadata.get(valuation.assetId)?.coingeckoId ?? null,
          name: valuation.name,
        });
      }
    }
  }

  // Persian names: an asset stored under a Latin name («Bitcoin», «Solana»)
  // reads by its Persian name — the supported-coin name, else the market
  // catalogue's. Display only; symbols, accounts and postings are untouched.
  const latinNamed = assetValuations.filter((valuation) => !/[؀-ۿ]/.test(valuation.name));
  if (latinNamed.length) {
    let catalogNames = new Map<string, string>();
    try {
      const rows = await db
        .select({ symbol: wallexAssetCatalog.symbol, displayName: wallexAssetCatalog.displayName })
        .from(wallexAssetCatalog)
        .where(inArray(wallexAssetCatalog.symbol, [...new Set(latinNamed.map((v) => v.symbol.toUpperCase()))]));
      catalogNames = new Map(rows.map((row) => [row.symbol, row.displayName]));
    } catch {
      // No catalogue yet: the supported-coin names still apply.
    }
    for (const valuation of latinNamed) {
      valuation.name = persianAssetName(valuation.symbol, valuation.name, catalogNames.get(valuation.symbol.toUpperCase()));
    }
  }

  // Open perp positions (حساب معاملاتی): the latest mark's unrealized P&L is
  // added to the margin coin's value, like a price move — never an entry. It
  // is part of what the account is worth today and of its unrealized result.
  if (userId) {
    const { openPositionMarks } = await import("@/features/trading/service");
    for (const mark of await openPositionMarks(userId, valuationDate)) {
      const valuation = assetValuations.find((v) => v.assetId === mark.assetId);
      if (!valuation) continue;
      const usd = mark.unrealizedPnl.mul(D(valuation.marketPrice).gt(0) ? valuation.marketPrice : "1");
      const toman = usd.mul(fx.rate);
      valuation.currentValue = D(valuation.currentValue).add(usd).toString();
      valuation.currentValueToman = D(valuation.currentValueToman).add(toman).toFixed(0);
      valuation.unrealizedPnl = D(valuation.unrealizedPnl).add(usd).toString();
      valuation.unrealizedPnlToman = D(valuation.unrealizedPnlToman).add(toman).toFixed(0);
      valuation.roiPercentage = calculateRoi(valuation.currentValue, valuation.costBasis);
      totalNetWorth = totalNetWorth.add(usd);
      totalNetWorthToman = totalNetWorthToman.add(toman);
      totalUnrealizedPnl = totalUnrealizedPnl.add(usd);
      totalUnrealizedPnlToman = totalUnrealizedPnlToman.add(toman);
    }
  }

  for (const valuation of assetValuations) {
    if (totalNetWorth.gt(0)) {
      valuation.sharePercentage = D(valuation.currentValue).div(totalNetWorth).mul("100").toFixed(2);
    }
  }

  const totalValue = totalNetWorth.toString();
  return {
    totalNetWorth: totalValue,
    totalNetWorthToman: totalNetWorthToman.toFixed(0),
    totalCostBasis: totalCostBasis.toString(),
    totalInvestedUsd: investedUsd.toString(),
    totalInvestedToman: investedToman.toFixed(0),
    totalCostBasisToman: totalCostBasisToman.toFixed(0),
    totalUnrealizedPnl: totalUnrealizedPnl.toString(),
    totalUnrealizedPnlToman: totalUnrealizedPnlToman.toFixed(0),
    overallRoiPercentage: calculateRoi(totalValue, totalCostBasis.toString()),
    assetValuations: assetValuations.sort((a, b) => Number(b.currentValue) - Number(a.currentValue)),
    allocationByClass: calculateAssetAllocation(assetValuations, totalValue),
    valuationDate,
    baseCurrencyCode: "USD",
    currentFxRate: fx.rate,
    priceStatus: {
      fresh: assetValuations.filter((row) => row.priceFreshness === "fresh").length,
      stale: assetValuations.filter((row) => row.priceFreshness === "stale").length,
      unavailable: assetValuations.filter((row) => row.priceFreshness === "unavailable").length,
    },
  };
}

/**
 * Persists a user-scoped valuation OUTPUT for historical analytics. It never
 * writes current prices into accounting or mutates holdings/cost basis.
 */
export async function createPortfolioSnapshot(
  snapshotDate = todayIso(),
  userId?: string,
): Promise<{ id: string }> {
  const valuation = await getPortfolioValuation(snapshotDate, userId);
  const [usdCurrency] = await db.select().from(currencies).where(eq(currencies.code, "USD")).limit(1);

  return db.transaction(async (tx) => {
    const [snapshot] = await tx
      .insert(portfolioSnapshots)
      .values({
        userId: userId ?? null,
        snapshotDate,
        totalPortfolioValue: valuation.totalNetWorth,
        baseCurrencyId: usdCurrency?.id ?? null,
      })
      .onConflictDoUpdate({
        target: [portfolioSnapshots.userId, portfolioSnapshots.snapshotDate],
        set: { totalPortfolioValue: valuation.totalNetWorth },
      })
      .returning();

    for (const asset of valuation.assetValuations) {
      await tx
        .insert(portfolioValuations)
        .values({
          userId: userId ?? null,
          assetId: asset.assetId,
          quantity: asset.quantity,
          marketPrice: asset.marketPrice,
          totalValue: asset.currentValue,
          valuationDate: snapshotDate,
        })
        .onConflictDoUpdate({
          target: [portfolioValuations.userId, portfolioValuations.assetId, portfolioValuations.valuationDate],
          set: {
            quantity: asset.quantity,
            marketPrice: asset.marketPrice,
            totalValue: asset.currentValue,
          },
        });
    }

    return { id: snapshot.id };
  });
}

export async function getAssetValuationDetail(assetId: string, userId?: string) {
  const summary = await getPortfolioValuation(undefined, userId);
  const asset = summary.assetValuations.find((valuation) => valuation.assetId === assetId);
  if (!asset) return null;
  return { ...asset, openLots: await getOpenLots(assetId, userId) };
}

/**
 * Current net worth is a Valuation output, not an Accounting mutation.
 * Assets from getPortfolioValuation; liabilities combine ledger + planning debts.
 *
 * FIX: Toman liabilities for debts with principalToman are FIXED (contractual),
 * USD equivalent is DYNAMIC (Toman / currentRate). No round-trip for balance.
 */
export async function getCurrentNetWorth(userId?: string) {
  const [valuation, balances, debts] = await Promise.all([
    getPortfolioValuation(undefined, userId),
    getAccountBalances(userId),
    (async () => {
      try {
        const { listDebts } = await import("@/features/planning/service");
        return await listDebts(userId);
      } catch {
        return [] as any[];
      }
    })(),
  ]);

  const rate = D(valuation.currentFxRate).gt(0) ? D(valuation.currentFxRate) : D("1");

  // ACCOUNTING LIABILITIES — the double-entry ledger, ALWAYS. A debt's future
  // installment schedule (principal + future interest) is a CONTRACTUAL
  // obligation, not a balance-sheet liability: it must never be subtracted from
  // net worth before the actual payment is booked in the ledger. Folding the
  // schedule in (the old `otherLedgerUsd + debtsUsd` path) replaced the
  // ledger-principal liability with the full future-payments total and inflated
  // net worth's liability side by the unaccrued interest.
  const ledgerLiabilities = balances.filter((b) => b.type === "liability");
  const totalLiabilitiesUsd = ledgerLiabilities.reduce((sum, b) => sum.add(D(b.baseValue).neg()), Decimal.zero());
  const totalLiabilitiesToman = totalLiabilitiesUsd.mul(rate);

  // FUTURE CONTRACTUAL OBLIGATIONS — reporting-only companion, exposed so
  // reports can show «بدهی حسابداری» vs «تعهدات قراردادی آینده» separately.
  // Never folded into net worth.
  //
  // DIRECTION SPLIT. `listDebts` now returns BOTH «بدهی من» (payable) and
  // «طلب من» (receivable) — one obligation model, two ends. Every aggregation
  // below must therefore filter by direction: summing them together would net
  // a receivable against a debt and report neither correctly. A receivable is
  // an ASSET the user is owed; it can never reduce, or be added to, what they
  // owe.
  const payables = (debts as any[]).filter((d) => !isReceivable((d as any).direction));
  const receivables = (debts as any[]).filter((d) => isReceivable((d as any).direction));

  let futureObligationsUsd = Decimal.zero();
  let futureObligationsToman = Decimal.zero();
  for (const d of payables) {
    const outUsd = D((d as any).outstandingUsd ?? (d as any).outstandingBase ?? "0");
    const outToman = (d as any).outstandingToman != null ? D((d as any).outstandingToman) : null;
    futureObligationsUsd = futureObligationsUsd.add(outUsd);
    futureObligationsToman = futureObligationsToman.add(outToman ?? outUsd.mul(rate));
  }

  // ── TOTAL RECEIVABLES — «کل مطالبات» ──────────────────────────────────
  // What other people owe the user, outstanding. Reported alongside the debt
  // figure and NEVER folded into it, into net worth, or into any expense KPI.
  //
  // It stays out of net worth for exactly the reason a planning-only debt does:
  // until the money is actually collected through the ledger, it is a
  // contractual expectation, not a booked asset. Counting it would inflate net
  // worth by money that has not arrived — the mirror of the liability-
  // separation invariant this codebase already established.
  let totalReceivableToman = Decimal.zero();
  for (const d of receivables) {
    const rawToman = (d as any).outstandingToman;
    const toman = rawToman != null && rawToman !== "" ? D(rawToman) : null;
    const usd = D((d as any).outstandingUsd ?? (d as any).outstandingBase ?? "0");
    totalReceivableToman = totalReceivableToman.add(toman ?? usd.mul(rate));
  }
  const totalReceivableUsd = totalReceivableToman.div(rate);

  // ── TOTAL DEBT — the human-facing «کل بدهی‌ها» ────────────────────────────
  // BUG THIS FIXES: the overview's «کل بدهی‌ها» tile read ONLY the ledger
  // liability accounts above. A debt registered in the debt module is a
  // PLANNING row (`debts.account_id = null` — see createDebtAction) until a
  // real movement is booked against a liability account, so the ledger carried
  // nothing for it and the tile displayed ۰ تومان while «بدهی‌ها» showed a live
  // outstanding balance for the very same debt. Two modules, two truths.
  //
  // The debt figure the whole app agrees on is therefore built the way /debts
  // builds it — `listDebts().outstandingToman` (contractual, schedule-based,
  // booked or not) — plus every ledger liability account that NO debt row owns
  // (a balance booked directly in the ledger, invisible to the planning
  // module). Accounts a debt row already owns are skipped so the same debt can
  // never be counted twice.
  //
  // Net worth deliberately keeps the ACCOUNTING figure above: an unbooked
  // planning debt must not reduce net worth before its proceeds exist in the
  // ledger (that is the invariant the liability-separation fix established).
  //
  // Receivables are excluded here by construction — `payables` only. «کل
  // بدهی‌ها» answers «چقدر بدهکارم؟», and money owed TO the user is not an
  // answer to that question in either sign.
  const debtAccountIds = new Set(
    payables
      .map((d) => (d as any).accountId)
      .filter((id): id is string => typeof id === "string" && id !== ""),
  );
  let registeredDebtToman = Decimal.zero();
  for (const d of payables) {
    const rawToman = (d as any).outstandingToman;
    const toman = rawToman != null && rawToman !== "" ? D(rawToman) : null;
    const usd = D((d as any).outstandingUsd ?? (d as any).outstandingBase ?? "0");
    registeredDebtToman = registeredDebtToman.add(toman ?? usd.mul(rate));
  }
  let unbookedLedgerDebtToman = Decimal.zero();
  for (const b of ledgerLiabilities) {
    if (debtAccountIds.has(b.accountId)) continue;
    unbookedLedgerDebtToman = unbookedLedgerDebtToman.add(D(b.baseValue).neg().mul(rate));
  }
  const totalDebtToman = registeredDebtToman.add(unbookedLedgerDebtToman);
  // Toman is authoritative for debts; USD is always the display equivalent.
  const totalDebtUsd = totalDebtToman.div(rate);

  const liquidAssets = valuation.assetValuations.filter((asset) =>
    ["نقد و بانک", "Cash", "استیبل‌کوین", "Stablecoin"].includes(asset.className),
  );
  const liquid = liquidAssets.reduce((sum, asset) => sum.add(asset.currentValue), Decimal.zero());
  const liquidToman = liquidAssets.reduce((sum, asset) => sum.add(asset.currentValueToman), Decimal.zero());

  const resolvedOwner = await (await import("@/features/ledger/queries")).resolveQueryUserId(userId);
  const restricted = resolvedOwner ? await db.select({accountId:deposits.accountId,amount:deposits.principalToman}).from(deposits).innerJoin(accounts,eq(accounts.id,deposits.accountId)).where(and(eq(deposits.userId,resolvedOwner),eq(accounts.userId,resolvedOwner),eq(deposits.status,"active"),eq(deposits.restrictsAccountBalance,true))) : [];
  const restrictedByAccount = new Map<string, Decimal>();
  for (const row of restricted) restrictedByAccount.set(row.accountId,(restrictedByAccount.get(row.accountId) ?? Decimal.zero()).add(row.amount));
  const availableCashToman = balances.filter(b => b.type === "asset" && b.isActive !== false && (isTomanBankAccount({...b,symbol:b.symbol}) || (b.symbol === "USD" && (b.walletKind === "bank" || b.code === "1010")) || b.walletKind === "cash" || b.code === "1020")).reduce((sum,b) => {
    const gross = b.symbol === "IRT" ? D(b.quantity) : b.symbol === "IRR" ? D(b.quantity).div("10") : b.symbol === "USD" ? D(b.quantity).mul(rate) : Decimal.zero();
    const net = gross.sub(restrictedByAccount.get(b.accountId) ?? "0");
    return sum.add(net.gt(0) ? net : "0");
  },Decimal.zero());
  return {
    availableCashToman: availableCashToman.toFixed(0),
    availableCashUsd: availableCashToman.div(rate).toString(),
    totalAssets: valuation.totalNetWorth,
    totalAssetsToman: valuation.totalNetWorthToman,
    totalLiabilities: totalLiabilitiesUsd.toString(),
    totalLiabilitiesToman: totalLiabilitiesToman.toFixed(0),
    /**
     * What the user actually owes right now — ledger liabilities AND debts the
     * planning module knows about but the ledger does not (yet). This is what
     * «کل بدهی‌ها» on the overview and on every debt-facing view must render;
     * `totalLiabilities*` stays the pure accounting figure behind net worth.
     */
    totalDebtUsd: totalDebtUsd.toFixed(6),
    totalDebtToman: totalDebtToman.toFixed(0),
    /**
     * «کل مطالبات» — what others owe the user, outstanding. A reporting
     * companion to `totalDebt*`, deliberately NOT netted against it and NOT
     * part of `netWorth`: an uncollected receivable is a contractual
     * expectation until the ledger records the money arriving.
     */
    totalReceivableUsd: totalReceivableUsd.toFixed(6),
    totalReceivableToman: totalReceivableToman.toFixed(0),
    netWorth: D(valuation.totalNetWorth).sub(totalLiabilitiesUsd).toString(),
    netWorthToman: D(valuation.totalNetWorthToman).sub(totalLiabilitiesToman).toFixed(0),
    liquid: liquid.toString(),
    liquidToman: liquidToman.toFixed(0),
    // Contractual obligations (schedule) — NOT accounting liabilities.
    futureObligationsUsd: futureObligationsUsd.toString(),
    futureObligationsToman: futureObligationsToman.toFixed(0),
    byClass: valuation.allocationByClass.map((group) => ({
      className: group.className,
      color: group.color,
      value: group.value,
      share: group.percentage,
    })),
    valuation,
  };
}
