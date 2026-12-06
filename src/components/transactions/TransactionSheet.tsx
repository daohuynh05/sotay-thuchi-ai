"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Calculator,
  Check,
  Delete,
  GitFork,
  Plus,
  Scale,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { AppIcon } from "@/components/ui/IconPicker";
import {
  addTransaction,
  deleteTransaction,
  reconcileWalletBalance,
  updateTransaction,
} from "@/lib/db";
import { CURRENCY_META } from "@/lib/themes";
import {
  evaluateCalculatorExpr,
  formatMoney,
  nowTimeHHmm,
  todayISO,
  uid,
} from "@/lib/format";
import type {
  AppSettings,
  Category,
  Tag,
  Transaction,
  TransactionSplit,
  TransactionType,
  TravelEvent,
  Wallet,
} from "@/lib/types";

interface TransactionSheetProps {
  open: boolean;
  onClose: () => void;
  editingTx?: Transaction | null;
  wallets: Wallet[];
  categories: Category[];
  tags: Tag[];
  events: TravelEvent[];
  settings: AppSettings;
  onSaved?: (msg: string) => void;
}

export function TransactionSheet({
  open,
  onClose,
  editingTx,
  wallets,
  categories,
  tags,
  events,
  settings,
  onSaved,
}: TransactionSheetProps) {
  const activeTravelEvent = useMemo(
    () => events.find((e) => e.id === settings.activeTravelEventId && e.isActive) || null,
    [events, settings.activeTravelEventId]
  );

  const [type, setType] = useState<TransactionType>("expense");
  const [expr, setExpr] = useState("0");
  const [showKeypad, setShowKeypad] = useState(true);
  const [walletId, setWalletId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [transferFee, setTransferFee] = useState("0");
  const [categoryId, setCategoryId] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowTimeHHmm());
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [eventId, setEventId] = useState<string>("");
  const [excludeFromReport, setExcludeFromReport] = useState(false);

  // Split Transaction state
  const [isSplitMode, setIsSplitMode] = useState(false);
  const [splits, setSplits] = useState<TransactionSplit[]>([]);

  // Foreign currency input when Travel Mode event uses non-VND currency
  const [foreignAmount, setForeignAmount] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === eventId) || null,
    [events, eventId]
  );

  useEffect(() => {
    if (!open) return;
    if (editingTx) {
      setType(editingTx.type);
      setExpr(String(editingTx.amount));
      setShowKeypad(false);
      setWalletId(editingTx.walletId);
      setToWalletId(editingTx.toWalletId || wallets[1]?.id || wallets[0]?.id || "");
      setTransferFee(String(editingTx.transferFee || 0));
      setCategoryId(editingTx.categoryId || "");
      setNote(editingTx.note || "");
      setDate(editingTx.date);
      setTime(editingTx.time || nowTimeHHmm());
      setSelectedTags(editingTx.tagIds || []);
      setEventId(editingTx.eventId || "");
      setExcludeFromReport(Boolean(editingTx.excludeFromReport));
      setIsSplitMode(Boolean(editingTx.splits && editingTx.splits.length > 0));
      setSplits(editingTx.splits || []);
      setForeignAmount(editingTx.originalAmount ? String(editingTx.originalAmount) : "");
    } else {
      setType("expense");
      setExpr("0");
      setShowKeypad(true);
      setWalletId(wallets[0]?.id || "");
      setToWalletId(wallets[1]?.id || wallets[0]?.id || "");
      setTransferFee("0");
      const defaultExp = categories.find((c) => c.kind === "expense" && !c.parentId);
      setCategoryId(defaultExp?.id || "");
      setNote("");
      setDate(todayISO());
      setTime(nowTimeHHmm());
      setSelectedTags([]);
      setEventId(activeTravelEvent?.id || "");
      setExcludeFromReport(Boolean(activeTravelEvent?.excludeFromMainReport));
      setIsSplitMode(false);
      setSplits([]);
      setForeignAmount("");
    }
  }, [open, editingTx, wallets, categories, activeTravelEvent]);

  const computedAmount = useMemo(() => evaluateCalculatorExpr(expr), [expr]);

  const filteredCategories = useMemo(() => {
    const kind = type === "income" ? "income" : "expense";
    const roots = categories
      .filter((c) => c.kind === kind && !c.parentId)
      .sort((a, b) => a.order - b.order);
    const childrenByParent = new Map<string, Category[]>();
    for (const c of categories) {
      if (c.kind === kind && c.parentId) {
        const list = childrenByParent.get(c.parentId) || [];
        list.push(c);
        childrenByParent.set(c.parentId, list);
      }
    }
    return { roots, childrenByParent };
  }, [categories, type]);

  // Ensure category matches kind when switching Expense <-> Income
  useEffect(() => {
    if (type !== "expense" && type !== "income") return;
    const current = categories.find((c) => c.id === categoryId);
    if (!current || current.kind !== type) {
      const first = categories.find((c) => c.kind === type && !c.parentId);
      if (first) setCategoryId(first.id);
    }
  }, [type, categoryId, categories]);

  const handleKeyPress = (key: string) => {
    if (key === "C") {
      setExpr("0");
      return;
    }
    if (key === "BS") {
      setExpr((prev) => (prev.length <= 1 ? "0" : prev.slice(0, -1)));
      return;
    }
    if (key === "=") {
      setExpr(String(evaluateCalculatorExpr(expr)));
      return;
    }
    setExpr((prev) => {
      if (prev === "0" && /^[0-9]+$/.test(key)) {
        return key === "000" ? "0" : key;
      }
      if (/[+\-*/]$/.test(prev) && /[+\-*/]/.test(key)) {
        return prev.slice(0, -1) + key;
      }
      return prev + key;
    });
  };

  const handleForeignAmountChange = (val: string) => {
    setForeignAmount(val);
    const num = parseFloat(val);
    if (selectedEvent && Number.isFinite(num) && num > 0) {
      const converted = Math.round(num * selectedEvent.exchangeRateToBase);
      setExpr(String(converted));
    }
  };

  const toggleSplitMode = () => {
    if (!isSplitMode) {
      const firstCat = categoryId || filteredCategories.roots[0]?.id || "";
      const secondCat =
        filteredCategories.roots.find((c) => c.id !== firstCat)?.id || firstCat;
      const half = Math.floor(computedAmount / 2);
      setSplits([
        { id: uid("sp"), categoryId: firstCat, amount: half, note: "" },
        { id: uid("sp"), categoryId: secondCat, amount: computedAmount - half, note: "" },
      ]);
      setIsSplitMode(true);
    } else {
      setIsSplitMode(false);
      setSplits([]);
    }
  };

  const splitsSum = useMemo(
    () => splits.reduce((acc, s) => acc + (Number(s.amount) || 0), 0),
    [splits]
  );

  const selectedWallet = wallets.find((w) => w.id === walletId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletId) return;

    // Reconciliation mode (Flow 8)
    if (type === "adjustment" && !editingTx) {
      setSaving(true);
      try {
        const res = await reconcileWalletBalance({
          walletId,
          actualBalance: computedAmount,
          excludeFromReport,
          note,
        });
        onSaved?.(res ? "Đã đối soát và cân bằng số dư ví!" : "Số dư ví đã khớp hoàn toàn.");
        onClose();
      } finally {
        setSaving(false);
      }
      return;
    }

    if (computedAmount <= 0) return;
    if (type === "transfer" && (!toWalletId || toWalletId === walletId)) return;

    const validSplits =
      isSplitMode && (type === "expense" || type === "income") && splits.length >= 2
        ? splits.filter((s) => s.amount > 0)
        : undefined;

    const finalAmount = validSplits
      ? validSplits.reduce((a, b) => a + b.amount, 0)
      : computedAmount;

    setSaving(true);
    try {
      const payload: Omit<Transaction, "id" | "createdAt" | "updatedAt"> = {
        type,
        amount: finalAmount,
        originalAmount:
          selectedEvent && selectedEvent.currency !== "VND" && parseFloat(foreignAmount) > 0
            ? parseFloat(foreignAmount)
            : undefined,
        originalCurrency:
          selectedEvent && selectedEvent.currency !== "VND" && parseFloat(foreignAmount) > 0
            ? selectedEvent.currency
            : undefined,
        exchangeRate:
          selectedEvent && selectedEvent.currency !== "VND"
            ? selectedEvent.exchangeRateToBase
            : undefined,
        walletId,
        toWalletId: type === "transfer" ? toWalletId : undefined,
        transferFee: type === "transfer" ? Math.max(0, Number(transferFee) || 0) : undefined,
        categoryId:
          type === "transfer"
            ? undefined
            : validSplits
              ? validSplits[0].categoryId
              : categoryId,
        splits: validSplits,
        tagIds: selectedTags,
        eventId: eventId || undefined,
        note: note.trim(),
        date,
        time,
        excludeFromReport: type === "transfer" ? true : excludeFromReport,
        source: editingTx?.source || "manual",
      };

      if (editingTx) {
        await updateTransaction(editingTx.id, payload);
        onSaved?.("Đã cập nhật giao dịch!");
      } else {
        await addTransaction(payload);
        onSaved?.(
          type === "transfer"
            ? "Đã ghi nhận chuyển khoản nội bộ!"
            : type === "income"
              ? "Đã ghi nhận khoản thu!"
              : "Đã ghi nhận khoản chi!"
        );
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTx) return;
    setSaving(true);
    try {
      await deleteTransaction(editingTx.id);
      onSaved?.("Đã xóa giao dịch và hoàn số dư ví.");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const typeTabs: { id: TransactionType; label: string; icon: React.ReactNode }[] = [
    { id: "expense", label: "Chi tiêu", icon: <TrendingDown className="w-3.5 h-3.5" /> },
    { id: "income", label: "Thu nhập", icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { id: "transfer", label: "Chuyển ví", icon: <ArrowLeftRight className="w-3.5 h-3.5" /> },
    ...(!editingTx
      ? [{ id: "adjustment" as TransactionType, label: "Đối soát", icon: <Scale className="w-3.5 h-3.5" /> }]
      : []),
  ];

  const keypadRows = [
    ["7", "8", "9", "/"],
    ["4", "5", "6", "*"],
    ["1", "2", "3", "-"],
    ["000", "0", "BS", "+"],
  ];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingTx ? "Chỉnh sửa giao dịch" : "Ghi chép giao dịch"}
      subtitle={
        type === "adjustment"
          ? "Nhập số dư thực tế trong ví để hệ thống tự cân đối"
          : selectedEvent
            ? `Đang gắn sự kiện: ${selectedEvent.name}`
            : "Chuẩn kế toán kép • Lưu tức thì vào thiết bị"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1. Transaction Type Switcher */}
        <div
          className="grid gap-1 p-1 rounded-2xl"
          style={{
            gridTemplateColumns: `repeat(${typeTabs.length}, minmax(0, 1fr))`,
            backgroundColor: "var(--theme-surface)",
          }}
        >
          {typeTabs.map((t) => {
            const active = type === t.id;
            const activeBg =
              t.id === "expense"
                ? "var(--finance-expense)"
                : t.id === "income"
                  ? "var(--finance-income)"
                  : t.id === "transfer"
                    ? "var(--finance-transfer)"
                    : "var(--theme-primary)";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setType(t.id)}
                className="flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold transition-all"
                style={{
                  backgroundColor: active ? activeBg : "transparent",
                  color: active ? "#ffffff" : "var(--theme-muted)",
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* 2. Amount Display + Calculator Toggle */}
        <div
          className="rounded-2xl p-4 border"
          style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold" style={{ color: "var(--theme-muted)" }}>
              {type === "adjustment" ? "Số dư thực tế hiện có trong ví" : "Số tiền (VNĐ)"}
            </span>
            <button
              type="button"
              onClick={() => setShowKeypad((v) => !v)}
              className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg"
              style={{
                backgroundColor: "var(--theme-soft)",
                color: "var(--theme-primary-strong)",
              }}
            >
              <Calculator className="w-3 h-3" />
              {showKeypad ? "Ẩn máy tính" : "Bàn phím số"}
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              {expr !== String(computedAmount) ? (
                <div className="text-xs font-mono truncate" style={{ color: "var(--theme-muted)" }}>
                  {expr} =
                </div>
              ) : null}
              <div
                className="text-3xl font-extrabold tabular-nums tracking-tight"
                style={{
                  color:
                    type === "expense"
                      ? "var(--finance-expense)"
                      : type === "income"
                        ? "var(--finance-income)"
                        : "var(--theme-ink)",
                }}
              >
                {formatMoney(computedAmount)}
              </div>
            </div>
            {type === "adjustment" && selectedWallet ? (
              <div className="text-right text-[11px]" style={{ color: "var(--theme-muted)" }}>
                <div>Hiện trên app:</div>
                <div className="font-bold tabular-nums">{formatMoney(selectedWallet.balance)}</div>
              </div>
            ) : null}
          </div>

          {/* Foreign currency input when Travel Event has foreign currency */}
          {selectedEvent && selectedEvent.currency !== "VND" && type !== "adjustment" ? (
            <div
              className="mt-3 pt-3 border-t flex items-center gap-2"
              style={{ borderColor: "var(--theme-border)" }}
            >
              <span
                className="text-xs font-bold px-2 py-1 rounded-lg shrink-0"
                style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
              >
                {selectedEvent.currency} ({CURRENCY_META[selectedEvent.currency]?.symbol})
              </span>
              <input
                type="number"
                inputMode="decimal"
                placeholder={`Nhập số tiền ${selectedEvent.currency}...`}
                value={foreignAmount}
                onChange={(e) => handleForeignAmountChange(e.target.value)}
                className="flex-1 bg-transparent text-sm font-semibold tabular-nums outline-none"
              />
              <span className="text-[11px] shrink-0" style={{ color: "var(--theme-muted)" }}>
                ×{selectedEvent.exchangeRateToBase.toLocaleString("vi-VN")}
              </span>
            </div>
          ) : null}

          {/* Built-in Calculator Keypad */}
          {showKeypad ? (
            <div className="grid grid-cols-4 gap-1.5 mt-3">
              {keypadRows.flat().map((k) => {
                const isOp = ["/", "*", "-", "+"].includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleKeyPress(k)}
                    className="py-2.5 rounded-xl font-bold text-sm transition-transform active:scale-95 flex items-center justify-center"
                    style={{
                      backgroundColor: isOp ? "var(--theme-soft)" : "var(--theme-card)",
                      color: isOp ? "var(--theme-primary-strong)" : "var(--theme-ink)",
                    }}
                  >
                    {k === "BS" ? <Delete className="w-4 h-4" /> : k === "*" ? "×" : k === "/" ? "÷" : k}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleKeyPress("C")}
                className="py-2 rounded-xl text-xs font-bold"
                style={{ backgroundColor: "var(--theme-card)", color: "var(--finance-expense)" }}
              >
                Xóa (C)
              </button>
              <button
                type="button"
                onClick={() => handleKeyPress("=")}
                className="col-span-3 py-2 rounded-xl text-xs font-bold"
                style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
              >
                Tính kết quả (=)
              </button>
            </div>
          ) : null}
        </div>

        {/* 3. Wallet Selector (Source & Destination for Transfer) */}
        <div className={type === "transfer" ? "grid grid-cols-2 gap-2.5" : ""}>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
              {type === "transfer" ? "Từ ví" : "Ví / Tài khoản"}
            </label>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {wallets.map((w) => {
                const active = walletId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWalletId(w.id)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold shrink-0 border transition-all"
                    style={{
                      backgroundColor: active ? "var(--theme-soft)" : "var(--theme-surface)",
                      borderColor: active ? "var(--theme-primary)" : "transparent",
                      color: active ? "var(--theme-primary-strong)" : "var(--theme-ink)",
                    }}
                  >
                    <AppIcon name={w.icon} className="w-3.5 h-3.5" style={{ color: w.color }} />
                    <span>{w.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {type === "transfer" ? (
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
                Sang ví đích
              </label>
              <select
                value={toWalletId}
                onChange={(e) => setToWalletId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold border outline-none"
                style={{
                  backgroundColor: "var(--theme-surface)",
                  borderColor: "var(--theme-border)",
                  color: "var(--theme-ink)",
                }}
              >
                {wallets
                  .filter((w) => w.id !== walletId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
              </select>
            </div>
          ) : null}
        </div>

        {/* Optional Transfer Fee */}
        {type === "transfer" ? (
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
              Phí chuyển khoản (nếu có, VNĐ)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={transferFee}
              onChange={(e) => setTransferFee(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
              style={{
                backgroundColor: "var(--theme-surface)",
                borderColor: "var(--theme-border)",
              }}
            />
          </div>
        ) : null}

        {/* 4. 2-Level Category Picker OR Split Transaction Editor */}
        {type === "expense" || type === "income" ? (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold" style={{ color: "var(--theme-muted)" }}>
                Hạng mục (2 cấp)
              </label>
              <button
                type="button"
                onClick={toggleSplitMode}
                className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg transition-colors"
                style={{
                  backgroundColor: isSplitMode ? "var(--theme-primary)" : "var(--theme-surface)",
                  color: isSplitMode ? "var(--theme-on-primary)" : "var(--theme-ink)",
                }}
              >
                <GitFork className="w-3 h-3" />
                {isSplitMode ? "Đang chia nhiều hạng mục" : "Chia nhiều hạng mục (Split)"}
              </button>
            </div>

            {!isSplitMode ? (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {filteredCategories.roots.map((root) => {
                  const children = filteredCategories.childrenByParent.get(root.id) || [];
                  const isRootSelected = categoryId === root.id;
                  return (
                    <div key={root.id} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setCategoryId(root.id)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-all"
                        style={{
                          backgroundColor: isRootSelected ? "var(--theme-soft)" : "var(--theme-surface)",
                          borderColor: isRootSelected ? "var(--theme-primary)" : "transparent",
                        }}
                      >
                        <span className="flex items-center gap-2 text-xs font-bold">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center"
                            style={{ backgroundColor: `${root.color}20`, color: root.color }}
                          >
                            <AppIcon name={root.icon} className="w-3.5 h-3.5" />
                          </span>
                          {root.name}
                        </span>
                        {isRootSelected ? (
                          <Check className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
                        ) : null}
                      </button>

                      {children.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pl-4">
                          {children.map((ch) => {
                            const active = categoryId === ch.id;
                            return (
                              <button
                                key={ch.id}
                                type="button"
                                onClick={() => setCategoryId(ch.id)}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-all"
                                style={{
                                  backgroundColor: active ? "var(--theme-primary)" : "var(--theme-card)",
                                  color: active ? "var(--theme-on-primary)" : "var(--theme-ink)",
                                  borderColor: active ? "var(--theme-primary)" : "var(--theme-border)",
                                }}
                              >
                                <AppIcon name={ch.icon} className="w-3 h-3" />
                                {ch.name}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Split Transaction Editor */
              <div
                className="rounded-2xl p-3 border space-y-2.5"
                style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
              >
                {splits.map((sp, idx) => (
                  <div key={sp.id} className="flex items-center gap-2">
                    <select
                      value={sp.categoryId}
                      onChange={(e) =>
                        setSplits((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, categoryId: e.target.value } : item
                          )
                        )
                      }
                      className="flex-1 px-2.5 py-2 rounded-xl text-xs font-semibold border outline-none"
                      style={{
                        backgroundColor: "var(--theme-card)",
                        borderColor: "var(--theme-border)",
                      }}
                    >
                      {categories
                        .filter((c) => c.kind === type)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.parentId ? `↳ ${c.name}` : c.name}
                          </option>
                        ))}
                    </select>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={sp.amount}
                      onChange={(e) =>
                        setSplits((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, amount: Number(e.target.value) || 0 } : item
                          )
                        )
                      }
                      className="w-28 px-2.5 py-2 rounded-xl text-xs font-bold tabular-nums border outline-none"
                      style={{
                        backgroundColor: "var(--theme-card)",
                        borderColor: "var(--theme-border)",
                      }}
                    />
                    {splits.length > 2 ? (
                      <button
                        type="button"
                        onClick={() => setSplits((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Xóa dòng chia"
                        className="p-1.5 rounded-lg"
                        style={{ color: "var(--finance-expense)" }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setSplits((prev) => [
                        ...prev,
                        {
                          id: uid("sp"),
                          categoryId: filteredCategories.roots[0]?.id || "",
                          amount: Math.max(0, computedAmount - splitsSum),
                        },
                      ])
                    }
                    className="flex items-center gap-1 text-xs font-bold"
                    style={{ color: "var(--theme-primary)" }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm hạng mục
                  </button>
                  <span className="text-[11px] font-bold tabular-nums" style={{ color: "var(--theme-muted)" }}>
                    Tổng tách: {formatMoney(splitsSum)}
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* 5. Note + Date (+ optional Time) */}
        <div className="grid grid-cols-12 gap-2.5">
          <div className="col-span-7">
            <label className="block text-xs font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
              Ghi chú
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Phở bò sáng, Shopee..."
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: "var(--theme-surface)",
                borderColor: "var(--theme-border)",
              }}
            />
          </div>
          <div className="col-span-5">
            <label className="block text-xs font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
              Ngày
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2.5 py-2.5 rounded-xl text-xs font-semibold border outline-none"
              style={{
                backgroundColor: "var(--theme-surface)",
                borderColor: "var(--theme-border)",
              }}
            />
          </div>
        </div>

        {/* 6. Configurable Advanced Fields (Multi-Tag, Event, Exclude from Report) */}
        {settings.showAdvancedFormFields.tags && type !== "adjustment" ? (
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
              Nhãn (Multi-Tag)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const active = selectedTags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() =>
                      setSelectedTags((prev) =>
                        prev.includes(tag.id)
                          ? prev.filter((id) => id !== tag.id)
                          : [...prev, tag.id]
                      )
                    }
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all"
                    style={{
                      backgroundColor: active ? `${tag.color}22` : "var(--theme-surface)",
                      borderColor: active ? tag.color : "transparent",
                      color: active ? tag.color : "var(--theme-muted)",
                    }}
                  >
                    #{tag.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {settings.showAdvancedFormFields.event && events.length > 0 && type !== "adjustment" ? (
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
              Sự kiện / Chuyến đi (Travel Mode)
            </label>
            <select
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold border outline-none"
              style={{
                backgroundColor: "var(--theme-surface)",
                borderColor: "var(--theme-border)",
              }}
            >
              <option value="">Không gắn sự kiện</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.currency})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {settings.showAdvancedFormFields.excludeFromReport && type !== "transfer" ? (
          <label
            className="flex items-center justify-between p-3 rounded-xl border cursor-pointer"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          >
            <div>
              <div className="text-xs font-semibold">Không tính vào báo cáo Thu – Chi</div>
              <div className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                Hữu ích cho tiền ứng hộ, hoàn tiền hoặc điều chỉnh kỹ thuật
              </div>
            </div>
            <input
              type="checkbox"
              checked={excludeFromReport}
              onChange={(e) => setExcludeFromReport(e.target.checked)}
              className="w-4 h-4"
            />
          </label>
        ) : null}

        {/* Submit / Delete Row */}
        <div className="flex gap-2.5 pt-2">
          {editingTx ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDelete()}
              className="px-4 py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-1.5 border"
              style={{
                backgroundColor: "var(--finance-expense-soft)",
                borderColor: "transparent",
                color: "var(--finance-expense)",
              }}
            >
              <Trash2 className="w-4 h-4" />
              Xóa
            </button>
          ) : null}

          <button
            type="submit"
            disabled={saving || (type !== "adjustment" && computedAmount <= 0)}
            className="flex-1 py-3.5 rounded-2xl font-bold text-sm shadow-sm transition-transform active:scale-[0.98] disabled:opacity-50"
            style={{
              backgroundColor: "var(--theme-primary)",
              color: "var(--theme-on-primary)",
            }}
          >
            {saving
              ? "Đang lưu..."
              : editingTx
                ? "Lưu thay đổi"
                : type === "adjustment"
                  ? "Chốt đối soát số dư"
                  : "Lưu giao dịch"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
