"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BarChart3,
  BookOpen,
  Camera,
  FileSpreadsheet,
  Home,
  PenLine,
  Plus,
  Sparkles,
  Target,
} from "lucide-react";
import { db, ensureInitialized, runDueRecurringRules } from "@/lib/db";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import { ThemeProvider } from "@/components/ThemeProvider";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { HomeView } from "@/components/home/HomeView";
import { TransactionsView } from "@/components/transactions/TransactionsView";
import { AnalyticsView } from "@/components/analytics/AnalyticsView";
import { BudgetsView } from "@/components/budgets/BudgetsView";
import { SettingsView } from "@/components/settings/SettingsView";
import { TransactionSheet } from "@/components/transactions/TransactionSheet";
import { AiQuickEntrySheet, type AiEntryMode } from "@/components/ai/AiQuickEntrySheet";
import { AiAdvisorSheet } from "@/components/ai/AiAdvisorSheet";
import type { Transaction } from "@/lib/types";

type ActiveTab = "home" | "transactions" | "analytics" | "budgets" | "settings";

function MainAppContent() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("home");
  const [txSheetOpen, setTxSheetOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [aiQuickOpen, setAiQuickOpen] = useState(false);
  const [aiQuickMode, setAiQuickMode] = useState<AiEntryMode>("chat");
  const [aiAdvisorOpen, setAiAdvisorOpen] = useState(false);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await ensureInitialized();
      const autoCount = await runDueRecurringRules();
      if (mounted) {
        setReady(true);
        if (autoCount > 0) {
          showToast(`Đã tự động ghi ${autoCount} giao dịch định kỳ đến hạn!`);
        }
      }
    })();

    // Register lightweight offline Service Worker for PWA
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    return () => {
      mounted = false;
    };
  }, [showToast]);

  const settings = useLiveQuery(() => db.settings.get("singleton"), []) ?? DEFAULT_SETTINGS;
  const wallets = useLiveQuery(() => db.wallets.orderBy("order").toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.orderBy("order").toArray(), []) ?? [];
  const tags = useLiveQuery(() => db.tags.toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];
  const recurringRules = useLiveQuery(() => db.recurringRules.toArray(), []) ?? [];
  const bills = useLiveQuery(() => db.bills.toArray(), []) ?? [];
  const events = useLiveQuery(() => db.events.toArray(), []) ?? [];
  const quickTemplates = useLiveQuery(() => db.quickTemplates.orderBy("order").toArray(), []) ?? [];

  if (!ready) {
    return (
      <div
        className="min-h-dvh flex flex-col items-center justify-center gap-3"
        style={{ backgroundColor: "var(--theme-bg)", color: "var(--theme-ink)" }}
      >
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center text-xl font-extrabold shadow-sm animate-pulse"
          style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
        >
          ₫
        </div>
        <div className="text-xs font-semibold" style={{ color: "var(--theme-muted)" }}>
          Đang mở Sổ Tay Thu Chi AI...
        </div>
      </div>
    );
  }

  if (!settings.onboardingCompleted) {
    return <OnboardingFlow onCompleted={() => setActiveTab("home")} />;
  }

  const handlePrimaryFabClick = () => {
    setFabMenuOpen(false);
    if (settings.defaultAddAction === "ai-chat") {
      setAiQuickMode("chat");
      setAiQuickOpen(true);
    } else if (settings.defaultAddAction === "ai-scan") {
      setAiQuickMode("scan");
      setAiQuickOpen(true);
    } else {
      setEditingTx(null);
      setTxSheetOpen(true);
    }
  };

  return (
    <div
      className="min-h-dvh flex justify-center"
      style={{ backgroundColor: "var(--theme-bg)", color: "var(--theme-ink)" }}
    >
      {/* Mobile-first App Frame (edge-to-edge on phone, centered clean phone container on desktop) */}
      <div className="w-full max-w-md min-h-dvh flex flex-col relative">
        {/* Scrollable Content */}
        <main className="flex-1 px-4 pt-safe pb-24">
          {activeTab === "home" ? (
            <HomeView
              wallets={wallets}
              categories={categories}
              transactions={transactions}
              budgets={budgets}
              bills={bills}
              events={events}
              quickTemplates={quickTemplates}
              settings={settings}
              onOpenAiEntry={(mode) => {
                setAiQuickMode(mode);
                setAiQuickOpen(true);
              }}
              onOpenAiAdvisor={() => setAiAdvisorOpen(true)}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setTxSheetOpen(true);
              }}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onToast={showToast}
            />
          ) : null}

          {activeTab === "transactions" ? (
            <TransactionsView
              transactions={transactions}
              wallets={wallets}
              categories={categories}
              tags={tags}
              events={events}
              settings={settings}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setTxSheetOpen(true);
              }}
            />
          ) : null}

          {activeTab === "analytics" ? (
            <AnalyticsView
              transactions={transactions}
              categories={categories}
              tags={tags}
              settings={settings}
              onOpenAiAdvisor={() => setAiAdvisorOpen(true)}
              onToast={showToast}
            />
          ) : null}

          {activeTab === "budgets" ? (
            <BudgetsView
              budgets={budgets}
              recurringRules={recurringRules}
              bills={bills}
              events={events}
              transactions={transactions}
              categories={categories}
              wallets={wallets}
              settings={settings}
              onToast={showToast}
            />
          ) : null}

          {activeTab === "settings" ? (
            <SettingsView
              wallets={wallets}
              categories={categories}
              transactions={transactions}
              quickTemplates={quickTemplates}
              settings={settings}
              onBack={() => setActiveTab("home")}
              onToast={showToast}
            />
          ) : null}
        </main>

        {/* Floating Toast Notification */}
        {toast ? (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl text-xs font-bold shadow-lg max-w-[90vw] text-center"
            style={{
              backgroundColor: "var(--theme-ink)",
              color: "var(--theme-card)",
            }}
          >
            {toast}
          </div>
        ) : null}

        {/* Quick Multi-mode FAB Popover (Manual / AI Chat / AI Scan) */}
        {fabMenuOpen ? (
          <div
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 p-2 rounded-2xl shadow-xl border"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <button
              type="button"
              onClick={() => {
                setFabMenuOpen(false);
                setEditingTx(null);
                setTxSheetOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--theme-surface)" }}
            >
              <PenLine className="w-3.5 h-3.5" style={{ color: "var(--theme-primary)" }} />
              Nhập tay
            </button>
            <button
              type="button"
              onClick={() => {
                setFabMenuOpen(false);
                setAiQuickMode("chat");
                setAiQuickOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Chat
            </button>
            <button
              type="button"
              onClick={() => {
                setFabMenuOpen(false);
                setAiQuickMode("scan");
                setAiQuickOpen(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--theme-surface)" }}
            >
              <Camera className="w-3.5 h-3.5" style={{ color: "var(--theme-primary)" }} />
              Ảnh
            </button>
            <button
              type="button"
              onClick={() => {
                setFabMenuOpen(false);
                setAiQuickMode("file");
                setAiQuickOpen(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--theme-surface)" }}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: "var(--theme-primary)" }} />
              CSV
            </button>
          </div>
        ) : null}

        {/* Fixed 5-Slot Mobile Bottom Navigation */}
        <nav
          aria-label="Điều hướng chính"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 border-t backdrop-blur-md pb-safe"
          style={{
            backgroundColor: "color-mix(in srgb, var(--theme-card) 92%, transparent)",
            borderColor: "var(--theme-border)",
          }}
        >
          <div className="grid grid-cols-5 items-center h-16 px-2">
            <NavTabButton
              active={activeTab === "home"}
              onClick={() => {
                setFabMenuOpen(false);
                setActiveTab("home");
              }}
              icon={<Home className="w-5 h-5" />}
              label="Tổng quan"
            />
            <NavTabButton
              active={activeTab === "transactions"}
              onClick={() => {
                setFabMenuOpen(false);
                setActiveTab("transactions");
              }}
              icon={<BookOpen className="w-5 h-5" />}
              label="Sổ"
            />

            {/* Elevated Center (+) Button — tap for default action, context menu on right-click or double-action badge */}
            <div className="flex flex-col items-center justify-center relative -mt-5">
              <button
                type="button"
                onClick={handlePrimaryFabClick}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setFabMenuOpen((v) => !v);
                }}
                aria-label="Thêm giao dịch mới"
                className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg transition-transform active:scale-90"
                style={{
                  background: "linear-gradient(135deg, var(--theme-primary), var(--theme-accent))",
                  color: "var(--theme-on-primary)",
                }}
              >
                <Plus className="w-7 h-7 stroke-[2.5]" />
              </button>
              <button
                type="button"
                onClick={() => setFabMenuOpen((v) => !v)}
                className="text-[9px] font-bold mt-1 px-1.5 rounded"
                style={{ color: "var(--theme-primary-strong)" }}
              >
                {fabMenuOpen ? "Đóng" : "AI / Tay ▾"}
              </button>
            </div>

            <NavTabButton
              active={activeTab === "analytics"}
              onClick={() => {
                setFabMenuOpen(false);
                setActiveTab("analytics");
              }}
              icon={<BarChart3 className="w-5 h-5" />}
              label="Phân tích"
            />
            <NavTabButton
              active={activeTab === "budgets"}
              onClick={() => {
                setFabMenuOpen(false);
                setActiveTab("budgets");
              }}
              icon={<Target className="w-5 h-5" />}
              label="Kế hoạch"
            />
          </div>
        </nav>

        {/* Bottom Sheets */}
        <TransactionSheet
          open={txSheetOpen}
          onClose={() => {
            setTxSheetOpen(false);
            setEditingTx(null);
          }}
          editingTx={editingTx}
          wallets={wallets}
          categories={categories}
          tags={tags}
          events={events}
          settings={settings}
          onSaved={showToast}
        />

        <AiQuickEntrySheet
          open={aiQuickOpen}
          initialMode={aiQuickMode}
          onClose={() => setAiQuickOpen(false)}
          wallets={wallets}
          categories={categories}
          onSaved={showToast}
        />

        <AiAdvisorSheet
          open={aiAdvisorOpen}
          onClose={() => setAiAdvisorOpen(false)}
          wallets={wallets}
          categories={categories}
          transactions={transactions}
          budgets={budgets}
          settings={settings}
        />
      </div>
    </div>
  );
}

function NavTabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-0.5 py-1 transition-colors"
      style={{
        color: active ? "var(--theme-primary)" : "var(--theme-muted)",
      }}
    >
      {icon}
      <span className="text-[10px] font-bold">{label}</span>
    </button>
  );
}

export function AppShell() {
  return (
    <ThemeProvider>
      <MainAppContent />
    </ThemeProvider>
  );
}
