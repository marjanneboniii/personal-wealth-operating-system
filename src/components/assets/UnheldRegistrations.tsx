import Link from "next/link";
import AssetLogo from "@/components/ui/AssetLogo";
import { Section } from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import { faCount, persianAssetName } from "@/lib/format";
import type { UnheldRegistration } from "@/features/portfolio/service";

const CLASS_TONE: Record<string, string> = {
  "طلا": "#b87a1a",
  Gold: "#b87a1a",
  "رمزارز": "#0f889e",
  Crypto: "#0f889e",
  "صندوق سرمایه‌گذاری": "#0f8a7c",
  Fund: "#0f8a7c",
  ETF: "#0f8a7c",
  "سهام": "#2d64b3",
  Stock: "#2d64b3",
  "سهام توکنیزه": "#5b5bd6",
};

/**
 * «ثبت‌شده، بدون خرید» — registered assets that carry no position yet.
 *
 * `getPortfolioValuation` correctly drops zero-quantity rows, so without this
 * list a user who registered funds but entered no purchase saw empty screens.
 * Each row links straight into the purchase flow for that asset. It shows no
 * value or share — there is nothing to value yet.
 *
 * PRESENTATION ONLY — rows arrive tenant-scoped from `listRegisteredWithoutHoldings`.
 */
export default function UnheldRegistrations({
  rows,
  title = "ثبت‌شده، بدون خرید",
}: {
  rows: UnheldRegistration[];
  title?: string;
}) {
  if (rows.length === 0) return null;

  return (
    <Section title={title} action={<span className="section-count num">{faCount(rows.length)}</span>}>
      <ul className="unheld-grid">
        {rows.map((row) => {
          const displayName = persianAssetName(row.symbol, row.name);
          const tone = row.classColor || CLASS_TONE[row.className] || "#0f8a7c";
          return (
            <li
              key={row.assetId}
              className="unheld-card"
              style={{ ["--uh-tone" as string]: tone }}
            >
              <span className="unheld-logo-plate">
                <AssetLogo symbol={row.symbol} name={displayName} size={34} radius={10} />
              </span>
              <div className="unheld-info">
                <p className="unheld-title" dir="rtl" title={row.name}>
                  {displayName}
                </p>
                <div className="unheld-meta">
                  <span className="unheld-class-pill">{row.className}</span>
                </div>
              </div>
              <Link
                href={`/new?type=buy&assetId=${row.assetId}`}
                className="unheld-buy-btn"
              >
                <Icon name="plus" size={14} />
                ثبت خرید
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
