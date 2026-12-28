"use client";

/**
 * انتخاب و ثبت پلتفرم طلای دیجیتال (۱۸ عیار بر حسب گرم) یا آب‌شده ۱۸ عیار.
 *
 * Uses the 7 Tavazon vector logos in `public/icons/gold/` and calls
 * `registerOnlineGoldAction`, which only creates the asset account identity
 * (zero journal entries, zero fabricated lots).
 */
import Link from "next/link";
import { useState, useTransition } from "react";
import { registerOnlineGoldAction, type RegisterOnlineGoldResult } from "@/app/actions/onlineGold";
import Icon from "@/components/ui/Icon";
import { KNOWN_WALLETS } from "@/features/setup/holdingWallets";

type GoldChoice = {
  name: string;
  subtitle: string;
  logo: string;
  isMelted?: boolean;
};

const GOLD_CHOICES: GoldChoice[] = [
  ...KNOWN_WALLETS.filter((w) => w.kind === "online_gold").map((w) => ({
    name: w.name,
    subtitle: "پلتفرم طلای دیجیتال · ۱۸ عیار",
    logo: w.logo ?? "/icons/gold/gold18.svg?v=2",
  })),
  {
    name: "آب‌شده ۱۸ عیار",
    subtitle: "طلای آب‌شده · نگهداری شخصی",
    logo: "/icons/gold/melted-gold18.svg?v=2",
    isMelted: true,
  },
];

export type OnlineGoldRegistrarProps = {
  onRegistered?: (result: {
    platformName: string;
    account: NonNullable<RegisterOnlineGoldResult["account"]>;
  }) => void;
};

export default function OnlineGoldRegistrar({ onRegistered }: OnlineGoldRegistrarProps = {}) {
  const [selected, setSelected] = useState<GoldChoice | null>(null);
  const [done, setDone] = useState<Array<{ name: string; created: boolean }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const confirm = (choice: GoldChoice) => {
    setError(null);
    startSaving(() => {
      registerOnlineGoldAction(choice.name)
        .then((res) => {
          if (!res.ok) {
            setError(res.message ?? "ثبت ناموفق بود.");
            return;
          }
          if (onRegistered && res.account) {
            onRegistered({ platformName: choice.name, account: res.account });
            return;
          }
          setDone((prev) => [{ name: choice.name, created: res.created ?? false }, ...prev.filter((x) => x.name !== choice.name)]);
          setSelected(null);
        })
        .catch(() => setError("ثبت ناموفق بود. دوباره تلاش کنید."));
    });
  };

  return (
    <div className="reg-panel space-y-4">
      {error && (
        <div
          role="alert"
          className="card p-3 text-[length:var(--fs-sm)]"
          style={{ borderColor: "var(--negative)", color: "var(--negative)" }}
        >
          {error}
        </div>
      )}

      {done.length > 0 && (
        <ul className="space-y-1.5">
          {done.map((d) => (
            <li key={d.name} className="reg-done-banner">
              <span className="flex items-center gap-2">
                <Icon name="check" size={15} />
                <span>
                  <strong>{d.name}</strong> {d.created ? "ثبت شد" : "از قبل ثبت شده بود"}
                </span>
              </span>
              <Link href="/new?type=buy" className="btn btn-primary !min-h-9 !px-3 text-[length:var(--fs-xs)]">
                ثبت خرید طلا
              </Link>
            </li>
          ))}
        </ul>
      )}

      {selected ? (
        <div className="reg-preview-card space-y-3">
          <span className="reg-preview-kicker">پیش‌نمایش پیش از ثبت</span>
          <div className="flex items-center gap-3">
            {selected.isMelted ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={selected.logo}
                alt={selected.name}
                width={42}
                height={42}
                className="shrink-0 rounded-[12px] border"
                style={{ borderColor: "var(--border)" }}
              />
            ) : (
              <span className="acct-composed-mark" style={{ width: 42, height: 42 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selected.logo}
                  alt={selected.name}
                  width={42}
                  height={42}
                  className="shrink-0 rounded-[12px] border"
                  style={{ borderColor: "var(--border)", display: "block", objectFit: "cover" }}
                />
                <span className="acct-composed-sub">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons/gold/gold18.svg?v=2"
                    alt=""
                    aria-hidden="true"
                    width={18}
                    height={18}
                    style={{ display: "block", borderRadius: 5 }}
                  />
                </span>
              </span>
            )}
            <div className="min-w-0">
              <p className="text-[length:var(--fs-md)] font-bold">{selected.name}</p>
              <p className="muted mt-0.5 text-[length:var(--fs-xs)]">{selected.subtitle} · واحد: گرم</p>
            </div>
          </div>
          <p className="muted text-[length:var(--fs-xs)] leading-6">
            با ثبت، این پلتفرم به فهرست دارایی‌های شما اضافه می‌شود تا خرید و فروش را بر حسب <strong>گرم</strong> با
            حساب بانکی تومانی ثبت کنید. هیچ موجودی فرضی یا سند حسابداری الان ایجاد نمی‌شود.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary !min-h-11"
              disabled={saving}
              onClick={() => confirm(selected)}
            >
              تأیید و ثبت نهایی
            </button>
            <button
              type="button"
              className="btn btn-ghost !min-h-11"
              disabled={saving}
              onClick={() => setSelected(null)}
            >
              انصراف
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="muted text-[length:var(--fs-xs)] leading-6">
            پلتفرم طلای دیجیتال خود را انتخاب کنید (مقدار بر حسب <strong>گرم</strong> طلای ۱۸ عیار ثبت می‌شود):
          </p>
          {saving && onRegistered && (
            <p className="muted text-[length:var(--fs-xs)]" role="status">
              در حال آماده‌سازی حساب طلای دیجیتال…
            </p>
          )}
          <div className="txr-tiles" role="radiogroup" aria-label="پلتفرم‌های طلای دیجیتال">
            {GOLD_CHOICES.map((choice) => (
              <button
                key={choice.name}
                type="button"
                disabled={saving}
                className="txr-tile"
                style={{ ["--tile" as string]: "#b87a1a" }}
                onClick={() => {
                  if (onRegistered) confirm(choice);
                  else setSelected(choice);
                }}
              >
                {choice.isMelted ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={choice.logo}
                    alt=""
                    aria-hidden="true"
                    width={34}
                    height={34}
                    className="shrink-0 rounded-[10px]"
                    style={{ display: "block", objectFit: "cover" }}
                  />
                ) : (
                  <span className="acct-composed-mark" style={{ width: 34, height: 34 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={choice.logo}
                      alt=""
                      aria-hidden="true"
                      width={34}
                      height={34}
                      className="shrink-0 rounded-[10px]"
                      style={{ display: "block", objectFit: "cover" }}
                    />
                    <span className="acct-composed-sub">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/icons/gold/gold18.svg?v=2"
                        alt=""
                        aria-hidden="true"
                        width={16}
                        height={16}
                        style={{ display: "block", borderRadius: 4 }}
                      />
                    </span>
                  </span>
                )}
                <span className="txr-tile-label">{choice.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
