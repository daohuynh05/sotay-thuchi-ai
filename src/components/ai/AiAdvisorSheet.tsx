"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Info,
  Lightbulb,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { SimpleMarkdown } from "@/components/ui/SimpleMarkdown";
import { AiAssistantIllustration } from "@/components/illustrations/ThemeIllustrations";
import {
  getFiscalMonthKeyForDate,
  getFiscalPeriodRange,
  shiftMonthKey,
  todayISO,
} from "@/lib/format";
import type {
  AiAdvisorHighlight,
  AiAdvisorStructuredReply,
} from "@/app/api/ai/chat/route";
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
  structured?: AiAdvisorStructuredReply;
}

const PRESET_QUESTIONS = [
  "Kỳ này mình tiêu nhiều nhất vào khoản nào?",
  "So sánh biến động thu chi 3 tháng gần đây của mình",
  "Có khoản chi nào bất thường hoặc vượt ngân sách không?",
  "Gợi ý 3 cách tiết kiệm thêm 2 triệu mỗi tháng từ dữ liệu của mình",
];

function getToneStyles(tone: AiAdvisorHighlight["tone"]) {
  switch (tone) {
    case "positive":
      return {
        bg: "var(--finance-income-soft)",
        color: "var(--finance-income)",
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
      };
    case "negative":
      return {
        bg: "var(--finance-expense-soft)",
        color: "var(--finance-expense)",
        icon: <TrendingDown className="w-3.5 h-3.5 shrink-0" />,
      };
    case "warning":
      return {
        bg: "var(--finance-warning-soft)",
        color: "var(--finance-warning)",
        icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
      };
    default:
      return {
        bg: "var(--theme-soft)",
        color: "var(--theme-primary-strong)",
        icon: <Info className="w-3.5 h-3.5 shrink-0" />,
      };
  }
}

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
  const bottomRef = useRef<HTMLDivElement>(null);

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
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 60);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
          context: financialContext,
        }),
      });
      const data = await res.json();
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content: res.ok
            ? data.answer || ""
            : data.error || "Không thể kết nối trợ lý AI lúc này.",
          structured: res.ok ? data.structured : undefined,
        },
      ]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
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
      subtitle="Phân tích trực quan bằng thẻ KPI & gợi ý từ dữ liệu thật của bạn"
    >
      <div className="flex flex-col space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center text-center py-2 space-y-3">
            <AiAssistantIllustration className="w-32 h-24" />
            <div>
              <div className="text-sm font-extrabold">Chào {settings.userName}! Bạn muốn phân tích gì?</div>
              <p className="text-xs mt-1" style={{ color: "var(--theme-muted)" }}>
                Mình sẽ tổng hợp thẻ chỉ số KPI, xu hướng nhiều tháng và mẹo tiết kiệm cụ thể cho bạn.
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
          <div className="space-y-3.5">
            {messages.map((m, idx) => {
              const isLatestAssistant =
                m.role === "assistant" && idx === messages.length - 1 && !loading;

              if (m.role === "user") {
                return (
                  <div key={idx} className="flex justify-end">
                    <div
                      className="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-br-md text-xs font-semibold leading-relaxed shadow-xs"
                      style={{
                        backgroundColor: "var(--theme-primary)",
                        color: "var(--theme-on-primary)",
                      }}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              }

              const st = m.structured;
              if (!st) {
                return (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl rounded-bl-md border"
                    style={{
                      backgroundColor: "var(--theme-surface)",
                      borderColor: "var(--theme-border)",
                    }}
                  >
                    <SimpleMarkdown content={m.content} />
                  </div>
                );
              }

              return (
                <div key={idx} className="space-y-2.5">
                  <div
                    className="p-3.5 rounded-3xl rounded-tl-md border space-y-3"
                    style={{
                      backgroundColor: "var(--theme-surface)",
                      borderColor: "var(--theme-border)",
                    }}
                  >
                    {/* Headline */}
                    <div className="flex items-start gap-2">
                      <span
                        className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          backgroundColor: "var(--theme-primary)",
                          color: "var(--theme-on-primary)",
                        }}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </span>
                      <div className="text-xs font-extrabold leading-snug pt-0.5">
                        {st.headline}
                      </div>
                    </div>

                    {/* KPI Highlight Mini-Cards */}
                    {st.highlights.length > 0 ? (
                      <div
                        className={`grid gap-2 ${
                          st.highlights.length === 1 ? "grid-cols-1" : "grid-cols-2"
                        }`}
                      >
                        {st.highlights.map((h, hi) => {
                          const tone = getToneStyles(h.tone);
                          return (
                            <div
                              key={hi}
                              className={`p-2.5 rounded-2xl space-y-0.5 ${
                                st.highlights.length === 3 && hi === 2 ? "col-span-2" : ""
                              }`}
                              style={{ backgroundColor: tone.bg }}
                            >
                              <div
                                className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide"
                                style={{ color: tone.color }}
                              >
                                {tone.icon}
                                <span className="truncate">{h.label}</span>
                              </div>
                              <div
                                className="text-sm font-extrabold tabular-nums leading-tight"
                                style={{ color: tone.color }}
                              >
                                {h.value}
                              </div>
                              {h.sub ? (
                                <div
                                  className="text-[10px] leading-snug opacity-85"
                                  style={{ color: "var(--theme-ink)" }}
                                >
                                  {h.sub}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Clean Markdown Analysis Body */}
                    {st.analysisMarkdown ? (
                      <div
                        className="pt-1 border-t"
                        style={{ borderColor: "var(--theme-border)" }}
                      >
                        <SimpleMarkdown content={st.analysisMarkdown} />
                      </div>
                    ) : null}

                    {/* Action Tips Box */}
                    {st.actionTips.length > 0 ? (
                      <div
                        className="p-3 rounded-2xl border space-y-1.5"
                        style={{
                          backgroundColor: "var(--theme-soft)",
                          borderColor: "var(--theme-primary)",
                        }}
                      >
                        <div
                          className="flex items-center gap-1.5 text-[11px] font-extrabold"
                          style={{ color: "var(--theme-primary-strong)" }}
                        >
                          <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                          Gợi ý hành động ngay
                        </div>
                        <ul className="space-y-1">
                          {st.actionTips.map((tip, ti) => (
                            <li
                              key={ti}
                              className="text-[11px] leading-relaxed flex items-start gap-1.5"
                              style={{ color: "var(--theme-ink)" }}
                            >
                              <span
                                className="font-extrabold shrink-0"
                                style={{ color: "var(--theme-primary-strong)" }}
                              >
                                {ti + 1}.
                              </span>
                              <span>{tip.replace(/\*\*/g, "")}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  {/* 1-Tap Follow-Up Question Chips */}
                  {isLatestAssistant && st.followUpQuestions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pl-1">
                      {st.followUpQuestions.map((fq, fi) => (
                        <button
                          key={fi}
                          type="button"
                          onClick={() => void askQuestion(fq)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors"
                          style={{
                            backgroundColor: "var(--theme-card)",
                            borderColor: "var(--theme-border)",
                            color: "var(--theme-primary-strong)",
                          }}
                        >
                          <span>{fq}</span>
                          <ArrowUpRight className="w-3 h-3 shrink-0" />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {loading ? (
              <div
                className="flex items-center gap-2 p-3 rounded-2xl text-xs font-semibold"
                style={{ backgroundColor: "var(--theme-surface)", color: "var(--theme-muted)" }}
              >
                <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: "var(--theme-primary)" }} />
                <span>Gemini AI đang tổng hợp thẻ phân tích...</span>
              </div>
            ) : null}
            <div ref={bottomRef} />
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
          {messages.length > 0 ? (
            <button
              type="button"
              onClick={() => setMessages([])}
              aria-label="Hội thoại mới"
              title="Hội thoại mới"
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: "var(--theme-surface)",
                borderColor: "var(--theme-border)",
                color: "var(--theme-muted)",
              }}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          ) : null}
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
