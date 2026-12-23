"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ExpenseLogo, resolveExpenseVisual } from "@/components/forms/ExpenseLogo";
import { IncomeLogo, resolveIncomeVisual } from "@/components/forms/IncomeLogo";
import Icon from "@/components/ui/Icon";
import { faCount, formatMoney, formatPct } from "@/lib/format";

export type BreakdownLeafItem = {
  key: string;
  code: string;
  name: string;
  nonCash: boolean;
  shareInGroup: number;
  label: string;
};

export type BreakdownGroupItem = {
  key: string;
  code: string;
  name: string;
  isMisc: boolean;
  share: number;
  usd: string;
  toman: string | null;
  leaves: BreakdownLeafItem[];
};

const INITIAL_LEAVES = 4;

export default function CashFlowBreakdown({
  groups,
  kind,
}: {
  groups: BreakdownGroupItem[];
  kind: "expense" | "income";
}) {
  return (
    <ul className="cf-bd-list" data-kind={kind}>
      {groups.map((g) => {
        const spec =
          kind === "expense"
            ? resolveExpenseVisual(g.code, g.name, g.code)
            : resolveIncomeVisual(g.code, g.name, g.code);
        const accent = spec.color || (kind === "expense" ? "#e11d48" : "#059669");
        const showLeaves = g.leaves.length > 1 || g.leaves.some((l) => l.nonCash);
        const visibleLeaves = showLeaves ? g.leaves.slice(0, INITIAL_LEAVES) : [];
        const hiddenLeaves = showLeaves ? g.leaves.slice(INITIAL_LEAVES) : [];

        return (
          <li
            key={g.key}
            className="cf-bd-group"
            style={{ "--cf-c": accent } as CSSProperties}
          >
            <div className="cf-bd-head">
              <div className="cf-bd-id">
                <span className="cf-bd-logo">
                  {kind === "expense" ? (
                    <ExpenseLogo
                      categoryCode={g.code}
                      groupCode={g.code}
                      categoryName={g.name}
                      size={38}
                      variant="review"
                    />
                  ) : (
                    <IncomeLogo
                      categoryCode={g.code}
                      groupCode={g.code}
                      categoryName={g.name}
                      size={38}
                      variant="review"
                    />
                  )}
                </span>
                <div className="cf-bd-title-wrap">
                  <div className="cf-bd-title-row">
                    <span className="cf-bd-title">{g.name}</span>
                    {g.isMisc && (
                      <Link href={`/transactions?category=${g.key}`} className="badge badge-warn">
                        بررسی
                      </Link>
                    )}
                  </div>
                  {showLeaves && (
                    <span className="cf-bd-subcount num" dir="rtl">
                      {faCount(g.leaves.length)} زیردسته
                    </span>
                  )}
                </div>
              </div>

              <div className="cf-bd-vals">
                <div className="cf-bd-main-line">
                  <span className="cf-bd-share num" dir="rtl">
                    {formatPct(g.share, 0)}
                  </span>
                  <span className="cf-bd-total num money-nowrap" dir="rtl">
                    {g.toman ? formatMoney(g.toman, "IRT") : formatMoney(g.usd)}
                  </span>
                </div>
                {g.toman && (
                  <span className="cf-bd-usd num money-nowrap" dir="rtl">
                    ≈ {formatMoney(g.usd)}
                  </span>
                )}
              </div>
            </div>

            <div className="cf-bd-meter" aria-hidden="true">
              <i style={{ width: `${Math.min(100, Math.max(0, g.share))}%` }} />
            </div>

            {showLeaves && (
              <div className="cf-bd-leaves-wrap">
                <ul className="cf-bd-leaves">
                  {visibleLeaves.map((l) => (
                    <LeafRow key={l.key} leaf={l} groupCode={g.code} kind={kind} />
                  ))}
                </ul>

                {hiddenLeaves.length > 0 && (
                  <details className="cf-bd-more">
                    <summary className="cf-bd-more-toggle">
                      <span className="cf-bd-more-label">
                        نمایش {faCount(hiddenLeaves.length)} زیردسته دیگر
                      </span>
                      <span className="cf-bd-more-chev" aria-hidden="true">
                        <Icon name="chevron-down" size={14} />
                      </span>
                    </summary>
                    <ul className="cf-bd-leaves cf-bd-leaves-extra">
                      {hiddenLeaves.map((l) => (
                        <LeafRow key={l.key} leaf={l} groupCode={g.code} kind={kind} />
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function LeafRow({
  leaf,
  groupCode,
  kind,
}: {
  leaf: BreakdownLeafItem;
  groupCode: string;
  kind: "expense" | "income";
}) {
  const leafSpec =
    kind === "expense"
      ? resolveExpenseVisual(leaf.code, leaf.name, groupCode)
      : resolveIncomeVisual(leaf.code, leaf.name, groupCode);
  const leafColor = leafSpec.color || (kind === "expense" ? "#64748b" : "#0f8a7c");

  return (
    <li className="cf-bd-leaf" style={{ "--lf-c": leafColor } as CSSProperties}>
      <span className="cf-bd-leaf-logo">
        {kind === "expense" ? (
          <ExpenseLogo
            categoryCode={leaf.code}
            groupCode={groupCode}
            categoryName={leaf.name}
            size={28}
            variant="review"
          />
        ) : (
          <IncomeLogo
            categoryCode={leaf.code}
            groupCode={groupCode}
            categoryName={leaf.name}
            size={28}
            variant="review"
          />
        )}
      </span>
      <div className="cf-bd-leaf-body">
        <div className="cf-bd-leaf-top">
          <span className="cf-bd-leaf-name">
            <span className="cf-bd-leaf-text">{leaf.name}</span>
            {leaf.nonCash && <span className="badge badge-neutral ms-1.5">غیرنقدی</span>}
          </span>
          <span className="cf-bd-leaf-amt num money-nowrap" dir="rtl">
            {leaf.label}
          </span>
        </div>
        <div className="cf-bd-leaf-bar" aria-hidden="true">
          <i style={{ width: `${Math.min(100, Math.max(2, leaf.shareInGroup))}%` }} />
        </div>
      </div>
    </li>
  );
}
