"use client";

import { useState } from "react";
import Icon from "@/components/ui/Icon";
import BnplPurchaseSheet, {
  type BnplBankAccountOption,
  type BnplCategoryOption,
} from "@/components/debts/BnplPurchaseSheet";
import type { BnplCreditLineView } from "@/features/planning/bnplCreditService";

export default function TransactionsBnplButton({
  today,
  creditLines,
  bankAccounts,
  categories,
}: {
  today: string;
  creditLines: BnplCreditLineView[];
  bankAccounts: BnplBankAccountOption[];
  categories: BnplCategoryOption[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="btn btn-soft"
        title="خرید با اعتبار اسنپ‌پی، دیجی‌پی، ترب‌پی و…"
        aria-label="خرید با اعتبار اسنپ‌پی، دیجی‌پی، ترب‌پی و…"
        onClick={() => setOpen(true)}
      >
        <Icon name="card" size={16} />
        <span className="mny-hide-phone">خرید با اعتبار اقساطی</span>
      </button>

      <BnplPurchaseSheet
        open={open}
        onClose={() => setOpen(false)}
        today={today}
        creditLines={creditLines}
        bankAccounts={bankAccounts}
        categories={categories}
      />
    </>
  );
}
