import BankIdentifiers from "@/components/transactions/BankIdentifiers";
import type { CSSProperties } from "react";
import { BnplLogo, resolveBnplBrand } from "@/components/planning/PaymentBrandMark";
import { listBnplCreditLines } from "@/features/planning/bnplCreditService";
import {listSmsBankAccounts,listBankIdentifiers} from "@/features/bankImport/identifiers";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { cookies } from "next/headers";
import ZeroBalanceToggle from "@/components/accounts/ZeroBalanceToggle";
import { SHOW_ZERO_BALANCES_COOKIE } from "@/lib/zeroBalances";
import { ensureAuth } from "@/lib/authGuard";
import { db } from "@/db";
import { accounts, assets, institutions, networks, wallets } from "@/db/schema";
import { seedIfEmpty } from "@/db/seed";
import { listMoneyAccountCurrencies } from "@/features/accounts/service";
import { getAccountBalances } from "@/features/ledger/queries";
import { classifyAccountFamily, isLiquidAccount } from "@/features/accounts/classification";
import { Alert, EmptyState, Section, SectionLink } from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import FormattedMoney from "@/components/ui/FormattedMoney";
import AssetLogo from "@/components/ui/AssetLogo";
import DisclosurePanel from "@/components/ui/DisclosurePanel";
import MoneyHeader from "@/components/money/MoneyHeader";
import StatCard from "@/components/money/StatCard";
import SplitBar from "@/components/money/SplitBar";
import RowMenu from "@/components/money/RowMenu";
import { resolveAssetLogoDetailed } from "@/features/branding/assetLogo";
import MoneyAccountForm from "@/components/forms/MoneyAccountForm";
import { ACCOUNT_TYPE_LABELS, type AccountType } from "@/domain/accounting";
import { D, Decimal } from "@/domain/decimal";
import { faCount, persianAssetName, formatMoney, formatPct, sumToman, toIrtMoney, toFaDigits } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";
import { getUserProMode } from "@/features/preferences/service";
import AccountListItem from "@/components/accounts/AccountListItem";
import DeleteAccountButton from "@/components/accounts/DeleteAccountButton";
import { walletLogoFor } from "@/features/setup/holdingWallets";
import { isCardOrPaymentService, setupBankLogoFor, setupBankNetworkLogoFor } from "@/features/setup/bankCatalog";
import { listReconciliation } from "@/features/reconcile/service";
import { listTradingAccounts, TRADING_STALE_DAYS } from "@/features/trading/service";
import TradingAccountCard from "@/components/accounts/TradingAccountCard";

export const dynamic = "force-dynamic";

export const metadata = { title: "حساب‌ها" };

/**
 * Wallet-kind labels. Custody jargon is gone from the UI: a software (hot)
 * wallet is simply «کیف پول».
 */
const WALLET_KIND: Record<string, string> = {
  bank: "بانک",
  exchange: "صرافی",
  hot: "کیف پول",
  cold: "کیف سرد",
  cash: "نقد",
  fund: "صندوق/کارگزاری",
  insurance: "اندوخته بیمه",
};

/**
 * Strips a dangling separator from a display name («بانک سامان ·» → «بانک سامان»),
 * which would otherwise render as a stray dot pinned to the title.
 */
function cleanDisplayName(value: string): string {
  return value.replace(/[\s·•\-—–|,]+$/g, "").replace(/^[\s·•\-—–|,]+/g, "").trim();
}

/**
 * Subtitle under a wallet title. A bank's own name already carries «بانک», so
 * the kind label is dropped when the title contains it, and the institution is
 * dropped when the title already names it. If nothing is left, no subtitle.
 */
function walletSubtitleOf(wallet: { name: string | null; kind: string | null; institution: string | null; network: string | null } | undefined) {
  if (!wallet) return null;
  const title = wallet.name ?? "";
  const detail = wallet.institution ?? wallet.network ?? "";
  const isCardPay = isCardOrPaymentService(title) || isCardOrPaymentService(detail);
  const kindLabel = wallet.kind === "broker" || isCardPay ? "" : (WALLET_KIND[wallet.kind ?? ""] ?? wallet.kind ?? "");
  const detailAddsAnything = !!detail && detail !== title && !title.includes(detail);
  const kindAddsAnything = !!kindLabel && !title.includes(kindLabel) && kindLabel !== detail;
  const parts = [kindAddsAnything ? kindLabel : null, detailAddsAnything ? detail : null]
    .map((part) => (part ?? "").replace(/^[\s·•\-—–|,]+|[\s·•\-—–|,]+$/g, "").trim())
    .filter((part) => part.length > 0);
  return parts.length ? parts.join(" · ") : null;
}

export default async function AccountsPage() {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id ?? null;
  await seedIfEmpty();
  const [
    pro,
    currencyRows,
    balances,
    walletRows,
    fx,
    reconcileRows,
    tradingAccounts,
    cookieStore,
    bankProfileAccounts,
    bankProfileIdentifiers,
    bnplLines,
  ] = await Promise.all([
    getUserProMode(userId),
    listMoneyAccountCurrencies(),
    getAccountBalances(userId ?? undefined),
    db
      .select({
        id: wallets.id,
        name: wallets.name,
        kind: wallets.kind,
        institution: institutions.name,
        network: networks.name,
        accountId: accounts.id,
      })
      .from(wallets)
      .leftJoin(institutions, eq(institutions.id, wallets.institutionId))
      .leftJoin(networks, eq(networks.id, wallets.networkId))
      .leftJoin(accounts, and(eq(accounts.walletId, wallets.id), sql`${accounts.deletedAt} is null`))
      .where(and(sql`${wallets.deletedAt} is null`, userId ? eq(wallets.userId, userId) : sql`1=1`))
      .orderBy(asc(wallets.name)),
    getLatestUsdIrtRate(),
    userId ? listReconciliation(userId).catch(() => []) : Promise.resolve([] as Awaited<ReturnType<typeof listReconciliation>>),
    userId ? listTradingAccounts(userId).catch(() => []) : Promise.resolve([] as Awaited<ReturnType<typeof listTradingAccounts>>),
    cookies(),
    listSmsBankAccounts(user.id),
    listBankIdentifiers(user.id),
    listBnplCreditLines(userId).catch(() => []),
  ]);
  const reconcileMismatchCount = reconcileRows.filter((r) => r.state === "mismatch").length;
  const fxRate = fx.rate && Number(fx.rate) > 0 ? String(fx.rate) : null;

  type Balance = (typeof balances)[number];

  /**
   * USD → Toman display helper. NO absolute value: a short (overdrawn) account
   * must READ as short (audit F-06).
   */
  const toIrt = (usd: string | number) => toIrtMoney(D(usd).toString(), fx.rate);

  /** Asset display metadata (logo + CoinGecko identity) — presentation only. */
  const assetIds = [...new Set(balances.map((b) => b.assetId).filter((id): id is string => !!id))];
  const assetMetaRows = assetIds.length
    ? await db
        .select({ id: assets.id, logoUrl: assets.logoUrl, coingeckoId: assets.coingeckoId })
        .from(assets)
        .where(inArray(assets.id, assetIds))
    : [];
  const assetMeta = new Map(assetMetaRows.map((row) => [row.id, row]));

  const isIrt = (b: Balance) => b.symbol === "IRT" || b.symbol === "IRR";

  // CURRENCY ISOLATION: a balance is canonical in its own currency; its Toman
  // valuation is derived. IRT = quantity (Toman); USDT/USD = quantity × rate.
  const canonicalBalance = (b: Balance) => {
    const q = D(b.quantity);
    if (b.symbol === "IRT") return formatMoney(q.toFixed(0), "IRT");
    if (b.symbol === "IRR") return formatMoney(q.div(10).toFixed(0), "IRT");
    if (b.symbol === "USDT") return formatMoney(q.toString(), "USDT");
    if (b.symbol === "USD") return formatMoney(q.toString(), "USD");
    return formatMoney(q.toString(), b.symbol ?? "USD");
  };

  const valuationToman = (b: Balance) => {
    if (isIrt(b)) return null; // an IRT balance IS Toman
    if (b.symbol === "USDT" || b.symbol === "USD") {
      return toIrt(D(b.quantity).toString()) ?? formatMoney(D(b.baseValue).toString(), "IRT");
    }
    return toIrt(b.baseValue) ?? null;
  };

  /**
   * Toman value of one account, on EXACTLY the basis its row displays.
   *
   * The page total used to be Σ(USD base value) × today's rate, while every
   * Toman account row shows its canonical Toman quantity — so the headline
   * disagreed with the sum of the rows beneath it whenever the two drifted.
   * Totals are now summed from these per-row figures instead.
   */
  const rate = fx.rate && D(fx.rate).gt(0) ? D(fx.rate) : null;
  const tomanOf = (b: Balance): Decimal | null => {
    if (b.symbol === "IRT") return D(b.quantity);
    if (b.symbol === "IRR") return D(b.quantity).div(10);
    if (!rate) return null;
    return (b.symbol === "USDT" || b.symbol === "USD" ? D(b.quantity) : D(b.baseValue)).mul(rate);
  };
  const tomanTotal = (list: Balance[]): Decimal | null => {
    let sum = Decimal.zero();
    for (const b of list) {
      const t = tomanOf(b);
      if (!t) return null;
      sum = sum.add(t);
    }
    return sum;
  };
  const usdTotal = (list: Balance[]) => list.reduce((s, b) => s.add(b.baseValue), Decimal.zero());

  /**
   * MONEY MODULE SCOPE (audit F-11). LIQUID accounts only — bank, cash box,
   * fund and stablecoin wallets. Investment positions belong to «دارایی‌ها».
   */
  const isInvestmentRow = (b: Balance) => b.type === "asset" && classifyAccountFamily(b) === "investment";
  const moneyAccountsRaw = balances.filter(
    (b) =>
      b.type === "asset" &&
      isLiquidAccount(b) &&
      !((b.symbol ?? "").trim().toUpperCase() === "USDG" && !(b.walletName ?? "").trim()) &&
      (!!b.walletName || !D(b.quantity).isZero()),
  );
  const investmentAccounts = balances.filter(isInvestmentRow);
  const moneyById = new Map<string, Balance>();
  for (const row of moneyAccountsRaw) {
    const prev = moneyById.get(row.accountId);
    if (!prev) {
      moneyById.set(row.accountId, row);
      continue;
    }
    moneyById.set(row.accountId, isIrt(row) && !isIrt(prev) ? row : prev);
  }
  // An account emptied by a transfer keeps a zero balance; the viewer decides whether it is listed.
  const showZeroBalances = cookieStore.get(SHOW_ZERO_BALANCES_COOKIE)?.value !== "0";
  const allMoneyAccounts = [...moneyById.values()];
  const moneyAccounts = showZeroBalances ? allMoneyAccounts : allMoneyAccounts.filter((b) => !D(b.quantity).isZero());
  const zeroBalanceCount = allMoneyAccounts.length - allMoneyAccounts.filter((b) => !D(b.quantity).isZero()).length;
  const liabilityAccounts = balances.filter((b) => b.type === "liability" && !D(b.baseValue).isZero());
  const controlSum = balances.reduce((s, b) => s.add(b.baseValue), Decimal.zero());
  const ledgerBalanced = controlSum.abs().lt("0.000001");

  const totalToman = tomanTotal(moneyAccounts);
  const totalUsd = usdTotal(moneyAccounts);
  const irtAccounts = moneyAccounts.filter(isIrt);
  const fxAccounts = moneyAccounts.filter((b) => !isIrt(b));
  const irtToman = tomanTotal(irtAccounts) ?? Decimal.zero();
  const fxToman = tomanTotal(fxAccounts);

  const walletIdByAccount = new Map(walletRows.filter((w) => w.accountId).map((w) => [w.accountId as string, w.id]));
  const byWallet = new Map<string, Balance[]>();
  for (const b of moneyAccounts) {
    const key = walletIdByAccount.get(b.accountId) ?? `account:${b.accountId}`;
    byWallet.set(key, [...(byWallet.get(key) ?? []), b]);
  }

  const walletViews = [...byWallet.entries()]
    .map(([key, rows]) => {
      const meta = walletRows.find((w) => w.id === key);
      // Older setups stored a coin as «کیف پول تتر» with no real wallet. A coin
      // is not a wallet, so such a row reads as the coin itself.
      const legacyCoinWallet = !meta && rows.length === 1 && rows[0]?.assetName && rows[0]?.name === `کیف پول ${rows[0].assetName}`;
      const coinNamedAccount = !meta && rows.length === 1 && (rows[0].name === rows[0].assetName || rows[0].name === rows[0].symbol);
      const name =
        cleanDisplayName(legacyCoinWallet || coinNamedAccount ? persianAssetName(rows[0].symbol, rows[0].assetName ?? rows[0].name ?? "بدون نام") : (meta?.name ?? rows[0]?.walletName ?? rows[0]?.name ?? "بدون کیف پول")) ||
        "بدون کیف پول";
      return {
        key,
        meta,
        name,
        rows,
        toman: tomanTotal(rows),
        usd: usdTotal(rows),
        subtitle: meta
          ? [
              // A wallet holding one coin names that coin — «Trust Wallet» alone
              // would not say it holds USDC rather than USDT.
              rows.length === 1 && rows[0]?.assetName && !isIrt(rows[0]) ? persianAssetName(rows[0].symbol, rows[0].assetName) : null,
              walletSubtitleOf({ name, kind: meta.kind, institution: meta.institution ?? null, network: meta.network ?? null }),
              rows.length > 1 ? `${faCount(rows.length)} حساب` : null,
            ]
              .filter(Boolean)
              .join(" · ") || null
          : null,
      };
    })
    // Largest balance first — the list reads as «where is most of my money».
    .sort((a, b) => Number((rate ? (b.toman ?? b.usd) : b.usd).sub(rate ? (a.toman ?? a.usd) : a.usd).toString()));

  // «•• ۴۲۴۲» (MetalForge's card picker): the last four digits of the card the
  // user saved for an account — only ever the stored suffix, never a number.
  const cardTail = new Map<string, string>();
  for (const i of bankProfileIdentifiers) {
    if (i.kind === "card" && i.suffix && !cardTail.has(i.accountId)) cardTail.set(i.accountId, `•• ${toFaDigits(i.suffix.slice(-4))}`);
  }

  const bnplTotalLimit = sumToman(bnplLines.map((l) => l.creditLimitToman));
  const bnplTotalAvail = sumToman(bnplLines.map((l) => l.availableToman));
  const irtShare = totalToman && totalToman.gt(0) ? irtToman.div(totalToman).mul(100).toNumber() : null;
  return (
    <div className="accounts-page mny-page">
      <MoneyHeader
        title="حساب‌ها"
        active="/accounts"
        actions={
          <a href="#new-account" className="btn btn-primary">
            <Icon name="plus" size={16} />
            افزودن حساب
          </a>
        }
      />

      {!ledgerBalanced && (
        <Alert
          tone="warn"
          title="ناترازی در سوابق مالی"
          action={
            <Link href="/financial-records" className="btn btn-soft !px-3.5 text-[length:var(--fs-xs)]">
              بررسی
            </Link>
          }
        >
          جمع کنترلی باید صفر باشد:{" "}
          <span className="num" dir="rtl">
            {formatMoney(controlSum.toFixed(2))}
          </span>
        </Alert>
      )}

      {reconcileMismatchCount > 0 && (
        <Alert
          tone="warn"
          title={`موجودی ${faCount(reconcileMismatchCount)} حساب با بانک یکی نیست`}
          action={
            <Link href="/accounts/reconcile" className="btn btn-soft !px-3.5 text-[length:var(--fs-xs)]">
              تطبیق
            </Link>
          }
        />
      )}

      <section className="mny-accounts-summary" aria-label="خلاصهٔ موجودی حساب‌ها">
        <StatCard
          tone="ink"
          icon="wallet"
          label="موجودی کل"
          period={`${faCount(moneyAccounts.length)} حساب در ${faCount(byWallet.size)} کیف و بانک`}
          value={<FormattedMoney value={totalToman ? formatMoney(totalToman.toFixed(0), "IRT") : formatMoney(totalUsd.toString())} />}
          hint={totalToman ? `≈ ${formatMoney(totalUsd.toString())}` : undefined}
          bar={
            irtShare != null && fxAccounts.length > 0 ? (
              <SplitBar
                label={`تومانی ${formatPct(Math.round(irtShare), 0)}، ارزی ${formatPct(100 - Math.round(irtShare), 0)}`}
                parts={[
                  { key: "irt", label: "تومانی", share: irtShare, color: "#e6ecf2" },
                  { key: "fx", label: "ارزی", share: 100 - irtShare, color: "#2bd3a8" },
                ]}
              />
            ) : undefined
          }
          footer={
            <dl className="mny-substats">
              <div>
                <dt>تومانی</dt>
                <dd dir="rtl">
                  <FormattedMoney value={formatMoney(irtToman.toFixed(0), "IRT")} />
                </dd>
              </div>
              {fxAccounts.length > 0 && (
                <div>
                  <dt>ارزی</dt>
                  <dd dir="rtl">
                    <FormattedMoney value={fxToman ? formatMoney(fxToman.toFixed(0), "IRT") : formatMoney(usdTotal(fxAccounts).toString())} />
                  </dd>
                </div>
              )}
            </dl>
          }
        />
      </section>

      {tradingAccounts.length > 0 && (
        <Section
          title="حساب‌های معاملاتی"
          hint="واریز و برداشت: «انتقال» از کیف پول"
        >
          <div className="trade-grid">
            {tradingAccounts.map((t) => (
              <TradingAccountCard
                key={t.accountId}
                a={{
                  accountId: t.accountId,
                  name: t.name,
                  place: t.venue.place,
                  logo: walletLogoFor(t.venue.place),
                  syncable: !!t.venue.sync,
                  linked: t.linked,
                  accountValue: t.accountValue,
                  unrealizedPnl: t.unrealizedPnl,
                  totalResult: D(t.accountValue).sub(t.netDeposited).toString(),
                  netDeposited: t.netDeposited,
                  staleDays: t.staleDays,
                  staleAfter: TRADING_STALE_DAYS,
                  rate: fxRate,
                }}
              />
            ))}
          </div>
        </Section>
      )}

      <DisclosurePanel anchor="bank-details" label="مشخصات کارت، شبا و حساب بانکی (اختیاری)"><BankIdentifiers profileMode accounts={bankProfileAccounts} identifiers={bankProfileIdentifiers} /></DisclosurePanel>
      <Section
        title="کیف‌ها و بانک‌ها"
        className="accounts-wallet-section"
        hint={`${faCount(byWallet.size)} کیف و بانک · ${faCount(moneyAccounts.length)} حساب`}
        action={
          <div className="accounts-toolbar">
            {zeroBalanceCount > 0 && <ZeroBalanceToggle showing={showZeroBalances} hiddenCount={zeroBalanceCount} />}
            <SectionLink href="/accounts/reconcile" label="تطبیق با بانک" />
          </div>
        }
      >
        {walletViews.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="accounts"
              title="هنوز حساب نقدی ندارید"
              body={
                investmentAccounts.length > 0
                  ? `${faCount(investmentAccounts.length)} حساب سرمایه‌گذاری شما در «دارایی‌ها» است.`
                  : undefined
              }
              action={
                <a href="#new-account" className="btn btn-soft">
                  افزودن حساب
                </a>
              }
            />
          </div>
        ) : (
          <ul className="mny-wallets acct-grid" role="list">
            {walletViews.map((w) => {
              const single = w.rows.length === 1;
              const first = w.rows[0];
              const firstMeta = first.assetId ? assetMeta.get(first.assetId) : undefined;
              const logoType = w.meta?.kind === "exchange" ? "company" : "bank";
              const brandName = w.meta?.institution ?? w.name;
              const kindKey =
                w.meta?.kind === "exchange" ||
                w.meta?.kind === "broker" ||
                w.meta?.kind === "hot" ||
                w.meta?.kind === "cold" ||
                w.meta?.kind === "cash" ||
                w.meta?.kind === "fund"
                  ? w.meta.kind
                  : "bank";
              const kindBadge = WALLET_KIND[kindKey] ?? (kindKey === "broker" ? "کارگزاری" : "بانک");
              // A known crypto wallet (بیت‌پین، لجر، متامسک…) or any bank/card/payment
              // service from SETUP_BANKS (ویزا، مسترکارت، پی‌پال، الراجحی…) shows its own official local logo.
              const walletLogo =
                (w.meta ? walletLogoFor(w.meta.name) : null) ??
                setupBankLogoFor(w.meta?.institution) ??
                setupBankLogoFor(w.name) ??
                setupBankLogoFor(first.name);
              const bankNetworkLogo =
                setupBankNetworkLogoFor(w.meta?.institution) ??
                setupBankNetworkLogoFor(w.name) ??
                setupBankNetworkLogoFor(first.name);
              const useWalletMark =
                !!walletLogo || resolveAssetLogoDetailed({ assetType: logoType, brandName, name: w.name }).source === "persianlabs";
              // A single account at an exchange/wallet nests its currency/asset badge inside the venue logo.
              // Payment-institution cards (e.g. Sunrate) nest their network badge (Visa) instead.
              const showNetworkBadge = single && !!bankNetworkLogo;
              const showCryptoBadge = single && !showNetworkBadge && useWalletMark && !isIrt(first) && (!!firstMeta?.logoUrl || !!firstMeta?.coingeckoId || !!first.symbol);
              const showVenueTomanBadge = single && !showNetworkBadge && !!walletLogo && isIrt(first) && (w.meta?.kind === "exchange" || w.meta?.kind === "broker");
              const showAssetBadge = showNetworkBadge || showCryptoBadge || showVenueTomanBadge;

              let primary: string;
              let secondary: string | null;
              if (single && showNetworkBadge) {
                primary = canonicalBalance(first);
                secondary = null;
              } else if (single) {
                const valuation = valuationToman(first);
                primary = valuation ?? canonicalBalance(first);
                secondary = valuation
                  ? canonicalBalance(first)
                  : toIrt(D(first.baseValue).toString())
                    ? `≈ ${formatMoney(D(first.baseValue).toString())}`
                    : null;
              } else {
                primary = w.toman ? formatMoney(w.toman.toFixed(0), "IRT") : formatMoney(w.usd.toString());
                secondary = w.toman && !w.rows.every(isIrt) ? `≈ ${formatMoney(w.usd.toString())}` : null;
              }

              const tail = single ? cardTail.get(first.accountId) : null;
              const subtitle = showNetworkBadge ? null : [w.subtitle, tail].filter(Boolean).join(" · ");
              const head = (
                <>
                  {useWalletMark ? (
                    <span className="acct-icon acct-composed-mark acct-logo-frame" style={{ width: 40, height: 40 }}>
                      <AssetLogo
                        assetType={logoType}
                        brandName={brandName}
                        name={w.name}
                        userLogoUrl={walletLogo ?? undefined}
                        size={40}
                        radius={12}
                        fill
                      />
                      {showAssetBadge && (
                        <span className="acct-composed-sub">
                          {showNetworkBadge && bankNetworkLogo ? (
                            <AssetLogo userLogoUrl={bankNetworkLogo} name="ویزا" size={16} fill />
                          ) : showVenueTomanBadge ? (
                            <AssetLogo symbol="IRT" name="تومان" size={16} fill />
                          ) : (
                            <AssetLogo
                              symbol={first.symbol}
                              name={first.name ?? w.name}
                              logoUrl={firstMeta?.logoUrl ?? null}
                              assetClassName={first.className}
                              coingeckoId={firstMeta?.coingeckoId ?? null}
                              size={16}
                              fill
                            />
                          )}
                        </span>
                      )}
                    </span>
                  ) : single && (firstMeta?.logoUrl || firstMeta?.coingeckoId || first.symbol) ? (
                    <span className="acct-icon acct-logo-frame flex shrink-0">
                      <AssetLogo
                        symbol={first.symbol}
                        name={first.name ?? w.name}
                        logoUrl={firstMeta?.logoUrl ?? null}
                        assetClassName={first.className}
                        coingeckoId={firstMeta?.coingeckoId ?? null}
                        size={40}
                        radius={12}
                        fill
                      />
                    </span>
                  ) : (
                    <span className="flow-icon acct-logo-frame" aria-hidden="true">
                      <Icon name="wallet" size={17} />
                    </span>
                  )}
                  <div className="mny-acct-id">
                    <div className="acct-name-row">
                      <p className="mny-acct-name">{w.name}</p>
                    </div>
                    {subtitle && <p className="mny-acct-sub">{subtitle}</p>}
                  </div>
                  <div className="mny-acct-amount acct-amount-box">
                    <p className="mny-acct-primary" dir="rtl">
                      <FormattedMoney value={primary} />
                    </p>
                    {secondary && (
                      <p className="mny-acct-secondary" dir="rtl">
                        <FormattedMoney value={secondary} />
                      </p>
                    )}
                  </div>
                </>
              );

              return (
                <li key={w.key} className="mny-wallet acct-card" data-kind={kindKey}>
                  {single ? (
                    <div className="mny-acct-row">
                      {head}
                      {/* One account in this wallet → the row IS the account, so
                          «حذف» here removes it (and the now-empty wallet with it). */}
                      <RowMenu label={`گزینه‌های ${w.name}`}>
                        <Link href={`/transactions?account=${first.accountId}`} className="mny-menu-item">
                          <Icon name="transactions" size={15} />
                          تراکنش‌های این حساب
                        </Link>
                        <DeleteAccountButton accountId={first.accountId} accountName={w.name} variant="menu" />
                      </RowMenu>
                    </div>
                  ) : (
                    // A wallet with several accounts opens into them (Wensity's
                    // expanding card); each account is deleted from its own row.
                    <details className="mny-wallet-group">
                      <summary className="mny-acct-row">
                        {head}
                        <span className="mny-wallet-chev" aria-hidden="true">
                          <Icon name="chevronDown" size={16} />
                        </span>
                      </summary>
                      <ul className="mny-wallet-sub">
                        {w.rows.map((b) => {
                          // Money is formatted on the SERVER; only strings cross
                          // into the client component.
                          const meta = b.assetId ? assetMeta.get(b.assetId) : undefined;
                          return (
                            <AccountListItem
                              key={b.accountId}
                              accountId={b.accountId}
                              accountName={cleanDisplayName(b.name ?? b.assetName ?? "بدون نام")}
                              // Inside its wallet «تتر - بیت‌پین» reads as «تتر».
                              name={persianAssetName(b.symbol, b.name?.endsWith(` - ${w.name}`) ? b.name.slice(0, -` - ${w.name}`.length) : b.name ?? b.assetName ?? "بدون نام")}
                              symbol={b.symbol}
                              quantity={b.quantity}
                              assetDecimals={b.assetDecimals}
                              balanceLabel={canonicalBalance(b)}
                              valuationLabel={valuationToman(b)}
                              baseValueLabel={formatMoney(D(b.baseValue).toString())}
                              walletName={b.walletName}
                              logoUrl={meta?.logoUrl ?? null}
                              assetClassName={b.className}
                              coingeckoId={meta?.coingeckoId ?? null}
                              deletable
                            />
                          );
                        })}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section
        title="اعتبارهای خرید"
        hint="خارج از دارایی خالص"
        className="acct-bnpl-section"
        action={<SectionLink href="/debts#bnpl" label={bnplLines.length > 0 ? "مدیریت" : "افزودن"} />}
      >
        {bnplLines.length === 0 ? (
          <Link href="/debts#bnpl" className="acct-bnpl-empty">
            <div className="acct-bnpl-empty-logos" aria-hidden="true">
              <BnplLogo name="اسنپ‌پی" size={28} />
              <BnplLogo name="دیجی‌پی" size={28} />
              <BnplLogo name="ترب‌پی" size={28} />
              <BnplLogo name="تارا" size={28} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[length:var(--fs-sm)] font-bold">اسنپ‌پی، دیجی‌پی، ترب‌پی و…</p>
            </div>
            <span className="acct-bnpl-empty-cta">
              ثبت اعتبار
              <Icon name="chevronLeft" size={14} />
            </span>
          </Link>
        ) : (
          <div className="acct-bnpl-shell">
            <div className="acct-bnpl-summary">
              <div className="acct-bnpl-summary-meta">
                <span>{faCount(bnplLines.length)} اعتبار فعال</span>
              </div>
              <div className="acct-bnpl-summary-nums num" dir="rtl">
                <div className="acct-bnpl-summary-item">
                  <span>آزاد</span>
                  <b style={{ color: "var(--positive)" }}>
                    <FormattedMoney value={formatMoney(bnplTotalAvail, "IRT")} />
                  </b>
                </div>
                <div className="acct-bnpl-summary-item">
                  <span>سقف کل</span>
                  <b>
                    <FormattedMoney value={formatMoney(bnplTotalLimit, "IRT")} />
                  </b>
                </div>
              </div>
            </div>
            <div className="acct-bnpl-grid">
              {bnplLines.map((line) => {
                const brand = resolveBnplBrand(line.providerName);
                const tone = brand?.tone ?? "#2d64b3";
                return (
                  <Link
                    key={line.id}
                    href="/debts#bnpl"
                    className="acct-bnpl-card"
                    style={{ ["--bnpl-tone" as string]: tone } as CSSProperties}
                  >
                    <div className="acct-bnpl-card-top">
                      <div className="acct-bnpl-card-id">
                        <BnplLogo name={line.providerName} size={34} />
                        <div className="min-w-0">
                          <p className="acct-bnpl-card-name">{line.title}</p>
                          <p className="acct-bnpl-card-sub">
                            {line.providerName}
                            {line.activePurchasesCount > 0
                              ? ` · ${faCount(line.activePurchasesCount)} خرید فعال`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <span className="acct-bnpl-card-chev" aria-hidden="true">
                        <Icon name="chevronLeft" size={16} />
                      </span>
                    </div>
                    <div className="bnpl-meter-wrap">
                      <div
                        className="bnpl-meter-track"
                        role="progressbar"
                        aria-valuenow={line.utilizationPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span className="bnpl-meter-fill" style={{ width: `${line.utilizationPct}%` }} />
                      </div>
                      <span className="bnpl-meter-pct num">{faCount(line.utilizationPct)}٪ مصرف</span>
                    </div>
                    <div className="acct-bnpl-amounts">
                      <div className="acct-bnpl-amt">
                        <span>اعتبار آزاد</span>
                        <b className="num" dir="rtl" style={{ color: "var(--positive)" }}>
                          <FormattedMoney value={formatMoney(line.availableToman, "IRT")} />
                        </b>
                      </div>
                      <div className="acct-bnpl-amt">
                        <span>سقف اعتبار</span>
                        <b className="num" dir="rtl">
                          <FormattedMoney value={formatMoney(line.creditLimitToman, "IRT")} />
                        </b>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </Section>

      {liabilityAccounts.length > 0 && (
        <Section title="حساب‌های بدهی" action={<SectionLink href="/debts" label="تعهدات" />}>
          <ul className="card list-card" role="list">
            {liabilityAccounts.map((b) => {
              // Outstanding debt = −baseValue (a liability is stored as a
              // credit). Flipping the sign is meaningful; abs() would render an
              // over-paid liability as a debt of the same size.
              const owed = D(b.baseValue).neg().toString();
              const owedToman = toIrt(owed);
              return (
                <li key={b.accountId} className="list-row">
                  <span className="flow-icon" aria-hidden="true">
                    <Icon name="debts" size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[length:var(--fs-sm)] font-medium">{b.name}</p>
                    {pro && (
                      <p className="muted num text-[length:var(--fs-xs)]" dir="ltr">
                        {toFaDigits(b.code)}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-left">
                    <p className="num money-nowrap text-[length:var(--fs-sm)] font-semibold" dir="rtl">
                      {owedToman ?? formatMoney(owed)}
                    </p>
                    {owedToman && (
                      <p className="muted num money-nowrap text-[length:var(--fs-xs)]" dir="rtl">
                        ≈ {formatMoney(owed)}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {/* The chart of accounts is ledger-grade detail — PRO mode only. */}
      {pro && (
        <Section title="نمودار حساب‌ها">
          <details className="card list-card group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 marker:hidden [&::-webkit-details-marker]:hidden">
              <span className="text-[length:var(--fs-sm)] font-semibold">درآمد، هزینه، سرمایه و بدهی</span>
              <span className="muted transition-transform group-open:rotate-180">
                <Icon name="chevronDown" size={15} />
              </span>
            </summary>
            <div className="grid gap-6 p-4 sm:grid-cols-2">
              {(["income", "expense", "equity", "liability"] as AccountType[])
                .map((t) => ({ t, rows: balances.filter((b) => b.type === t && !D(b.baseValue).isZero()) }))
                .filter((g) => g.rows.length > 0)
                .map((g) => (
                  <div key={g.t}>
                    <p className="muted mb-2 text-[length:var(--fs-xs)] font-semibold">{ACCOUNT_TYPE_LABELS[g.t]}</p>
                    <ul className="space-y-1.5">
                      {g.rows.map((b) => (
                        <li key={b.accountId} className="flex items-center justify-between gap-3 text-[length:var(--fs-xs)]">
                          <span className="min-w-0 truncate">
                            <span className="muted num ml-1.5">{toFaDigits(b.code)}</span>
                            {b.name}
                          </span>
                          <span className="num shrink-0" dir="rtl">
                            {/* normal-side display: credit accounts are stored
                                negative, so they are flipped, never abs()'d */}
                            {formatMoney(
                              (g.t === "income" || g.t === "equity" || g.t === "liability" ? D(b.baseValue).neg() : D(b.baseValue)).toString(),
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          </details>
        </Section>
      )}

      <DisclosurePanel anchor="new-account" label="افزودن حساب یا کیف پول" sheet wide>
        <MoneyAccountForm currencies={currencyRows} usdIrtRate={fx.rate} />
      </DisclosurePanel>
    </div>
  );
}
