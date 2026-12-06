"use client";

import React, { useMemo } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bot,
  Camera,
  ChevronRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Plane,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from "lucide-react";
import { AmountText } from "@/components/ui/AmountText";
import { AppIcon } from "@/components/ui/IconPicker";
import {
  DualChartIllustration,
  EmptyLedgerIllustration,
  TravelModeIllustration,
} from "@/components/illustrations/ThemeIllustrations";
import { addTransaction, markBillPaid, updateSettings } from "@/lib/db";
import {
  formatShortDateVN,
  getFiscalMonthKeyForDate,
  getFiscalPeriodRange,
  nowTimeHHmm,
  shiftMonthKey,
  todayISO,
} from "@/lib/format";
import type {
  AppSettings,
  Bill,
  Budget,
  Category,
  HomeWidgetId,
  QuickTemplate,
  Transaction,
  TravelEvent,
  Wallet,
} from "@/lib/types";

interface HomeViewProps {
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  bills: Bill[];
  events: TravelEvent[];
  quickTemplates: QuickTemplate[];
  settings: AppSettings;
  onOpenAiEntry: (mode: "chat" | "scan" | "file") => void;
  onOpenAiAdvisor: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onNavigateTab: (tab: "transactions" | "analytics" | "budgets" | "settings") => void;
  onToast: (msg: string) => void;
}

export function HomeView({
  wallets,
  categories,
  transactions,
  budgets,
  bills,
  events,
  quickTemplates,
  settings,
  onOpenAiEntry,
  onOpenAiAdvisor,
  onEditTransaction,
  onNavigateTab,
  onToast,
}: HomeViewProps) {
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  const totalBalance = useMemo(
    () =>
      wallets
        .filter((w) => !w.excludeFromTotal && !w.archived)
        .reduce((acc, w) => acc + w.balance, 0),
    [wallets]
  );

  const today = todayISO();
  const currentFiscalKey = getFiscalMonthKeyForDate(today, settings.paydayOfMonth);
  const currRange = useMemo(
    () => getFiscalPeriodRange(currentFiscalKey, settings.paydayOfMonth),
    [currentFiscalKey, settings.paydayOfMonth]
  );
  const prevRange = useMemo(
    () => getFiscalPeriodRange(shiftMonthKey(currentFiscalKey, -1), settings.paydayOfMonth),
    [currentFiscalKey, settings.paydayOfMonth]
  );

  const fiscalStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (tx.excludeFromReport || tx.date < currRange.start || tx.date > currRange.end) continue;
      if (tx.type === "income") income += tx.amount;
      else if (tx.type === "expense") expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [transactions, currRange]);

  const budgetCards = useMemo(() => {
    return budgets.slice(0, 3).map((b) => {
      let currSpent = 0;
      let prevSpent = 0;
      for (const tx of transactions) {
        if (tx.excludeFromReport || tx.type !== "expense") continue;
        const matchesCat = (cid?: string) =>
          b.categoryIds.length === 0 || (cid ? b.categoryIds.includes(cid) : false);
        let amount = 0;
        if (tx.splits?.length) {
          for (const sp of tx.splits) if (matchesCat(sp.categoryId)) amount += sp.amount;
        } else if (matchesCat(tx.categoryId)) {
          amount = tx.amount;
        }
        if (amount === 0) continue;
        if (tx.date >= currRange.start && tx.date <= currRange.end) currSpent += amount;
        else if (tx.date >= prevRange.start && tx.date <= prevRange.end) prevSpent += amount;
      }
      const rolloverDelta = b.rollover ? b.amount - prevSpent : 0;
      const effectiveLimit = Math.max(0, b.amount + rolloverDelta);
      const percent = effectiveLimit > 0 ? Math.round((currSpent / effectiveLimit) * 100) : 0;
      return { budget: b, spent: currSpent, effectiveLimit, percent, rolloverDelta };
    });
  }, [budgets, transactions, currRange, prevRange]);

  const upcomingBills = useMemo(() => {
    const curMonth = today.slice(0, 7);
    return bills
      .filter((b) => b.active && !b.paidMonths.includes(curMonth))
      .sort((a, b) => (a.nextDueDate > b.nextDueDate ? 1 : -1))
      .slice(0, 3);
  }, [bills, today]);

  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1))
        .slice(0, 6),
    [transactions]
  );

  const activeTravelEvent = useMemo(
    () => events.find((e) => e.id === settings.activeTravelEventId && e.isActive) || null,
    [events, settings.activeTravelEventId]
  );

  // Mini Calendar daily totals for current calendar month
  const miniCalDays = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
    const map = new Map<number, number>();
    let maxDayExp = 1;
    for (const tx of transactions) {
      if (tx.type !== "expense" || tx.excludeFromReport || !tx.date.startsWith(prefix)) continue;
      const dayNum = Number(tx.date.slice(8, 10));
      const next = (map.get(dayNum) || 0) + tx.amount;
      map.set(dayNum, next);
      if (next > maxDayExp) maxDayExp = next;
    }
    return {
      days: Array.from({ length: daysInMonth }, (_, i) => ({
        day: i + 1,
        expense: map.get(i + 1) || 0,
      })),
      maxDayExp,
    };
  }, [transactions]);

  const handleQuickTemplateTap = async (tpl: QuickTemplate) => {
    const targetWallet = walletMap.has(tpl.walletId) ? tpl.walletId : wallets[0]?.id;
    if (!targetWallet) return;
    await addTransaction({
      type: tpl.type,
      amount: tpl.amount,
      walletId: targetWallet,
      categoryId: tpl.categoryId,
      tagIds: tpl.tagIds,
      note: tpl.note || tpl.name,
      date: todayISO(),
      time: nowTimeHHmm(),
      eventId: activeTravelEvent?.id,
      source: "manual",
    });
    onToast(`Đã ghi nhanh: ${tpl.name}`);
  };

  const renderWidget = (id: HomeWidgetId) => {
    switch (id) {
      case "balance":
        return (
          <section
            key="balance"
            className="rounded-3xl p-5 shadow-sm relative overflow-hidden"
            style={{
              background: "linear-gradient(135deg, var(--theme-primary), var(--theme-accent))",
              color: "var(--theme-on-primary)",
            }}
          >
            {/* Decorative soft circles */}
            <div
              className="absolute -right-8 -top-8 w-36 h-36 rounded-full opacity-20 pointer-events-none"
              style={{ backgroundColor: "#ffffff" }}
            />
            <div className="relative z-10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold opacity-90">Tổng số dư khả dụng</span>
                <button
                  type="button"
                  onClick={() => void updateSettings({ privacyMode: !settings.privacyMode })}
                  aria-label={settings.privacyMode ? "Hiện số dư" : "Ẩn số dư"}
                  className="p-1.5 rounded-full bg-white/15 backdrop-blur-sm transition-colors hover:bg-white/25"
                >
                  {settings.privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="text-3xl font-extrabold mt-1 tracking-tight">
                <AmountText amount={totalBalance} privacyMode={settings.privacyMode} />
              </div>

              {/* Wallet strip */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar mt-4 pb-0.5">
                {wallets
                  .filter((w) => !w.archived)
                  .map((w) => (
                    <div
                      key={w.id}
                      className="px-3 py-2 rounded-2xl bg-white/15 backdrop-blur-sm shrink-0 min-w-[116px]"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] opacity-90">
                        <AppIcon name={w.icon} className="w-3 h-3" />
                        <span className="truncate max-w-[90px]">{w.name}</span>
                      </div>
                      <div className="text-xs font-bold mt-0.5">
                        <AmountText amount={w.balance} privacyMode={settings.privacyMode} compact />
                      </div>
                    </div>
                  ))}
              </div>

              {/* Quick AI Action Bar */}
              <div className="grid grid-cols-4 gap-1.5 mt-4 pt-3 border-t border-white/20">
                <button
                  type="button"
                  onClick={() => onOpenAiEntry("chat")}
                  className="flex items-center justify-center gap-1 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-[11px] font-bold transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAiEntry("scan")}
                  className="flex items-center justify-center gap-1 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-[11px] font-bold transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  Ảnh
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAiEntry("file")}
                  className="flex items-center justify-center gap-1 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-[11px] font-bold transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={onOpenAiAdvisor}
                  className="flex items-center justify-center gap-1 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-[11px] font-bold transition-colors"
                >
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  Hỏi AI
                </button>
              </div>
            </div>
          </section>
        );

      case "quickTemplates":
        if (quickTemplates.length === 0) return null;
        return (
          <section key="quickTemplates" className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--theme-muted)" }}>
                <Zap className="w-3.5 h-3.5" style={{ color: "var(--theme-primary)" }} />
                Ghi nhanh 1 chạm
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab("settings")}
                className="text-[11px] font-semibold"
                style={{ color: "var(--theme-primary)" }}
              >
                Tùy chỉnh
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {quickTemplates
                .sort((a, b) => a.order - b.order)
                .map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => void handleQuickTemplateTap(tpl)}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-2xl border shrink-0 transition-transform active:scale-95"
                    style={{
                      backgroundColor: "var(--theme-card)",
                      borderColor: "var(--theme-border)",
                    }}
                  >
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center"
                      style={{
                        backgroundColor: "var(--theme-soft)",
                        color: "var(--theme-primary-strong)",
                      }}
                    >
                      <AppIcon name={tpl.icon} className="w-4 h-4" />
                    </span>
                    <div className="text-left">
                      <div className="text-xs font-bold leading-tight">{tpl.name}</div>
                      <div className="text-[11px] font-semibold" style={{ color: "var(--theme-muted)" }}>
                        <AmountText amount={tpl.amount} privacyMode={settings.privacyMode} compact />
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </section>
        );

      case "fiscalSummary":
        return (
          <section
            key="fiscalSummary"
            className="rounded-3xl p-4 border space-y-3"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">{currRange.label}</h2>
                <p className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                  Chu kỳ từ ngày {settings.paydayOfMonth} hàng tháng
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("analytics")}
                className="flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-xl"
                style={{
                  backgroundColor: "var(--theme-soft)",
                  color: "var(--theme-primary-strong)",
                }}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                So nhiều tháng
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl" style={{ backgroundColor: "var(--finance-income-soft)" }}>
                <div
                  className="flex items-center gap-1 text-[11px] font-bold"
                  style={{ color: "var(--finance-income)" }}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  Tổng Thu
                </div>
                <div className="text-base font-extrabold mt-1" style={{ color: "var(--finance-income)" }}>
                  <AmountText amount={fiscalStats.income} privacyMode={settings.privacyMode} showSign />
                </div>
              </div>

              <div className="p-3 rounded-2xl" style={{ backgroundColor: "var(--finance-expense-soft)" }}>
                <div
                  className="flex items-center gap-1 text-[11px] font-bold"
                  style={{ color: "var(--finance-expense)" }}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Tổng Chi
                </div>
                <div className="text-base font-extrabold mt-1" style={{ color: "var(--finance-expense)" }}>
                  <AmountText amount={-fiscalStats.expense} privacyMode={settings.privacyMode} showSign />
                </div>
              </div>
            </div>

            {/* Dual Multi-month promo banner with theme illustration */}
            <button
              type="button"
              onClick={() => onNavigateTab("analytics")}
              className="w-full p-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors"
              style={{ backgroundColor: "var(--theme-surface)" }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <DualChartIllustration className="w-12 h-10 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    Dòng tiền ròng:{" "}
                    <span
                      style={{
                        color:
                          fiscalStats.net >= 0
                            ? "var(--finance-income)"
                            : "var(--finance-expense)",
                      }}
                    >
                      <AmountText amount={fiscalStats.net} privacyMode={settings.privacyMode} showSign />
                    </span>
                  </div>
                  <div className="text-[11px] truncate" style={{ color: "var(--theme-muted)" }}>
                    Chạm để chọn nhiều tháng xem biểu đồ kép Thu – Chi
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "var(--theme-muted)" }} />
            </button>
          </section>
        );

      case "budgets":
        if (budgetCards.length === 0) return null;
        return (
          <section
            key="budgets"
            className="rounded-3xl p-4 border space-y-3"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Tiến độ Ngân sách</h2>
              <button
                type="button"
                onClick={() => onNavigateTab("budgets")}
                className="text-xs font-bold"
                style={{ color: "var(--theme-primary)" }}
              >
                Xem tất cả
              </button>
            </div>

            <div className="space-y-3">
              {budgetCards.map(({ budget, spent, effectiveLimit, percent }) => {
                const isOver = percent >= 100;
                const isWarn = percent >= budget.alertThreshold && !isOver;
                const barColor = isOver
                  ? "var(--finance-expense)"
                  : isWarn
                    ? "var(--finance-warning)"
                    : "var(--theme-primary)";

                return (
                  <div key={budget.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold flex items-center gap-1.5">
                        {budget.name}
                        {budget.rollover ? (
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold"
                            style={{
                              backgroundColor: "var(--theme-soft)",
                              color: "var(--theme-primary-strong)",
                            }}
                          >
                            Rollover
                          </span>
                        ) : null}
                      </span>
                      <span className="tabular-nums font-bold" style={{ color: barColor }}>
                        {percent}%
                      </span>
                    </div>
                    <div
                      className="h-2 rounded-full overflow-hidden"
                      style={{ backgroundColor: "var(--theme-surface)" }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, percent)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px]" style={{ color: "var(--theme-muted)" }}>
                      <span>
                        Đã chi: <AmountText amount={spent} privacyMode={settings.privacyMode} compact />
                      </span>
                      <span>
                        Hạn mức: <AmountText amount={effectiveLimit} privacyMode={settings.privacyMode} compact />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );

      case "upcomingBills":
        if (upcomingBills.length === 0) return null;
        return (
          <section
            key="upcomingBills"
            className="rounded-3xl p-4 border space-y-2.5"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Hóa đơn sắp tới hạn</h2>
              <button
                type="button"
                onClick={() => onNavigateTab("budgets")}
                className="text-xs font-bold"
                style={{ color: "var(--theme-primary)" }}
              >
                Quản lý
              </button>
            </div>
            {upcomingBills.map((bill) => (
              <div
                key={bill.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-2xl"
                style={{ backgroundColor: "var(--theme-surface)" }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{bill.name}</div>
                  <div className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                    Hạn: {bill.nextDueDate} • Dự kiến{" "}
                    <AmountText amount={bill.estimatedAmount} privacyMode={settings.privacyMode} compact />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await markBillPaid(bill, bill.estimatedAmount);
                    onToast(`Đã thanh toán hóa đơn: ${bill.name}`);
                  }}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0"
                  style={{
                    backgroundColor: "var(--theme-primary)",
                    color: "var(--theme-on-primary)",
                  }}
                >
                  Trả ngay
                </button>
              </div>
            ))}
          </section>
        );

      case "miniCalendar":
        return (
          <section
            key="miniCalendar"
            className="rounded-3xl p-4 border space-y-2.5"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Bản đồ nhiệt chi tiêu tháng này</h2>
              <button
                type="button"
                onClick={() => onNavigateTab("transactions")}
                className="text-xs font-bold"
                style={{ color: "var(--theme-primary)" }}
              >
                Mở Lịch
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {miniCalDays.days.map(({ day, expense }) => {
                const intensity = expense > 0 ? Math.max(0.22, expense / miniCalDays.maxDayExp) : 0;
                return (
                  <div
                    key={day}
                    className="aspect-square rounded-lg flex items-center justify-center text-[10px] font-bold tabular-nums"
                    style={{
                      backgroundColor:
                        expense > 0 ? "var(--theme-primary)" : "var(--theme-surface)",
                      opacity: expense > 0 ? intensity : 1,
                      color: expense > 0 ? "var(--theme-on-primary)" : "var(--theme-muted)",
                    }}
                  >
                    {day}
                  </div>
                );
              })}
            </div>
          </section>
        );

      case "recentTransactions":
        return (
          <section
            key="recentTransactions"
            className="rounded-3xl p-4 border space-y-3"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Giao dịch gần đây</h2>
              <button
                type="button"
                onClick={() => onNavigateTab("transactions")}
                className="text-xs font-bold"
                style={{ color: "var(--theme-primary)" }}
              >
                Xem sổ
              </button>
            </div>

            {recentTransactions.length === 0 ? (
              <div className="flex flex-col items-center text-center py-4">
                <EmptyLedgerIllustration className="w-36 h-28" />
                <p className="text-xs font-semibold mt-1">Chưa có giao dịch nào</p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
                  Bấm nút (+) ở giữa hoặc dùng AI Nhập để ghi khoản đầu tiên!
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentTransactions.map((tx) => {
                  const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                  const wallet = walletMap.get(tx.walletId);
                  const isIncome = tx.type === "income";
                  const isTransfer = tx.type === "transfer";
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl text-left transition-colors hover:opacity-90"
                      style={{ backgroundColor: "var(--theme-surface)" }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: isTransfer
                              ? "var(--finance-transfer-soft)"
                              : cat
                                ? `${cat.color}20`
                                : "var(--theme-soft)",
                            color: isTransfer
                              ? "var(--finance-transfer)"
                              : cat?.color || "var(--theme-primary)",
                          }}
                        >
                          <AppIcon name={isTransfer ? "ArrowLeftRight" : cat?.icon || "Tag"} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">
                            {tx.note || cat?.name || (isTransfer ? "Chuyển khoản nội bộ" : "Giao dịch")}
                          </div>
                          <div className="text-[11px] truncate" style={{ color: "var(--theme-muted)" }}>
                            {formatShortDateVN(tx.date)} • {wallet?.name || ""}
                            {tx.splits?.length ? ` • Tách ${tx.splits.length} mục` : ""}
                          </div>
                        </div>
                      </div>
                      <div
                        className="text-xs font-extrabold shrink-0"
                        style={{
                          color: isIncome
                            ? "var(--finance-income)"
                            : isTransfer
                              ? "var(--finance-transfer)"
                              : "var(--finance-expense)",
                        }}
                      >
                        <AmountText
                          amount={isIncome ? tx.amount : isTransfer ? tx.amount : -tx.amount}
                          privacyMode={settings.privacyMode}
                          showSign={!isTransfer}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Top Greeting Header */}
      <header className="flex items-center justify-between pt-1">
        <div>
          <p className="text-xs font-medium" style={{ color: "var(--theme-muted)" }}>
            Xin chào, {settings.userName}
          </p>
          <h1 className="text-lg font-extrabold tracking-tight">Tổng quan tài chính</h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab("settings")}
          aria-label="Tùy biến giao diện & widgets"
          className="flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-xs font-bold"
          style={{
            backgroundColor: "var(--theme-card)",
            borderColor: "var(--theme-border)",
          }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: "var(--theme-primary)" }} />
          Tùy biến
        </button>
      </header>

      {/* Active Travel Mode Banner */}
      {activeTravelEvent ? (
        <div
          className="rounded-3xl p-3.5 border flex items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--theme-soft)",
            borderColor: "var(--theme-primary)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <TravelModeIllustration className="w-14 h-12 shrink-0" />
            <div className="min-w-0">
              <div
                className="text-xs font-extrabold flex items-center gap-1 truncate"
                style={{ color: "var(--theme-primary-strong)" }}
              >
                <Plane className="w-3.5 h-3.5 shrink-0" />
                Chế độ Du lịch: {activeTravelEvent.name}
              </div>
              <div className="text-[11px]" style={{ color: "var(--theme-ink)" }}>
                Tự gắn sự kiện • Tiền tệ {activeTravelEvent.currency} (1 ={" "}
                {activeTravelEvent.exchangeRateToBase.toLocaleString("vi-VN")}₫)
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("budgets")}
            className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl shrink-0"
            style={{ backgroundColor: "var(--theme-card)", color: "var(--theme-ink)" }}
          >
            Quản lý
          </button>
        </div>
      ) : null}

      {/* Customizable Ordered Widgets */}
      {settings.homeWidgets.filter((w) => w.enabled).map((w) => renderWidget(w.id))}
    </div>
  );
}
