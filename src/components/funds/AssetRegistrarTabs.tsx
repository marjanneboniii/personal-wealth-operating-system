"use client";

import { useState } from "react";
import InstrumentRegistrar from "@/components/funds/InstrumentRegistrar";
import WallexAssetPicker from "@/components/assets/WallexAssetPicker";
import OnlineGoldRegistrar from "@/components/gold/OnlineGoldRegistrar";
import Icon from "@/components/ui/Icon";

type Source = "instrument" | "market" | "gold";

/**
 * The three registration SOURCES, kept visibly apart.
 *
 *   صندوق و سهام بورسی — a hand-maintained Tehran-exchange catalogue.
 *   رمزارز، سهام، شاخص و کامودیتی توکنیزه — the والکس feed with live quotes.
 *   طلای دیجیتال و آب‌شده — 7 Iranian online gold platforms + melted 18K gold.
 */
export default function AssetRegistrarTabs() {
  const [source, setSource] = useState<Source>("instrument");

  return (
    <div className="space-y-4">
      <div className="reg-source-grid" role="group" aria-label="نوع دارایی برای ثبت">
        <button
          type="button"
          aria-pressed={source === "instrument"}
          data-on={source === "instrument" ? "true" : undefined}
          className="reg-source-card"
          style={{ ["--rs-tone" as string]: "#0f8a7c" }}
          onClick={() => setSource("instrument")}
        >
          <span className="reg-source-icon" aria-hidden="true">
            <Icon name="chart" size={18} />
          </span>
          <span className="reg-source-copy">
            <b>صندوق و سهام بورسی</b>
            <small>طلا، درآمد ثابت، اهرمی، آتیه مفید و نمادهای بورس تهران</small>
          </span>
          {source === "instrument" && (
            <span className="reg-source-check" aria-hidden="true">
              <Icon name="check" size={12} />
            </span>
          )}
        </button>

        <button
          type="button"
          aria-pressed={source === "market"}
          data-on={source === "market" ? "true" : undefined}
          className="reg-source-card"
          style={{ ["--rs-tone" as string]: "#2d64b3" }}
          onClick={() => setSource("market")}
        >
          <span className="reg-source-icon" aria-hidden="true">
            <Icon name="coins" size={18} />
          </span>
          <span className="reg-source-copy">
            <b>رمزارز، سهام، شاخص و کامودیتی توکنیزه</b>
            <small>تتر گلد، رمزارزها، میم‌کوین و دارایی‌های توکنیزه با قیمت لحظه‌ای</small>
          </span>
          {source === "market" && (
            <span className="reg-source-check" aria-hidden="true">
              <Icon name="check" size={12} />
            </span>
          )}
        </button>

        <button
          type="button"
          aria-pressed={source === "gold"}
          data-on={source === "gold" ? "true" : undefined}
          className="reg-source-card"
          style={{ ["--rs-tone" as string]: "#b87a1a" }}
          onClick={() => setSource("gold")}
        >
          <span className="reg-source-icon" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/gold/gold18.svg?v=2" alt="" width={20} height={20} style={{ display: "block", borderRadius: 6 }} />
          </span>
          <span className="reg-source-copy">
            <b>طلای دیجیتال و آب‌شده</b>
            <small>طلاسی، ملی‌گلد، میلی‌گلد، تکنوگلد، همراه گلد، دیجی‌کالا گلد و طلاین</small>
          </span>
          {source === "gold" && (
            <span className="reg-source-check" aria-hidden="true">
              <Icon name="check" size={12} />
            </span>
          )}
        </button>
      </div>

      {source === "instrument" ? (
        <InstrumentRegistrar />
      ) : source === "gold" ? (
        <OnlineGoldRegistrar />
      ) : (
        <div className="reg-market-panel space-y-3">
          <div>
            <h2 className="text-[length:var(--fs-sm)] font-bold">
              رمزارز، میم‌کوین، سهام، شاخص، کامودیتی و اوراق توکنیزه
            </h2>
            <p className="muted mt-1 text-[length:var(--fs-xs)] leading-6">
              هر نماد با نام فارسی و دو قیمت مستقل نمایش داده می‌شود: <strong>قیمت تومانی</strong> و{" "}
              <strong>قیمت تتری</strong>. هیچ‌کدام از روی دیگری محاسبه نمی‌شود.
            </p>
          </div>
          <WallexAssetPicker />
        </div>
      )}
    </div>
  );
}
