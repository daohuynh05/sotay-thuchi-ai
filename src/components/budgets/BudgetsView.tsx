"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Plane,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { AmountText } from "@/components/ui/AmountText";
import { BottomSheet } from "@/components/ui/BottomSheet";
import {
  BudgetTargetIllustration,
  TravelModeIllustration,
} from "@/components/illustrations/ThemeIllustrations";
import { db, markBillPaid, runDueRecurringRules, updateSettings } from "@/lib/db";
import { CURRENCY_META } from "@/lib/themes";
import {
  getFiscalMonthKeyForDate,
  getFiscalPeriodRange,
  shiftMonthKey,
  todayISO,
  uid,
} from "@/lib/format";
import type {
  AppSettings,
  Bill,
  Budget,
  Category,
  CurrencyCode,
  RecurringRule,
  Transaction,
  TravelEvent,
  Wallet,
} from "@/lib/types";

interface BudgetsViewProps {
  budgets: Budget[];
  recurringRules: RecurringRule[];
  bills: Bill[];
  events: TravelEvent[];
  transactions: Transaction[];
  categories: Category[];
  wallets: Wallet[];
  settings: AppSettings;
  onToast: (msg: string) => void;
}

export function BudgetsView({
  budgets,
  recurringRules,
  bills,
  events,
  transactions,
  categories,
  wallets,
  settings,
  onToast,
}: BudgetsViewProps) {
  const [subTab, setSubTab] = useState<"budgets" | "bills" | "travel">("budgets");
  const [addSheet, setAddSheet] = useState<"budget" | "recurring" | "bill" | "event" | null>(null);

  // Add Budget form
  const [bName, setBName] = useState("");
  const [bAmount, setBAmount] = useState("3000000");
  const [bCategoryId, setBCategoryId] = useState("cat_food");
  const [bRollover, setBRollover] = useState(true);

  // Add Bill form
  const [billName, setBillName] = useState("");
  const [billAmount, setBillAmount] = useState("500000");
  const [billDueDay, setBillDueDay] = useState(15);

  // Add Recurring form
  const [recName, setRecName] = useState("");
  const [recType, setRecType] = useState<"expense" | "income">("expense");
  const [recAmount, setRecAmount] = useState("200000");
  const [recDay, setRecDay] = useState(5);

  // Add Event / Travel Mode form
  const [evName, setEvName] = useState("");
  const [evCurrency, setEvCurrency] = useState<CurrencyCode>("VND");
  const [evRate, setEvRate] = useState("1");
  const [evBudget, setEvBudget] = useState("5000000");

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

  // Days remaining in current fiscal cycle for daily recommended spending
  const daysRemaining = useMemo(() => {
    const endDt = new Date(`${currRange.end}T23:59:59`);
    const nowDt = new Date(`${today}T00:00:00`);
    return Math.max(1, Math.ceil((endDt.getTime() - nowDt.getTime()) / 86_400_000));
  }, [currRange.end, today]);

  const budgetDetails = useMemo(() => {
    return budgets.map((b) => {
      let currSpent = 0;
      let prevSpent = 0;
      for (const tx of transactions) {
        if (tx.excludeFromReport || tx.type !== "expense") continue;
        const match = (cid?: string) =>
          b.categoryIds.length === 0 || (cid ? b.categoryIds.includes(cid) : false);
        let amt = 0;
        if (tx.splits?.length) {
          for (const sp of tx.splits) if (match(sp.categoryId)) amt += sp.amount;
        } else if (match(tx.categoryId)) {
          amt = tx.amount;
        }
        if (amt === 0) continue;
        if (tx.date >= currRange.start && tx.date <= currRange.end) currSpent += amt;
        else if (tx.date >= prevRange.start && tx.date <= prevRange.end) prevSpent += amt;
      }
      const rolloverDelta = b.rollover ? b.amount - prevSpent : 0;
      const effectiveLimit = Math.max(0, b.amount + rolloverDelta);
      const remaining = effectiveLimit - currSpent;
      const dailyRecommended = Math.max(0, Math.round(remaining / daysRemaining));
      const percent = effectiveLimit > 0 ? Math.round((currSpent / effectiveLimit) * 100) : 0;
      return { budget: b, currSpent, rolloverDelta, effectiveLimit, remaining, dailyRecommended, percent };
    });
  }, [budgets, transactions, currRange, prevRange, daysRemaining]);

  const eventStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.eventId && tx.type === "expense") {
        map.set(tx.eventId, (map.get(tx.eventId) || 0) + tx.amount);
      }
    }
    return map;
  }, [transactions]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim() || Number(bAmount) <= 0) return;
    // Include root category + all its child categories
    const childIds = categories.filter((c) => c.parentId === bCategoryId).map((c) => c.id);
    await db.budgets.add({
      id: uid("bdg"),
      name: bName.trim(),
      categoryIds: bCategoryId === "all" ? [] : [bCategoryId, ...childIds],
      amount: Number(bAmount),
      rollover: bRollover,
      alertThreshold: 80,
      createdAt: new Date().toISOString(),
    });
    setBName("");
    setAddSheet(null);
    onToast("Đã tạo ngân sách mới!");
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billName.trim()) return;
    const mk = today.slice(0, 7);
    await db.bills.add({
      id: uid("bill"),
      name: billName.trim(),
      estimatedAmount: Number(billAmount) || 0,
      walletId: wallets[0]?.id || "wal_bank",
      categoryId: "cat_housing_utility",
      dueDay: billDueDay,
      nextDueDate: `${mk}-${String(billDueDay).padStart(2, "0")}`,
      remindDaysBefore: 3,
      paidMonths: [],
      active: true,
    });
    setBillName("");
    setAddSheet(null);
    onToast("Đã thêm hóa đơn nhắc hạn!");
  };

  const handleSaveRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recName.trim() || Number(recAmount) <= 0) return;
    const mk = today.slice(0, 7);
    await db.recurringRules.add({
      id: uid("rec"),
      name: recName.trim(),
      type: recType,
      amount: Number(recAmount),
      walletId: wallets[0]?.id || "wal_bank",
      categoryId: recType === "income" ? "cat_salary" : "cat_housing_rent",
      tagIds: ["tag_fixed"],
      frequency: "monthly",
      dayOfMonth: recDay,
      nextRunDate: `${mk}-${String(recDay).padStart(2, "0")}`,
      active: true,
    });
    setRecName("");
    setAddSheet(null);
    onToast("Đã tạo lịch giao dịch định kỳ!");
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evName.trim()) return;
    const newEv: TravelEvent = {
      id: uid("evt"),
      name: evName.trim(),
      startDate: today,
      endDate: today,
      currency: evCurrency,
      exchangeRateToBase: Number(evRate) || 1,
      budget: Number(evBudget) || undefined,
      isActive: true,
      icon: "Plane",
    };
    await db.events.add(newEv);
    await updateSettings({ activeTravelEventId: newEv.id });
    setEvName("");
    setAddSheet(null);
    onToast(`Đã bật Chế độ Du lịch: ${newEv.name}`);
  };

  const toggleTravelEvent = async (ev: TravelEvent) => {
    const activating = settings.activeTravelEventId !== ev.id;
    await db.events.update(ev.id, { isActive: activating });
    await updateSettings({ activeTravelEventId: activating ? ev.id : null });
    onToast(activating ? `Đã bật Travel Mode: ${ev.name}` : "Đã tắt Travel Mode");
  };

  const rootExpenseCats = categories.filter((c) => c.kind === "expense" && !c.parentId);

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight">Kế hoạch & Kiểm soát</h1>
          <p className="text-xs" style={{ color: "var(--theme-muted)" }}>
            Ngân sách Rollover • Hóa đơn • Chế độ Du lịch
          </p>
        </div>
      </header>

      {/* Sub-Tab Bar */}
      <div
        className="grid grid-cols-3 gap-1 p-1 rounded-2xl border"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        {[
          { id: "budgets" as const, label: "Ngân sách" },
          { id: "bills" as const, label: "Định kỳ & Bill" },
          { id: "travel" as const, label: "Sự kiện / Du lịch" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className="py-2 rounded-xl text-xs font-bold transition-all"
            style={{
              backgroundColor: subTab === t.id ? "var(--theme-primary)" : "transparent",
              color: subTab === t.id ? "var(--theme-on-primary)" : "var(--theme-muted)",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: FLEXIBLE BUDGETS */}
      {subTab === "budgets" ? (
        <div className="space-y-3">
          <div
            className="rounded-3xl p-4 border flex items-center justify-between gap-3"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center gap-3">
              <BudgetTargetIllustration className="w-16 h-14 shrink-0" />
              <div>
                <div className="text-xs font-extrabold">{currRange.label}</div>
                <div className="text-[11px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
                  Còn <strong>{daysRemaining} ngày</strong> trong kỳ lương (ngày {settings.paydayOfMonth})
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAddSheet("budget")}
              className="p-2.5 rounded-2xl shrink-0"
              aria-label="Thêm ngân sách"
              style={{
                backgroundColor: "var(--theme-primary)",
                color: "var(--theme-on-primary)",
              }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {budgetDetails.map(({ budget, currSpent, rolloverDelta, effectiveLimit, remaining, dailyRecommended, percent }) => {
            const isOver = percent >= 100;
            const isWarn = percent >= budget.alertThreshold && !isOver;
            const barColor = isOver
              ? "var(--finance-expense)"
              : isWarn
                ? "var(--finance-warning)"
                : "var(--theme-primary)";

            return (
              <div
                key={budget.id}
                className="rounded-3xl p-4 border space-y-2.5"
                style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold flex items-center gap-2">
                      {budget.name}
                      {budget.rollover ? (
                        <span
                          className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                          style={{
                            backgroundColor: "var(--theme-soft)",
                            color: "var(--theme-primary-strong)",
                          }}
                        >
                          Rollover {rolloverDelta >= 0 ? "+" : ""}
                          <AmountText amount={rolloverDelta} privacyMode={settings.privacyMode} compact />
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
                      Nên chi tối đa{" "}
                      <strong style={{ color: "var(--theme-ink)" }}>
                        <AmountText amount={dailyRecommended} privacyMode={settings.privacyMode} compact />
                        /ngày
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label="Xóa ngân sách"
                    onClick={async () => {
                      await db.budgets.delete(budget.id);
                      onToast("Đã xóa ngân sách");
                    }}
                    className="p-1.5 rounded-lg"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--theme-surface)" }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, percent)}%`, backgroundColor: barColor }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span>
                    Đã chi: <strong><AmountText amount={currSpent} privacyMode={settings.privacyMode} compact /></strong>
                  </span>
                  <span style={{ color: remaining < 0 ? "var(--finance-expense)" : "var(--theme-muted)" }}>
                    {remaining >= 0 ? "Còn " : "Vượt "}
                    <strong><AmountText amount={Math.abs(remaining)} privacyMode={settings.privacyMode} compact /></strong>
                    {" / "}
                    <AmountText amount={effectiveLimit} privacyMode={settings.privacyMode} compact />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* TAB 2: RECURRING & BILLS */}
      {subTab === "bills" ? (
        <div className="space-y-4">
          {/* Bills section */}
          <section
            className="rounded-3xl p-4 border space-y-3"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
                <div>
                  <h2 className="text-sm font-bold">Hóa đơn nhắc hạn (Bills)</h2>
                  <p className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                    Khoản biến động cần xác nhận khi trả (điện, nước, net)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddSheet("bill")}
                className="p-2 rounded-xl"
                style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {bills.map((bill) => {
              const paidThisMonth = bill.paidMonths.includes(today.slice(0, 7));
              return (
                <div
                  key={bill.id}
                  className="p-3 rounded-2xl flex items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--theme-surface)" }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{bill.name}</div>
                    <div className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                      Hạn: {bill.nextDueDate} • ~
                      <AmountText amount={bill.estimatedAmount} privacyMode={settings.privacyMode} compact />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {paidThisMonth ? (
                      <span
                        className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl"
                        style={{ backgroundColor: "var(--finance-income-soft)", color: "var(--finance-income)" }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã trả
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await markBillPaid(bill, bill.estimatedAmount);
                          onToast(`Đã thanh toán ${bill.name}`);
                        }}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold"
                        style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
                      >
                        Thanh toán
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Xóa hóa đơn"
                      onClick={async () => {
                        await db.bills.delete(bill.id);
                        onToast("Đã xóa hóa đơn");
                      }}
                      className="p-1.5"
                      style={{ color: "var(--theme-muted)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Recurring Transactions section */}
          <section
            className="rounded-3xl p-4 border space-y-3"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
                <div>
                  <h2 className="text-sm font-bold">Giao dịch định kỳ (Recurring)</h2>
                  <p className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                    Tự động ghi sổ đúng hẹn (lương, thuê nhà, Netflix)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    const n = await runDueRecurringRules();
                    onToast(n > 0 ? `Đã tự động ghi ${n} giao dịch đến hạn!` : "Chưa có lịch nào đến hạn hôm nay.");
                  }}
                  aria-label="Chạy lịch đến hạn"
                  className="p-2 rounded-xl"
                  style={{ backgroundColor: "var(--theme-surface)", color: "var(--theme-ink)" }}
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setAddSheet("recurring")}
                  className="p-2 rounded-xl"
                  style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {recurringRules.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-2xl flex items-center justify-between gap-2"
                style={{ backgroundColor: "var(--theme-surface)" }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{r.name}</div>
                  <div className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                    Kỳ tới: {r.nextRunDate} • Hàng tháng
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="text-xs font-extrabold"
                    style={{
                      color: r.type === "income" ? "var(--finance-income)" : "var(--finance-expense)",
                    }}
                  >
                    <AmountText
                      amount={r.type === "income" ? r.amount : -r.amount}
                      privacyMode={settings.privacyMode}
                      compact
                      showSign
                    />
                  </span>
                  <button
                    type="button"
                    aria-label="Xóa lịch định kỳ"
                    onClick={async () => {
                      await db.recurringRules.delete(r.id);
                      onToast("Đã xóa lịch định kỳ");
                    }}
                    style={{ color: "var(--theme-muted)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </section>
        </div>
      ) : null}

      {/* TAB 3: EVENTS & TRAVEL MODE */}
      {subTab === "travel" ? (
        <div className="space-y-3">
          <div
            className="rounded-3xl p-4 border flex items-center justify-between gap-3"
            style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
          >
            <div className="flex items-center gap-3">
              <TravelModeIllustration className="w-20 h-16 shrink-0" />
              <div>
                <div className="text-sm font-extrabold">Chế độ Sự kiện & Du lịch</div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
                  Bật Travel Mode để tự động gắn giao dịch vào chuyến đi và quy đổi ngoại tệ.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAddSheet("event")}
              className="p-2.5 rounded-2xl shrink-0"
              aria-label="Thêm chuyến đi / sự kiện"
              style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {events.map((ev) => {
            const isActive = settings.activeTravelEventId === ev.id && ev.isActive;
            const spent = eventStats.get(ev.id) || 0;
            return (
              <div
                key={ev.id}
                className="rounded-3xl p-4 border space-y-2.5"
                style={{
                  backgroundColor: isActive ? "var(--theme-soft)" : "var(--theme-card)",
                  borderColor: isActive ? "var(--theme-primary)" : "var(--theme-border)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold flex items-center gap-1.5">
                      <Plane className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
                      {ev.name}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
                      Tiền tệ: <strong>{ev.currency}</strong> (1 {ev.currency} ={" "}
                      {ev.exchangeRateToBase.toLocaleString("vi-VN")}₫)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleTravelEvent(ev)}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0"
                    style={{
                      backgroundColor: isActive ? "var(--theme-primary)" : "var(--theme-surface)",
                      color: isActive ? "var(--theme-on-primary)" : "var(--theme-ink)",
                    }}
                  >
                    {isActive ? "Đang bật" : "Bật Travel Mode"}
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span>
                    Tổng chi sự kiện:{" "}
                    <strong>
                      <AmountText amount={spent} privacyMode={settings.privacyMode} />
                    </strong>
                  </span>
                  {ev.budget ? (
                    <span style={{ color: "var(--theme-muted)" }}>
                      Ngân sách: <AmountText amount={ev.budget} privacyMode={settings.privacyMode} compact />
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Add Budget Sheet */}
      <BottomSheet
        open={addSheet === "budget"}
        onClose={() => setAddSheet(null)}
        title="Tạo Ngân sách mới"
      >
        <form onSubmit={handleSaveBudget} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
              Tên ngân sách
            </label>
            <input
              type="text"
              required
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="VD: Ăn uống, Giải trí..."
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
              Áp dụng cho hạng mục
            </label>
            <select
              value={bCategoryId}
              onChange={(e) => setBCategoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            >
              <option value="all">Tất cả hạng mục chi</option>
              {rootExpenseCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (gồm cả mục con)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
              Hạn mức mỗi kỳ lương (VNĐ)
            </label>
            <input
              type="number"
              required
              value={bAmount}
              onChange={(e) => setBAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            />
          </div>
          <label className="flex items-center justify-between p-3 rounded-xl border" style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}>
            <div>
              <div className="text-xs font-bold">Bật cộng dồn (Rollover)</div>
              <div className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                Tự cộng phần dư/lố từ kỳ trước sang kỳ này
              </div>
            </div>
            <input type="checkbox" checked={bRollover} onChange={(e) => setBRollover(e.target.checked)} className="w-4 h-4" />
          </label>
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-bold text-sm"
            style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
          >
            Lưu Ngân sách
          </button>
        </form>
      </BottomSheet>

      {/* Add Bill Sheet */}
      <BottomSheet open={addSheet === "bill"} onClose={() => setAddSheet(null)} title="Thêm Hóa đơn nhắc hạn">
        <form onSubmit={handleSaveBill} className="space-y-3.5">
          <input
            type="text"
            required
            placeholder="Tên hóa đơn (VD: Tiền điện EVN, Nước, Internet)"
            value={billName}
            onChange={(e) => setBillName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              placeholder="Số tiền dự kiến"
              value={billAmount}
              onChange={(e) => setBillAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            />
            <input
              type="number"
              min={1}
              max={28}
              value={billDueDay}
              onChange={(e) => setBillDueDay(Number(e.target.value) || 15)}
              placeholder="Ngày hạn (1-28)"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            />
          </div>
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-bold text-sm"
            style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
          >
            Lưu Hóa đơn
          </button>
        </form>
      </BottomSheet>

      {/* Add Recurring Sheet */}
      <BottomSheet open={addSheet === "recurring"} onClose={() => setAddSheet(null)} title="Thêm Giao dịch định kỳ">
        <form onSubmit={handleSaveRecurring} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            {(["expense", "income"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setRecType(t)}
                className="py-2 rounded-xl text-xs font-bold"
                style={{
                  backgroundColor: recType === t ? "var(--theme-primary)" : "var(--theme-surface)",
                  color: recType === t ? "var(--theme-on-primary)" : "var(--theme-ink)",
                }}
              >
                {t === "expense" ? "Chi định kỳ" : "Thu định kỳ"}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            placeholder="Tên khoản định kỳ (VD: Lương, Tiền trọ, Spotify)"
            value={recName}
            onChange={(e) => setRecName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              required
              placeholder="Số tiền (VNĐ)"
              value={recAmount}
              onChange={(e) => setRecAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            />
            <input
              type="number"
              min={1}
              max={28}
              value={recDay}
              onChange={(e) => setRecDay(Number(e.target.value) || 5)}
              placeholder="Ngày hàng tháng"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            />
          </div>
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-bold text-sm"
            style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
          >
            Lưu lịch định kỳ
          </button>
        </form>
      </BottomSheet>

      {/* Add Travel Event Sheet */}
      <BottomSheet open={addSheet === "event"} onClose={() => setAddSheet(null)} title="Tạo Chuyến đi / Sự kiện">
        <form onSubmit={handleSaveEvent} className="space-y-3.5">
          <input
            type="text"
            required
            placeholder="VD: Du lịch Nhật Bản, Đám cưới..."
            value={evName}
            onChange={(e) => setEvName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={evCurrency}
              onChange={(e) => {
                const c = e.target.value as CurrencyCode;
                setEvCurrency(c);
                setEvRate(String(CURRENCY_META[c]?.defaultRateToVnd || 1));
              }}
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            >
              {Object.keys(CURRENCY_META).map((c) => (
                <option key={c} value={c}>
                  {c} ({CURRENCY_META[c].symbol})
                </option>
              ))}
            </select>
            <input
              type="number"
              value={evRate}
              onChange={(e) => setEvRate(e.target.value)}
              placeholder="Tỷ giá sang VNĐ"
              className="w-full px-3 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            />
          </div>
          <input
            type="number"
            value={evBudget}
            onChange={(e) => setEvBudget(e.target.value)}
            placeholder="Ngân sách dự kiến (VNĐ)"
            className="w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          />
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-bold text-sm"
            style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
          >
            Tạo & Bật Travel Mode
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
