import Link from "next/link";
import AssetRegistrarTabs from "@/components/funds/AssetRegistrarTabs";
import Icon from "@/components/ui/Icon";
import { ASSET_TABS } from "@/components/ui/ModuleTabs";
import ModuleHeader from "@/components/money/ModuleHeader";
import { ensureAuth } from "@/lib/authGuard";

export const dynamic = "force-dynamic";

export const metadata = { title: "ثبت دارایی — توازن" };

/**
 * ثبت دارایی — one screen for every instrument the user can hold.
 *
 * Registering is never buying: it creates the identity and the tenant's asset
 * account at zero. The purchase form stays the only path into accounting.
 */
export default async function FundsPage() {
  await ensureAuth();
  return (
    <div className="mny-page mx-auto w-full max-w-3xl pb-8">
      <ModuleHeader
        title="ثبت دارایی"
        tabs={ASSET_TABS}
        active="/funds"
        label="بخش‌های دارایی"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/assets/financial" className="btn btn-soft">
              دارایی‌های مالی
            </Link>
            <Link href="/new?type=buy" className="btn btn-primary">
              <Icon name="plus" size={16} />
              ثبت خرید
            </Link>
          </div>
        }
      />

      <div className="reg-hero">
        <div className="reg-hero-icon" aria-hidden="true">
          <Icon name="coins" size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="reg-hero-title">افزودن نماد جدید به سبد دارایی</p>
          <p className="reg-hero-sub">
            صندوق سرمایه‌گذاری، سهام بورسی، رمزارز یا دارایی توکنیزه را یک‌بار ثبت کنید و سپس خرید واقعی را وارد نمایید.
          </p>
        </div>
      </div>

      <AssetRegistrarTabs />

      <div className="reg-foot-card">
        <Icon name="info" size={16} />
        <p>
          بعد از ثبت،{" "}
          <Link href="/new?type=buy" className="reg-foot-link">
            خرید را ثبت کنید
          </Link>{" "}
          تا موجودی و سود و زیان آن در ارزش خالص حساب شود.
        </p>
      </div>
    </div>
  );
}
