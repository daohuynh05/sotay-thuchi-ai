"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bot,
  Check,
  FileText,
  ImageDown,
  LineChart as LineChartIcon,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { AmountText } from "@/components/ui/AmountText";
import { AppIcon } from "@/components/ui/IconPicker";
import { exportAnalyticsReportPNG, exportTransactionsCSV } from "@/lib/export-import";
import {
  formatMoney,
  getFiscalMonthKeyForDate,
  getFiscalPeriodRange,
  shiftMonthKey,
  todayISO,
} from "@/lib/format";
import type { AppSettings, Category, Tag, Transaction } from "@/lib/types";

interface AnalyticsViewProps {
  transactions: Transaction[];
  categories: Category[];
  tags: Tag[];
  settings: AppSettings;
  onOpenAiAdvisor: () => void;
  onToast?: (msg: string) => void;
}

export function AnalyticsView({
  transactions,
  categories,
  tags,
  settings,
  onOpenAiAdvisor,
  onToast,
}: AnalyticsViewProps) {
  const currentFiscalKey = getFiscalMonthKeyForDate(todayISO(), settings.paydayOfMonth);

  // Build selectable list of last 12 fiscal months (oldest -> newest)
  const availableMonths = useMemo(() => {
    const list: { key: string; shortLabel: string; start: string; end: string }[] = [];
    for (let i = -11; i <= 0; i++) {
      const key = shiftMonthKey(currentFiscalKey, i);
      const range = getFiscalPeriodRange(key, settings.paydayOfMonth);
      list.push({ key, shortLabel: range.shortLabel, start: range.start, end: range.end });
    }
    return list;
  }, [currentFiscalKey, settings.paydayOfMonth]);

  // Default selected: last 6 months
  const [selectedMonths, setSelectedMonths] = useState<string[]>(() =>
    availableMonths.slice(-6).map((m) => m.key)
  );
  const [chartStyle, setChartStyle] = useState<"dual-bar" | "dual-line">("dual-bar");
  const [breakdownKind, setBreakdownKind] = useState<"expense" | "income">("expense");
  const [exporting, setExporting] = useState<"csv" | "png" | null>(null);

  const applyPreset = (count: number) => {
    setSelectedMonths(availableMonths.slice(-count).map((m) => m.key));
  };

  const toggleMonth = (key: string) => {
    setSelectedMonths((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev; // Keep at least 1 month
        return prev.filter((k) => k !== key);
      }
      return [...prev, key].sort();
    });
  };

  const orderedSelectedRanges = useMemo(() => {
    const selectedSet = new Set(selectedMonths);
    return availableMonths.filter((m) => selectedSet.has(m.key));
  }, [availableMonths, selectedMonths]);

  // Compute Dual Income vs Expense + Net Cashflow for every selected month
  const dualMonthlyData = useMemo(() => {
    const rows = orderedSelectedRanges.map((m) => {
      let income = 0;
      let expense = 0;
      for (const tx of transactions) {
        if (tx.excludeFromReport || tx.date < m.start || tx.date > m.end) continue;
        if (tx.type === "income") income += tx.amount;
        else if (tx.type === "expense") expense += tx.amount;
      }
      return {
        key: m.key,
        label: m.shortLabel,
        income,
        expense,
        net: income - expense,
        expenseDeltaPct: null as number | null,
      };
    });

    for (let i = 1; i < rows.length; i++) {
      const prevExp = rows[i - 1].expense;
      if (prevExp > 0) {
        rows[i].expenseDeltaPct = Math.round(((rows[i].expense - prevExp) / prevExp) * 100);
      }
    }
    return rows;
  }, [orderedSelectedRanges, transactions]);

  const aggregateStats = useMemo(() => {
    const totalIncome = dualMonthlyData.reduce((s, r) => s + r.income, 0);
    const totalExpense = dualMonthlyData.reduce((s, r) => s + r.expense, 0);
    const net = totalIncome - totalExpense;
    const count = Math.max(1, dualMonthlyData.length);
    const savingsRate = totalIncome > 0 ? Math.round((net / totalIncome) * 100) : 0;
    return {
      totalIncome,
      totalExpense,
      net,
      avgIncome: Math.round(totalIncome / count),
      avgExpense: Math.round(totalExpense / count),
      savingsRate,
    };
  }, [dualMonthlyData]);

  // Category & Tag breakdown across ALL selected months
  const { categoryBreakdown, tagBreakdown } = useMemo(() => {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const tagMap = new Map(tags.map((t) => [t.id, t]));
    const catTotals = new Map<string, number>();
    const tagTotals = new Map<string, number>();

    const inSelectedRanges = (isoDate: string) =>
      orderedSelectedRanges.some((r) => isoDate >= r.start && isoDate <= r.end);

    for (const tx of transactions) {
      if (tx.excludeFromReport || tx.type !== breakdownKind) continue;
      if (!inSelectedRanges(tx.date)) continue;

      if (tx.splits?.length) {
        for (const sp of tx.splits) {
          const cat = catMap.get(sp.categoryId);
          const rootId = cat?.parentId || cat?.id || "other";
          catTotals.set(rootId, (catTotals.get(rootId) || 0) + sp.amount);
        }
      } else {
        const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
        const rootId = cat?.parentId || cat?.id || "other";
        catTotals.set(rootId, (catTotals.get(rootId) || 0) + tx.amount);
      }

      for (const tid of tx.tagIds || []) {
        tagTotals.set(tid, (tagTotals.get(tid) || 0) + tx.amount);
      }
    }

    const total = Array.from(catTotals.values()).reduce((a, b) => a + b, 0);
    const categoryBreakdown = Array.from(catTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id, amount]) => {
        const cat = catMap.get(id);
        return {
          id,
          name: cat?.name || "Khác",
          icon: cat?.icon || "Tag",
          color: cat?.color || "#64748b",
          amount,
          percent: total > 0 ? Math.round((amount / total) * 100) : 0,
        };
      });

    const tagBreakdown = Array.from(tagTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id, amount]) => {
        const tag = tagMap.get(id);
        return {
          id,
          name: tag?.name || id,
          color: tag?.color || "#64748b",
          amount,
        };
      });

    return { categoryBreakdown, tagBreakdown };
  }, [transactions, categories, tags, orderedSelectedRanges, breakdownKind]);

  const handleDownloadCsv = async () => {
    setExporting("csv");
    try {
      const selectedTx = transactions
        .filter((tx) => orderedSelectedRanges.some((r) => tx.date >= r.start && tx.date <= r.end))
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      const mode = await exportTransactionsCSV(selectedTx, `${selectedMonths.length}thang`);
      onToast?.(
        mode === "shared"
          ? `Đã mở chia sẻ/lưu CSV (${selectedTx.length} giao dịch)!`
          : `Đã tải tệp CSV (${selectedTx.length} giao dịch)!`
      );
    } catch {
      onToast?.("Không thể xuất tệp CSV lúc này.");
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadPng = async () => {
    setExporting("png");
    try {
      const mode = await exportAnalyticsReportPNG({
        title: `Tổng hợp ${selectedMonths.length} tháng`,
        subtitle: `${orderedSelectedRanges[0]?.shortLabel || ""} – ${orderedSelectedRanges[orderedSelectedRanges.length - 1]?.shortLabel || ""}`,
        privacyMode: settings.privacyMode,
        totalIncome: aggregateStats.totalIncome,
        totalExpense: aggregateStats.totalExpense,
        net: aggregateStats.net,
        savingsRate: aggregateStats.savingsRate,
        monthlyRows: dualMonthlyData.map((r) => ({
          label: r.label,
          income: r.income,
          expense: r.expense,
          net: r.net,
        })),
        topCategories: categoryBreakdown.slice(0, 5).map((c) => ({
          name: c.name,
          color: c.color,
          amount: c.amount,
          percent: c.percent,
        })),
      });
      onToast?.(
        mode === "shared"
          ? "Đã mở menu lưu ảnh về Máy / chia sẻ PNG!"
          : "Đã tải ảnh báo cáo PNG sắc nét!"
      );
    } catch {
      onToast?.("Không thể xuất ảnh báo cáo PNG lúc này.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <header className="flex items-center justify-between pt-1 gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight">Phân tích Đa Tháng</h1>
          <p className="text-xs truncate" style={{ color: "var(--theme-muted)" }}>
            Chọn nhiều tháng tùy ý để đối chiếu Dual Thu – Chi
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAiAdvisor}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold shadow-sm shrink-0 whitespace-nowrap"
          style={{
            backgroundColor: "var(--theme-primary)",
            color: "var(--theme-on-primary)",
          }}
        >
          <Bot className="w-3.5 h-3.5 shrink-0" />
          Hỏi AI
        </button>
      </header>

      {/* Quick Export Bar: Download PNG Report Image & Download CSV */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={exporting !== null}
          onClick={() => void handleDownloadPng()}
          className="py-2.5 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          style={{
            backgroundColor: "var(--theme-soft)",
            borderColor: "var(--theme-primary)",
            color: "var(--theme-primary-strong)",
          }}
        >
          <ImageDown className="w-4 h-4 shrink-0" />
          {exporting === "png" ? "Đang tạo ảnh..." : "Tải ảnh báo cáo PNG"}
        </button>
        <button
          type="button"
          disabled={exporting !== null}
          onClick={() => void handleDownloadCsv()}
          className="py-2.5 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          style={{
            backgroundColor: "var(--theme-card)",
            borderColor: "var(--theme-border)",
            color: "var(--theme-ink)",
          }}
        >
          <FileText className="w-4 h-4 shrink-0" style={{ color: "var(--theme-primary)" }} />
          {exporting === "csv" ? "Đang xuất..." : `Tải CSV (${selectedMonths.length}T)`}
        </button>
      </div>

      {/* Multi-Month Picker Card */}
      <section
        className="rounded-3xl p-4 border space-y-3"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold">
            Đang chọn {selectedMonths.length} tháng
          </span>
          <div className="flex gap-1.5">
            {[
              { label: "3T", count: 3 },
              { label: "6T", count: 6 },
              { label: "12T", count: 12 },
            ].map((p) => {
              const isPreset =
                selectedMonths.length === p.count &&
                availableMonths.slice(-p.count).every((m) => selectedMonths.includes(m.key));
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p.count)}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors"
                  style={{
                    backgroundColor: isPreset ? "var(--theme-primary)" : "var(--theme-surface)",
                    color: isPreset ? "var(--theme-on-primary)" : "var(--theme-muted)",
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tappable individual month pills */}
        <div className="grid grid-cols-4 gap-1.5">
          {availableMonths.map((m) => {
            const active = selectedMonths.includes(m.key);
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => toggleMonth(m.key)}
                className="flex items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-bold border transition-all"
                style={{
                  backgroundColor: active ? "var(--theme-soft)" : "var(--theme-surface)",
                  borderColor: active ? "var(--theme-primary)" : "transparent",
                  color: active ? "var(--theme-primary-strong)" : "var(--theme-muted)",
                }}
              >
                {active ? <Check className="w-3 h-3 shrink-0" /> : null}
                <span>{m.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Aggregate KPI Cards across selected months */}
      <section className="grid grid-cols-3 gap-2">
        <div
          className="rounded-2xl p-3 border"
          style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
        >
          <div className="flex items-center gap-1 text-[10px] font-bold" style={{ color: "var(--finance-income)" }}>
            <ArrowDownLeft className="w-3 h-3" />
            TỔNG THU
          </div>
          <div className="text-sm font-extrabold mt-1" style={{ color: "var(--finance-income)" }}>
            <AmountText amount={aggregateStats.totalIncome} privacyMode={settings.privacyMode} compact />
          </div>
          <div className="text-[10px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
            TB <AmountText amount={aggregateStats.avgIncome} privacyMode={settings.privacyMode} compact />/th
          </div>
        </div>

        <div
          className="rounded-2xl p-3 border"
          style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
        >
          <div className="flex items-center gap-1 text-[10px] font-bold" style={{ color: "var(--finance-expense)" }}>
            <ArrowUpRight className="w-3 h-3" />
            TỔNG CHI
          </div>
          <div className="text-sm font-extrabold mt-1" style={{ color: "var(--finance-expense)" }}>
            <AmountText amount={aggregateStats.totalExpense} privacyMode={settings.privacyMode} compact />
          </div>
          <div className="text-[10px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
            TB <AmountText amount={aggregateStats.avgExpense} privacyMode={settings.privacyMode} compact />/th
          </div>
        </div>

        <div
          className="rounded-2xl p-3 border"
          style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
        >
          <div className="text-[10px] font-bold" style={{ color: "var(--theme-primary)" }}>
            TIẾT KIỆM
          </div>
          <div className="text-sm font-extrabold mt-1 tabular-nums">
            {aggregateStats.savingsRate}%
          </div>
          <div className="text-[10px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
            Ròng <AmountText amount={aggregateStats.net} privacyMode={settings.privacyMode} compact showSign />
          </div>
        </div>
      </section>

      {/* Dual Income vs Expense Interactive Chart */}
      <section
        className="rounded-3xl p-4 border space-y-3"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold">Biến động Dual Thu – Chi</h2>
            <p className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
              So sánh song song Thu nhập, Chi tiêu & Dòng tiền ròng
            </p>
          </div>
          <div className="flex gap-1 p-1 rounded-xl" style={{ backgroundColor: "var(--theme-surface)" }}>
            <button
              type="button"
              onClick={() => setChartStyle("dual-bar")}
              aria-label="Biểu đồ cột kép"
              className="p-1.5 rounded-lg"
              style={{
                backgroundColor: chartStyle === "dual-bar" ? "var(--theme-primary)" : "transparent",
                color: chartStyle === "dual-bar" ? "var(--theme-on-primary)" : "var(--theme-muted)",
              }}
            >
              <BarChart3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setChartStyle("dual-line")}
              aria-label="Biểu đồ đường kép"
              className="p-1.5 rounded-lg"
              style={{
                backgroundColor: chartStyle === "dual-line" ? "var(--theme-primary)" : "transparent",
                color: chartStyle === "dual-line" ? "var(--theme-on-primary)" : "var(--theme-muted)",
              }}
            >
              <LineChartIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 text-[11px] font-semibold">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: "var(--finance-income)" }} />
            Thu nhập
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: "var(--finance-expense)" }} />
            Chi tiêu
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-1 rounded-full" style={{ backgroundColor: "var(--theme-primary)" }} />
            Dòng tiền ròng
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dualMonthlyData} margin={{ top: 10, right: 8, left: -12, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" vertical={false} />
              <XAxis
                dataKey="label"
                interval={dualMonthlyData.length <= 8 ? 0 : "preserveStartEnd"}
                tickFormatter={(val: string) =>
                  dualMonthlyData.length > 6 ? val.split("/")[0] : val
                }
                tick={{ fontSize: 10, fill: "var(--theme-muted)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={48}
                tickFormatter={(v: number) =>
                  settings.privacyMode ? "••" : formatMoney(v, "VND", true)
                }
                tick={{ fontSize: 10, fill: "var(--theme-muted)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--theme-card)",
                  borderColor: "var(--theme-border)",
                  borderRadius: "14px",
                  fontSize: "12px",
                  color: "var(--theme-ink)",
                }}
                formatter={(value: number, name: string) => [
                  settings.privacyMode ? "••••••" : formatMoney(value),
                  name === "income" ? "Thu nhập" : name === "expense" ? "Chi tiêu" : "Dòng tiền ròng",
                ]}
              />

              {chartStyle === "dual-bar" ? (
                <Bar
                  dataKey="income"
                  name="income"
                  fill="var(--finance-income)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={18}
                  isAnimationActive={false}
                />
              ) : null}
              {chartStyle === "dual-bar" ? (
                <Bar
                  dataKey="expense"
                  name="expense"
                  fill="var(--finance-expense)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={18}
                  isAnimationActive={false}
                />
              ) : null}
              {chartStyle === "dual-line" ? (
                <Line
                  type="monotone"
                  dataKey="income"
                  name="income"
                  stroke="var(--finance-income)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "var(--finance-income)" }}
                  isAnimationActive={false}
                />
              ) : null}
              {chartStyle === "dual-line" ? (
                <Line
                  type="monotone"
                  dataKey="expense"
                  name="expense"
                  stroke="var(--finance-expense)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "var(--finance-expense)" }}
                  isAnimationActive={false}
                />
              ) : null}
              <Line
                type="monotone"
                dataKey="net"
                name="net"
                stroke="var(--theme-primary)"
                strokeWidth={chartStyle === "dual-bar" ? 2.5 : 2}
                strokeDasharray={chartStyle === "dual-line" ? "4 4" : undefined}
                dot={
                  chartStyle === "dual-bar"
                    ? { r: 3.5, fill: "var(--theme-card)", strokeWidth: 2, stroke: "var(--theme-primary)" }
                    : false
                }
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Month-by-Month Dual Breakdown Table */}
        <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: "var(--theme-border)" }}>
          <div className="grid grid-cols-12 text-[10px] font-bold px-2" style={{ color: "var(--theme-muted)" }}>
            <span className="col-span-3">KỲ THÁNG</span>
            <span className="col-span-3 text-right">THU</span>
            <span className="col-span-3 text-right">CHI</span>
            <span className="col-span-3 text-right">RÒNG</span>
          </div>
          {[...dualMonthlyData].reverse().map((row) => (
            <div
              key={row.key}
              className="grid grid-cols-12 items-center text-xs px-2.5 py-2 rounded-xl"
              style={{ backgroundColor: "var(--theme-surface)" }}
            >
              <div className="col-span-3 flex items-center gap-1 font-bold">
                <span>{row.label}</span>
                {row.expenseDeltaPct !== null ? (
                  <span
                    className="text-[9px] px-1 py-0.5 rounded font-bold flex items-center"
                    style={{
                      backgroundColor:
                        row.expenseDeltaPct > 0
                          ? "var(--finance-expense-soft)"
                          : "var(--finance-income-soft)",
                      color:
                        row.expenseDeltaPct > 0
                          ? "var(--finance-expense)"
                          : "var(--finance-income)",
                    }}
                  >
                    {row.expenseDeltaPct > 0 ? (
                      <TrendingUp className="w-2.5 h-2.5 mr-0.5" />
                    ) : (
                      <TrendingDown className="w-2.5 h-2.5 mr-0.5" />
                    )}
                    {Math.abs(row.expenseDeltaPct)}%
                  </span>
                ) : null}
              </div>
              <div className="col-span-3 text-right font-bold" style={{ color: "var(--finance-income)" }}>
                <AmountText amount={row.income} privacyMode={settings.privacyMode} compact />
              </div>
              <div className="col-span-3 text-right font-bold" style={{ color: "var(--finance-expense)" }}>
                <AmountText amount={row.expense} privacyMode={settings.privacyMode} compact />
              </div>
              <div
                className="col-span-3 text-right font-extrabold"
                style={{
                  color: row.net >= 0 ? "var(--finance-income)" : "var(--finance-expense)",
                }}
              >
                <AmountText amount={row.net} privacyMode={settings.privacyMode} compact showSign />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Category Donut & Breakdown across Selected Months */}
      <section
        className="rounded-3xl p-4 border space-y-3"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Cơ cấu hạng mục ({selectedMonths.length} tháng)</h2>
          <div className="flex gap-1 p-0.5 rounded-xl" style={{ backgroundColor: "var(--theme-surface)" }}>
            <button
              type="button"
              onClick={() => setBreakdownKind("expense")}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
              style={{
                backgroundColor: breakdownKind === "expense" ? "var(--finance-expense)" : "transparent",
                color: breakdownKind === "expense" ? "#ffffff" : "var(--theme-muted)",
              }}
            >
              Chi
            </button>
            <button
              type="button"
              onClick={() => setBreakdownKind("income")}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
              style={{
                backgroundColor: breakdownKind === "income" ? "var(--finance-income)" : "transparent",
                color: breakdownKind === "income" ? "#ffffff" : "var(--theme-muted)",
              }}
            >
              Thu
            </button>
          </div>
        </div>

        {categoryBreakdown.length === 0 ? (
          <p className="text-xs text-center py-6" style={{ color: "var(--theme-muted)" }}>
            Không có giao dịch trong các tháng đã chọn.
          </p>
        ) : (
          <>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={2}
                  >
                    {categoryBreakdown.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--theme-card)",
                      borderColor: "var(--theme-border)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                    formatter={(val: number) => [
                      settings.privacyMode ? "••••••" : formatMoney(val),
                      "Số tiền",
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2">
              {categoryBreakdown.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${item.color}20`, color: item.color }}
                    >
                      <AppIcon name={item.icon} className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-semibold truncate">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="text-[11px] font-bold px-1.5 py-0.5 rounded-md tabular-nums"
                      style={{ backgroundColor: "var(--theme-surface)", color: "var(--theme-muted)" }}
                    >
                      {item.percent}%
                    </span>
                    <span className="font-extrabold">
                      <AmountText amount={item.amount} privacyMode={settings.privacyMode} compact />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Tag breakdown pills */}
        {tagBreakdown.length > 0 ? (
          <div className="pt-3 border-t space-y-2" style={{ borderColor: "var(--theme-border)" }}>
            <div className="text-xs font-bold" style={{ color: "var(--theme-muted)" }}>
              Theo Nhãn (Tags)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {tagBreakdown.map((t) => (
                <span
                  key={t.id}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5"
                  style={{ backgroundColor: `${t.color}18`, color: t.color }}
                >
                  #{t.name}
                  <AmountText amount={t.amount} privacyMode={settings.privacyMode} compact />
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
