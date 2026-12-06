"use client";

import React, { useMemo, useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { AiAssistantIllustration } from "@/components/illustrations/ThemeIllustrations";
import {
  getFiscalMonthKeyForDate,
  getFiscalPeriodRange,
  shiftMonthKey,
  todayISO,
} from "@/lib/format";
import type { AppSettings, Budget, Category, Transaction, Wallet } from "@/lib/types";

interface AiAdvisorSheetProps {
  open: boolean;
  onClose: () => void;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  settings: AppSettings;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

const PRESET_QUESTIONS = [
  "Kỳ này mình tiêu nhiều nhất vào khoản nào?",
  "So sánh biến động thu chi 3 tháng gần đây của mình",
  "Có khoản chi nào bất thường hoặc vượt ngân sách không?",
  "Gợi ý 3 cách tiết kiệm thêm 2 triệu mỗi tháng từ dữ liệu của mình",
];

export function AiAdvisorSheet({
  open,
  onClose,
  wallets,
  categories,
  transactions,
  budgets,
  settings,
}: AiAdvisorSheetProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const financialContext = useMemo(() => {
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const totalBalance = wallets
      .filter((w) => !w.excludeFromTotal && !w.archived)
      .reduce((s, w) => s + w.balance, 0);

    const currentFiscalKey = getFiscalMonthKeyForDate(todayISO(), settings.paydayOfMonth);
    const months = [-5, -4, -3, -2, -1, 0].map((d) => shiftMonthKey(currentFiscalKey, d));

    const monthlySummary = months.map((mk) => {
      const range = getFiscalPeriodRange(mk, settings.paydayOfMonth);
      let income = 0;
      let expense = 0;
      for (const tx of transactions) {
        if (tx.excludeFromReport || tx.date < range.start || tx.date > range.end) continue;
        if (tx.type === "income") income += tx.amount;
        else if (tx.type === "expense") expense += tx.amount;
      }
      return { month: range.shortLabel, income, expense, net: income - expense };
    });

    const currRange = getFiscalPeriodRange(currentFiscalKey, settings.paydayOfMonth);
    const catTotals = new Map<string, number>();
    let currExpense = 0;

    for (const tx of transactions) {
      if (tx.excludeFromReport || tx.type !== "expense") continue;
      if (tx.date < currRange.start || tx.date > currRange.end) continue;
      currExpense += tx.amount;
      if (tx.splits?.length) {
        for (const sp of tx.splits) {
          const name = catMap.get(sp.categoryId) || "Khác";
          catTotals.set(name, (catTotals.get(name) || 0) + sp.amount);
        }
      } else {
        const name = (tx.categoryId && catMap.get(tx.categoryId)) || "Khác";
        catTotals.set(name, (catTotals.get(name) || 0) + tx.amount);
      }
    }

    const topCategoriesCurrentMonth = Array.from(catTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, amount]) => ({
        name,
        amount,
        percent: currExpense > 0 ? Math.round((amount / currExpense) * 100) : 0,
      }));

    const budgetsStatus = budgets.map((b) => {
      let spent = 0;
      for (const tx of transactions) {
        if (tx.excludeFromReport || tx.type !== "expense") continue;
        if (tx.date < currRange.start || tx.date > currRange.end) continue;
        if (tx.splits?.length) {
          for (const sp of tx.splits) {
            if (b.categoryIds.length === 0 || b.categoryIds.includes(sp.categoryId)) {
              spent += sp.amount;
            }
          }
        } else if (
          b.categoryIds.length === 0 ||
          (tx.categoryId && b.categoryIds.includes(tx.categoryId))
        ) {
          spent += tx.amount;
        }
      }
      return {
        name: b.name,
        spent,
        limit: b.amount,
        percent: b.amount > 0 ? Math.round((spent / b.amount) * 100) : 0,
      };
    });

    const recentTransactions = [...transactions]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 20)
      .map((tx) => ({
        date: tx.date,
        type: tx.type,
        amount: tx.amount,
        category: (tx.categoryId && catMap.get(tx.categoryId)) || "",
        note: tx.note,
      }));

    return {
      userName: settings.userName,
      totalBalance,
      paydayOfMonth: settings.paydayOfMonth,
      monthlySummary,
      topCategoriesCurrentMonth,
      budgetsStatus,
      recentTransactions,
    };
  }, [wallets, categories, transactions, budgets, settings]);

  const askQuestion = async (q: string) => {
    const question = q.trim();
    if (!question || loading) return;

    const nextHistory: ChatMsg[] = [...messages, { role: "user", content: question }];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          history: messages,
          context: financialContext,
        }),
      });
      const data = await res.json();
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content: res.ok
            ? data.answer
            : data.error || "Không thể kết nối trợ lý AI lúc này.",
        },
      ]);
    } catch {
      setMessages([
        ...nextHistory,
        { role: "assistant", content: "Lỗi mạng khi kết nối Trợ lý AI." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Trợ lý Tài chính AI"
      subtitle="Phân tích trực tiếp từ dữ liệu chi tiêu trên máy bạn"
    >
      <div className="flex flex-col space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center text-center py-2 space-y-3">
            <AiAssistantIllustration className="w-32 h-24" />
            <div>
              <div className="text-sm font-bold">Chào {settings.userName}! Bạn muốn hỏi gì?</div>
              <p className="text-xs mt-1" style={{ color: "var(--theme-muted)" }}>
                Mình có thể soi xu hướng thu–chi nhiều tháng, kiểm tra ngân sách và gợi ý tối ưu chi tiêu.
              </p>
            </div>
            <div className="w-full space-y-1.5 pt-1">
              {PRESET_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void askQuestion(q)}
                  className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs font-semibold border flex items-center gap-2 transition-colors"
                  style={{
                    backgroundColor: "var(--theme-surface)",
                    borderColor: "var(--theme-border)",
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--theme-primary)" }} />
                  <span>{q}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3 max-h-[52dvh] overflow-y-auto pr-1">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className="max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap"
                  style={{
                    backgroundColor:
                      m.role === "user" ? "var(--theme-primary)" : "var(--theme-surface)",
                    color: m.role === "user" ? "var(--theme-on-primary)" : "var(--theme-ink)",
                  }}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {loading ? (
              <div className="flex items-center gap-2 text-xs" style={{ color: "var(--theme-muted)" }}>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Đang phân tích dữ liệu tài chính...
              </div>
            ) : null}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askQuestion(input);
          }}
          className="flex items-center gap-2 pt-2 border-t"
          style={{ borderColor: "var(--theme-border)" }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi về chi tiêu, ngân sách, xu hướng..."
            className="flex-1 px-3.5 py-2.5 rounded-2xl text-xs border outline-none"
            style={{
              backgroundColor: "var(--theme-surface)",
              borderColor: "var(--theme-border)",
            }}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Gửi câu hỏi"
            className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 disabled:opacity-50"
            style={{
              backgroundColor: "var(--theme-primary)",
              color: "var(--theme-on-primary)",
            }}
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </BottomSheet>
  );
}
