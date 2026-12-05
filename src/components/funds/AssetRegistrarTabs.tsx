"use client";

import { useState } from "react";
import InstrumentRegistrar from "@/components/funds/InstrumentRegistrar";
import WallexAssetPicker from "@/components/assets/WallexAssetPicker";
import Icon from "@/components/ui/Icon";

type Source = "instrument" | "market";

/**
 * The two registration SOURCES, kept visibly apart.
 *
 *   صندوق و سهام بورسی — a hand-maintained Tehran-exchange catalogue.
 *   رمزارز، سهام، شاخص و کامودیتی توکنیزه — the والکس feed with live quotes.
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
      </div>

      {source === "instrument" ? (
        <InstrumentRegistrar />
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
