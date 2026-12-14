"use client";

import { useEffect, useState, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";

type Tab = "dashboard" | "chat" | "cash_loop" | "wealth_hub";

/** Four views of one page — dashboard, chat, cash loop planner, and Tavazon Wealth Hub — kept mounted so state survives a tab switch. */
export default function AssistantWorkspace({
  dashboard,
  chat,
  cashLoop,
  cashLoopTabTitle,
  wealthHub,
  wealthHubTabTitle,
  initialTab = "dashboard",
}: {
  dashboard: ReactNode;
  chat: ReactNode;
  cashLoop?: ReactNode;
  cashLoopTabTitle?: string;
  wealthHub?: ReactNode;
  wealthHubTabTitle?: string;
  initialTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState<Tab>(initialTab);

  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setTab(initialTab);
  }

  useEffect(() => {
    const onAsk = () => setTab("chat");
    const onOpenLoop = () => setTab("cash_loop");
    window.addEventListener("assistant:ask", onAsk);
    window.addEventListener("assistant:open-loop", onOpenLoop);
    return () => {
      window.removeEventListener("assistant:ask", onAsk);
      window.removeEventListener("assistant:open-loop", onOpenLoop);
    };
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === "chat") url.searchParams.set("tab", "chat");
    else if (tab === "cash_loop") url.searchParams.set("tab", "cash_loop");
    else if (tab === "wealth_hub") url.searchParams.set("tab", "wealth_hub");
    else url.searchParams.delete("tab");
    window.history.replaceState(null, "", url);
  }, [tab]);

  return (
    <div>
      <div className="ai-tabs" role="tablist" aria-label="دستیار هوشمند">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "dashboard"}
          className={tab === "dashboard" ? "is-on" : undefined}
          onClick={() => setTab("dashboard")}
        >
          <span className="ai-tab-icon" aria-hidden="true">
            <Icon name="overview" size={15} />
          </span>
          <span className="ai-tab-copy">
            <span className="ai-tab-title">داشبورد دستیار</span>
            <span className="ai-tab-sub">نمای کلی، هشدارها و بودجه</span>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "chat"}
          className={tab === "chat" ? "is-on" : undefined}
          onClick={() => setTab("chat")}
        >
          <span className="ai-tab-icon" aria-hidden="true">
            <Icon name="sparkle" size={15} />
          </span>
          <span className="ai-tab-copy">
            <span className="ai-tab-title">گفتگو با دستیار</span>
            <span className="ai-tab-sub">پرسش‌وپاسخ و تحلیل هوشمند</span>
          </span>
        </button>
        {cashLoop && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cash_loop"}
            className={tab === "cash_loop" ? "is-on" : undefined}
            onClick={() => setTab("cash_loop")}
          >
            <span className="ai-tab-icon" aria-hidden="true">
              <Icon name="swap" size={15} />
            </span>
            <span className="ai-tab-copy">
              <span className="ai-tab-title">{cashLoopTabTitle ?? "برنامه‌ریزی جریان نقدینگی"}</span>
              <span className="ai-tab-sub">تبدیل ارز، پرداخت قسط و پوشش همین ماه</span>
            </span>
          </button>
        )}
        {wealthHub && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "wealth_hub"}
            className={tab === "wealth_hub" ? "is-on" : undefined}
            onClick={() => setTab("wealth_hub")}
          >
            <span className="ai-tab-icon" aria-hidden="true">
              <Icon name="trend-up" size={15} />
            </span>
            <span className="ai-tab-copy">
              <span className="ai-tab-title">{wealthHubTabTitle ?? "میز کار ثروت"}</span>
              <span className="ai-tab-sub">تحلیل کلان، شبیه‌ساز، گزارش دوره‌ای و تصمیم‌ها</span>
            </span>
          </button>
        )}
      </div>
      <div role="tabpanel" hidden={tab !== "dashboard"}>
        {dashboard}
      </div>
      <div role="tabpanel" hidden={tab !== "chat"}>
        {chat}
      </div>
      {cashLoop && (
        <div role="tabpanel" hidden={tab !== "cash_loop"}>
          {cashLoop}
        </div>
      )}
      {wealthHub && (
        <div role="tabpanel" hidden={tab !== "wealth_hub"}>
          {wealthHub}
        </div>
      )}
    </div>
  );
}

/** Hands a question to the chat (and switches to it). */
export function AskButton({ question, label = "از دستیار بپرس", className }: { question: string; label?: string; className?: string }) {
  return (
    <button
      type="button"
      className={className ?? "btn btn-soft !min-h-8 shrink-0 !px-3 !py-1 text-[length:var(--fs-xs)]"}
      onClick={() => window.dispatchEvent(new CustomEvent("assistant:ask", { detail: question }))}
    >
      <Icon name="sparkle" size={13} /> {label}
    </button>
  );
}

/** Switches to the Cash Flow Planning tab. */
export function OpenLoopButton({ className, label = "برنامه‌ریزی جریان نقدینگی" }: { className?: string; label?: string }) {
  return (
    <button
      type="button"
      className={
        className ??
        "btn btn-soft ai-btn"
      }
      onClick={() => window.dispatchEvent(new CustomEvent("assistant:open-loop"))}
    >
      <Icon name="swap" size={14} /> {label}
    </button>
  );
}
