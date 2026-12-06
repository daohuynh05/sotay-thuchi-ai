"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  List,
  Search,
} from "lucide-react";
import { AmountText } from "@/components/ui/AmountText";
import { AppIcon } from "@/components/ui/IconPicker";
import { EmptyLedgerIllustration } from "@/components/illustrations/ThemeIllustrations";
import {
  formatShortDateVN,
  getFiscalMonthKeyForDate,
  getFiscalPeriodRange,
  parseMonthKey,
  shiftMonthKey,
  todayISO,
} from "@/lib/format";
import type {
  AppSettings,
  Category,
  Tag,
  Transaction,
  TravelEvent,
  Wallet,
} from "@/lib/types";

interface TransactionsViewProps {
  transactions: Transaction[];
  wallets: Wallet[];
  categories: Category[];
  tags: Tag[];
  events: TravelEvent[];
  settings: AppSettings;
  onEditTransaction: (tx: Transaction) => void;
}

export function TransactionsView({
  transactions,
  wallets,
  categories,
  tags,
  events,
  settings,
  onEditTransaction,
}: TransactionsViewProps) {
  const [monthKey, setMonthKey] = useState(() =>
    getFiscalMonthKeyForDate(todayISO(), settings.paydayOfMonth)
  );
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [search, setSearch] = useState("");
  const [walletFilter, setWalletFilter] = useState<string>("all");
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const eventMap = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);

  const range = useMemo(
    () => getFiscalPeriodRange(monthKey, settings.paydayOfMonth),
    [monthKey, settings.paydayOfMonth]
  );

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (viewMode === "calendar") {
          if (!tx.date.startsWith(monthKey)) return false;
        } else {
          if (tx.date < range.start || tx.date > range.end) return false;
        }
        if (walletFilter !== "all" && tx.walletId !== walletFilter && tx.toWalletId !== walletFilter) {
          return false;
        }
        if (selectedDayIso && tx.date !== selectedDayIso) return false;
        if (q) {
          const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name.toLowerCase() || "" : "";
          const noteMatch = tx.note.toLowerCase().includes(q);
          const tagMatch = tx.tagIds.some((tid) => tagMap.get(tid)?.name.toLowerCase().includes(q));
          if (!noteMatch && !catName.includes(q) && !tagMatch) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1));
  }, [transactions, monthKey, range, viewMode, walletFilter, selectedDayIso, search, catMap, tagMap]);

  const periodTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTx) {
      if (tx.excludeFromReport) continue;
      if (tx.type === "income") income += tx.amount;
      else if (tx.type === "expense") expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filteredTx]);

  // Group by date for List View
  const groupedByDate = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filteredTx) {
      const list = map.get(tx.date) || [];
      list.push(tx);
      map.set(tx.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [filteredTx]);

  // Calendar grid data for `monthKey`
  const calendarGrid = useMemo(() => {
    const { year, monthIndex0 } = parseMonthKey(monthKey);
    const firstWeekday = new Date(year, monthIndex0, 1).getDay(); // 0 = Sun
    const mondayOffset = (firstWeekday + 6) % 7; // Mon=0 .. Sun=6
    const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();

    const dayTotals = new Map<string, { income: number; expense: number }>();
    for (const tx of transactions) {
      if (tx.excludeFromReport || !tx.date.startsWith(monthKey)) continue;
      if (walletFilter !== "all" && tx.walletId !== walletFilter) continue;
      const entry = dayTotals.get(tx.date) || { income: 0, expense: 0 };
      if (tx.type === "income") entry.income += tx.amount;
      else if (tx.type === "expense") entry.expense += tx.amount;
      dayTotals.set(tx.date, entry);
    }

    const cells: ({ iso: string; day: number; income: number; expense: number } | null)[] = [];
    for (let i = 0; i < mondayOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${monthKey}-${String(d).padStart(2, "0")}`;
      const t = dayTotals.get(iso) || { income: 0, expense: 0 };
      cells.push({ iso, day: d, ...t });
    }
    return cells;
  }, [monthKey, transactions, walletFilter]);

  return (
    <div className="space-y-3.5 pb-6">
      {/* Header + View Mode Toggle */}
      <header className="flex items-center justify-between pt-1">
        <h1 className="text-lg font-extrabold tracking-tight">Sổ giao dịch</h1>
        <div className="flex gap-1 p-1 rounded-2xl border" style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}>
          <button
            type="button"
            onClick={() => {
              setViewMode("list");
              setSelectedDayIso(null);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold"
            style={{
              backgroundColor: viewMode === "list" ? "var(--theme-primary)" : "transparent",
              color: viewMode === "list" ? "var(--theme-on-primary)" : "var(--theme-muted)",
            }}
          >
            <List className="w-3.5 h-3.5" />
            Danh sách
          </button>
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold"
            style={{
              backgroundColor: viewMode === "calendar" ? "var(--theme-primary)" : "transparent",
              color: viewMode === "calendar" ? "var(--theme-on-primary)" : "var(--theme-muted)",
            }}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            Lịch
          </button>
        </div>
      </header>

      {/* Month Stepper + Summary Bar */}
      <div
        className="rounded-3xl p-3.5 border space-y-3"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setMonthKey((k) => shiftMonthKey(k, -1));
              setSelectedDayIso(null);
            }}
            aria-label="Kỳ trước"
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: "var(--theme-surface)" }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center">
            <div className="text-sm font-extrabold">
              {viewMode === "calendar" ? `Tháng ${monthKey.slice(5)}/${monthKey.slice(0, 4)}` : range.label}
            </div>
            {selectedDayIso ? (
              <button
                type="button"
                onClick={() => setSelectedDayIso(null)}
                className="text-[11px] font-bold"
                style={{ color: "var(--theme-primary)" }}
              >
                Đang lọc ngày {selectedDayIso.slice(8)}/{selectedDayIso.slice(5, 7)} (Bấm để xem cả tháng)
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => {
              setMonthKey((k) => shiftMonthKey(k, 1));
              setSelectedDayIso(null);
            }}
            aria-label="Kỳ sau"
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: "var(--theme-surface)" }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t" style={{ borderColor: "var(--theme-border)" }}>
          <div>
            <div className="text-[10px] font-semibold" style={{ color: "var(--theme-muted)" }}>Thu</div>
            <div className="text-xs font-extrabold" style={{ color: "var(--finance-income)" }}>
              <AmountText amount={periodTotals.income} privacyMode={settings.privacyMode} compact showSign />
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold" style={{ color: "var(--theme-muted)" }}>Chi</div>
            <div className="text-xs font-extrabold" style={{ color: "var(--finance-expense)" }}>
              <AmountText amount={-periodTotals.expense} privacyMode={settings.privacyMode} compact showSign />
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold" style={{ color: "var(--theme-muted)" }}>Còn lại</div>
            <div className="text-xs font-extrabold">
              <AmountText amount={periodTotals.net} privacyMode={settings.privacyMode} compact showSign />
            </div>
          </div>
        </div>
      </div>

      {/* Search + Wallet Filter Chips */}
      <div className="space-y-2">
        <div
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border"
          style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: "var(--theme-muted)" }} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm ghi chú, hạng mục, #tag..."
            className="flex-1 bg-transparent text-xs outline-none"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setWalletFilter("all")}
            className="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0"
            style={{
              backgroundColor: walletFilter === "all" ? "var(--theme-primary)" : "var(--theme-card)",
              color: walletFilter === "all" ? "var(--theme-on-primary)" : "var(--theme-muted)",
            }}
          >
            Tất cả ví
          </button>
          {wallets.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => setWalletFilter(w.id)}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0"
              style={{
                backgroundColor: walletFilter === w.id ? "var(--theme-primary)" : "var(--theme-card)",
                color: walletFilter === w.id ? "var(--theme-on-primary)" : "var(--theme-muted)",
              }}
            >
              {w.name}
            </button>
          ))}
        </div>
      </div>

      {/* Calendar View (Money Manager inspired) */}
      {viewMode === "calendar" ? (
        <div
          className="rounded-3xl p-3 border"
          style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
        >
          <div className="grid grid-cols-7 text-center text-[10px] font-bold mb-1.5" style={{ color: "var(--theme-muted)" }}>
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarGrid.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} />;
              const isSelected = selectedDayIso === cell.iso;
              const isToday = cell.iso === todayISO();
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDayIso((prev) => (prev === cell.iso ? null : cell.iso))}
                  className="min-h-[54px] p-1 rounded-xl flex flex-col items-center justify-between border text-center transition-all"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--theme-soft)"
                      : isToday
                        ? "var(--theme-surface)"
                        : "transparent",
                    borderColor: isSelected
                      ? "var(--theme-primary)"
                      : isToday
                        ? "var(--theme-border)"
                        : "transparent",
                  }}
                >
                  <span className="text-[11px] font-bold tabular-nums">{cell.day}</span>
                  <div className="w-full space-y-0.5 leading-none">
                    {cell.income > 0 ? (
                      <div className="text-[8px] font-bold truncate" style={{ color: "var(--finance-income)" }}>
                        +<AmountText amount={cell.income} privacyMode={settings.privacyMode} compact />
                      </div>
                    ) : null}
                    {cell.expense > 0 ? (
                      <div className="text-[8px] font-bold truncate" style={{ color: "var(--finance-expense)" }}>
                        -<AmountText amount={cell.expense} privacyMode={settings.privacyMode} compact />
                      </div>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Daily Grouped Transaction List */}
      {groupedByDate.length === 0 ? (
        <div
          className="rounded-3xl p-8 border flex flex-col items-center text-center"
          style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
        >
          <EmptyLedgerIllustration className="w-40 h-32" />
          <div className="text-sm font-bold mt-2">Không có giao dịch nào</div>
          <p className="text-xs mt-1" style={{ color: "var(--theme-muted)" }}>
            Thử đổi kỳ tháng hoặc bấm nút (+) để ghi chép giao dịch mới.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByDate.map(([dateIso, items]) => {
            const dayNet = items.reduce((acc, tx) => {
              if (tx.excludeFromReport) return acc;
              if (tx.type === "income") return acc + tx.amount;
              if (tx.type === "expense") return acc - tx.amount;
              return acc;
            }, 0);

            return (
              <div
                key={dateIso}
                className="rounded-3xl p-3.5 border space-y-2"
                style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
              >
                <div className="flex items-center justify-between px-1 pb-1 border-b" style={{ borderColor: "var(--theme-border)" }}>
                  <span className="text-xs font-extrabold">{formatShortDateVN(dateIso)}</span>
                  <span
                    className="text-xs font-bold"
                    style={{
                      color: dayNet >= 0 ? "var(--finance-income)" : "var(--finance-expense)",
                    }}
                  >
                    <AmountText amount={dayNet} privacyMode={settings.privacyMode} compact showSign />
                  </span>
                </div>

                {items.map((tx) => {
                  const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                  const wallet = walletMap.get(tx.walletId);
                  const toWallet = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
                  const ev = tx.eventId ? eventMap.get(tx.eventId) : undefined;
                  const isIncome = tx.type === "income";
                  const isTransfer = tx.type === "transfer";

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      className="w-full flex items-center justify-between gap-2.5 p-2 rounded-2xl text-left transition-colors hover:opacity-90"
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
                          <AppIcon
                            name={isTransfer ? "ArrowLeftRight" : cat?.icon || "Tag"}
                            className="w-4 h-4"
                          />
                        </span>

                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">
                            {tx.note ||
                              cat?.name ||
                              (isTransfer ? `${wallet?.name} → ${toWallet?.name}` : "Giao dịch")}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[10px]" style={{ color: "var(--theme-muted)" }}>
                            <span>{wallet?.name}</span>
                            {isTransfer && toWallet ? <span>→ {toWallet.name}</span> : null}
                            {tx.splits?.length ? (
                              <span
                                className="px-1.5 py-0.5 rounded font-semibold"
                                style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
                              >
                                Tách {tx.splits.length} mục
                              </span>
                            ) : null}
                            {ev ? (
                              <span className="px-1.5 py-0.5 rounded font-semibold" style={{ backgroundColor: "var(--theme-card)" }}>
                                ✈ {ev.name}
                              </span>
                            ) : null}
                            {tx.tagIds.map((tid) => {
                              const t = tagMap.get(tid);
                              return t ? (
                                <span key={tid} style={{ color: t.color }}>
                                  #{t.name}
                                </span>
                              ) : null;
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className="text-xs font-extrabold"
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
                        {tx.originalAmount && tx.originalCurrency ? (
                          <div className="text-[10px]" style={{ color: "var(--theme-muted)" }}>
                            ({tx.originalAmount} {tx.originalCurrency})
                          </div>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
