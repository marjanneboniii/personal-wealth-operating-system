import Link from "next/link";
import { ensureAuth, isAdminOrOwner } from "@/lib/authGuard";
import { ensureSchemaOnce } from "@/db/init-schema";
import { loadAssetRegistryData } from "@/features/registry/loadAssetRegistryData";
import { faCount } from "@/lib/format";
import Icon from "@/components/ui/Icon";
import { ASSET_TABS } from "@/components/ui/ModuleTabs";
import ModuleHeader from "@/components/money/ModuleHeader";
import { splitAssetFamilies } from "@/features/portfolio/assetFamilies";
import AssetValuationSummary, { valuationTotalsOf } from "@/components/assets/AssetValuationSummary";
import RegistryWorkspace from "@/components/registry/RegistryWorkspace";

export const dynamic = "force-dynamic";

export default async function AssetRegistryPage() {
  // Cold start safety: `ensureAuth` reads the `users` table, so the schema has
  // to exist before the guard runs — otherwise a fresh database turns a normal
  // first visit into a fail-closed "Access denied". Idempotent + memoised.
  await ensureSchemaOnce();

  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id ?? null;

  // The whole view model is loaded by NAME (src/features/registry/loadAssetRegistryData).
  // It used to be a positional `Promise.all([…])` destructure; a one-slot drift
  // there handed the real-estate module the portfolio summary instead of the
  // property list, which hid «املاک من» and threw `dashboard.map is not a
  // function` when the tab was opened. Names make that class of bug impossible.
  //
  // NOTE: consumable price tracking («ردیاب تورم شخصی») lives at `/inflation`
  // as an independent analytical module — it is not a real asset and is not
  // loaded here.
  const data = await loadAssetRegistryData(userId, {
    vehicleDemo: process.env.PWOS_VEHICLE_DEMO === "1",
  });

  // The real-asset slice of the portfolio valuation (املاک / خودرو / طلا) —
  // same classification as every other asset view.
  const { real: realValuations } = splitAssetFamilies(data.portfolioValuation.assetValuations);

  return (
    <div className="mny-page">
      {/* The title stays on one line: shortcuts live in the strip below, not in the head. */}
      <ModuleHeader title="دارایی‌های واقعی" tabs={ASSET_TABS} active="/asset-registry" label="بخش‌های دارایی" />

      {realValuations.length > 0 && (
        <AssetValuationSummary totals={valuationTotalsOf(realValuations)} leadName="ارزش روز دارایی‌های واقعی" title="املاک، خودرو و طلا" />
      )}

      <nav className="rwa-jump" aria-label="بخش‌های دارایی واقعی">
        <a href="#real-estate" className="rwa-jump-link" data-tone="property">
          <Icon name="home" size={15} />
          املاک
          {data.realEstateDashboard.length > 0 && <span className="num">{faCount(data.realEstateDashboard.length)}</span>}
        </a>
        <a href="#vehicle" className="rwa-jump-link" data-tone="vehicle">
          <Icon name="car" size={15} />
          خودرو
          {data.vehicleDashboard.length > 0 && <span className="num">{faCount(data.vehicleDashboard.length)}</span>}
        </a>
        {data.realEstateDashboard.length > 0 && (
          <Link href="/properties" className="rwa-jump-link is-more">
            اجاره و بازده
            <Icon name="arrow-start" size={14} />
          </Link>
        )}
        {data.vehicleDashboard.length > 0 && (
          <Link href="/vehicles" className="rwa-jump-link is-more">
            هزینه و سررسید خودرو
            <Icon name="arrow-start" size={14} />
          </Link>
        )}
      </nav>

      <RegistryWorkspace
        vehicles={data.vehicles}
        ownerships={data.ownerships}
        vehicleBrands={data.vehicleBrands}
        vehicleModels={data.vehicleModels}
        vehicleDashboard={data.vehicleDashboard}
        vehicleSummary={data.vehicleSummary}
        payoutAccounts={data.payoutAccounts}
        bankAccounts={data.bankAccounts}
        realEstateDashboard={data.realEstateDashboard}
        realEstateSummary={data.realEstateSummary}
        cities={data.cities}
        neighborhoods={data.neighborhoods}
        propertyTypes={data.propertyTypes}
        ownerName={(user as { name?: string } | null)?.name ?? "کاربر فعلی"}
        fxRate={data.fxRate}
        realEstateMarket={data.realEstateMarket}
        marketSegments={data.marketSegments}
        marketReminders={data.marketReminders}
        canManageMasterData={isAdminOrOwner(user as { role?: string | null } | null)}
      />
    </div>
  );
}
