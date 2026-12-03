/**
 * بودجه‌ها — the board renders: the hero, an event card in its template's
 * colour with its lines, and a monthly category row.
 */
import assert from "node:assert/strict";
import { test, mock } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
    headers: async () => new Headers(),
  },
});
mock.module("next/cache", { namedExports: { revalidatePath: () => {} } });
mock.module("next/navigation", {
  namedExports: { redirect: () => {}, useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => "/budgets" },
});
mock.module("next/link", {
  defaultExport: (props: any) => React.createElement("a", { href: props.href, className: props.className }, props.children),
});

const base = { accountId: null, accountName: null, accountCode: null, amountUsd: "0", spentUsd: "0", remainingUsd: "0" };
const budgets = [
  {
    ...base,
    id: "b1",
    name: "عروسی ما",
    tag: "عروسی",
    template: "wedding",
    periodStart: "2026-09-01",
    periodEnd: "2026-12-30",
    amountBase: "500000000",
    amountToman: "500000000",
    spentToman: "215000000",
    remainingToman: "285000000",
    spentBase: "215000000",
    remainingBase: "285000000",
    usage: 43,
    over: false,
    items: [
      { id: "i1", title: "حلقه", tag: "عروسی_حلقه", amountToman: "150000000", spentToman: "120000000", usage: 80, over: false },
      { id: "i2", title: "تالار", tag: "عروسی_تالار", amountToman: "0", spentToman: "0", usage: 0, over: false },
      { id: "i3", title: "لباس", tag: "عروسی_لباس", amountToman: "80000000", spentToman: "90000000", usage: 112.5, over: true },
    ],
  },
  {
    ...base,
    id: "b2",
    name: "خوراک",
    tag: null,
    template: null,
    periodStart: "2026-09-23",
    periodEnd: "2026-10-22",
    amountBase: "10000000",
    amountToman: "10000000",
    spentToman: "12000000",
    remainingToman: "-2000000",
    spentBase: "12000000",
    remainingBase: "-2000000",
    usage: 120,
    over: true,
    items: [],
  },
];

test("the budgets board renders both kinds", async () => {
  const { default: BudgetsView } = await import("../src/components/planning/BudgetsView");
  const html = renderToStaticMarkup(React.createElement(BudgetsView, { budgets: budgets as any, today: "2026-09-28" }));
  const visible = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  assert.ok(visible.includes("رویدادها و پروژه‌ها") && visible.includes("بودجه‌های ماهانه"));
  assert.ok(html.includes("--tone:#d9577a"), "the wedding card carries its colour");
  assert.ok(visible.includes("حلقه") && visible.includes("تالار"), "the lines render");
  assert.ok(html.includes("tags=%D8%B9%D8%B1%D9%88%D8%B3%DB%8C_%D8%AD%D9%84%D9%82%D9%87"), "a line links to «ثبت هزینه» with its tag");
  assert.ok(html.includes("irtAmount=30000000"), "the ring line prefills what is left under its ceiling (150M − 120M)");
  assert.ok(html.includes("irtAmount=285000000"), "the budget's own button prefills what is left of the whole budget");
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => decodeURIComponent(m[1].replace(/&amp;/g, "&")));
  const linkFor = (tag: string) => hrefs.find((h) => h.startsWith("/new?") && h.includes(`tags=${tag}&`))!;
  assert.ok(linkFor("عروسی_تالار") && !linkFor("عروسی_تالار").includes("irtAmount"), "a line without a ceiling prefills no amount");
  assert.ok(visible.includes("خارج از سقف"), "the over-spent category says so");
  assert.ok(visible.includes("بیشتر از برآورد"), "a line that cost more than planned shows the gap");
  assert.ok(linkFor("عروسی_لباس") && !linkFor("عروسی_لباس").includes("irtAmount"), "an over-spent line prefills no amount");
  assert.ok(visible.includes("۹۳ روز مانده"), "the countdown to the event");

  // Paid budget with 55M spent out of 60M ceiling is closed cleanly: shows تکمیل‌شده, hides مانده and صرفه‌جویی
  const paidBudgets = [
    {
      ...base,
      id: "b-paid",
      name: "خرید جاروبرقی",
      tag: "خرید_لوازم_خانگی",
      template: "appliances",
      periodStart: "2026-09-01",
      periodEnd: "2026-12-30",
      amountBase: "60000000",
      amountToman: "60000000",
      spentToman: "55000000",
      remainingToman: "5000000",
      spentBase: "55000000",
      remainingBase: "5000000",
      usage: 91.67,
      over: false,
      itemStatus: "paid",
      priority: "essential",
      items: [],
    },
  ];
  const paidHtml = renderToStaticMarkup(
    React.createElement(BudgetsView, { budgets: paidBudgets as any, today: "2026-09-28", initialScopeTab: "history" }),
  );
  const paidVisible = paidHtml.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  assert.ok(paidVisible.includes("تکمیل‌شده"), "paid budget shows completed status");
  assert.ok(paidVisible.includes("۵۵٬۰۰۰٬۰۰۰") && paidVisible.includes("۶۰٬۰۰۰٬۰۰۰"), "paid budget shows spent and ceiling");
  assert.ok(!paidVisible.includes("نزدیک به سقف"), "paid budget must not warn near ceiling");
  assert.ok(!paidVisible.includes("مانده ۵٬۰۰۰٬۰۰۰"), "paid budget must not show 5M as open remaining");
  assert.ok(paidVisible.includes("صرفه‌جویی"), "paid budget shows savings label in history");
  assert.ok(!paidVisible.includes("پرونده بسته شده"), "UI must never show پرونده بسته شده text");
});
