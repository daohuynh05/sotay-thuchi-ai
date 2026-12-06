"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  Check,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { AiAssistantIllustration } from "@/components/illustrations/ThemeIllustrations";
import { addMultipleTransactions } from "@/lib/db";
import { formatMoney, nowTimeHHmm, todayISO } from "@/lib/format";
import type { Category, ParsedAiTransaction, Wallet } from "@/lib/types";

interface AiQuickEntrySheetProps {
  open: boolean;
  initialMode?: "chat" | "scan";
  onClose: () => void;
  wallets: Wallet[];
  categories: Category[];
  onSaved?: (msg: string) => void;
}

const SAMPLE_PROMPTS = [
  "Ăn phở bò sáng 55k tiền mặt, cà phê 35k momo",
  "Đổ xăng 70k, đi siêu thị WinMart 420k vcb",
  "Nhận lương freelance 3.5tr vào ngân hàng VCB",
];

export function AiQuickEntrySheet({
  open,
  initialMode = "chat",
  onClose,
  wallets,
  categories,
  onSaved,
}: AiQuickEntrySheetProps) {
  const [mode, setMode] = useState<"chat" | "scan">(initialMode);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [parsedList, setParsedList] = useState<ParsedAiTransaction[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setNotice(null);
    }
  }, [open, initialMode]);

  const matchWalletId = (name?: string) => {
    if (!name) return wallets[0]?.id || "";
    const lower = name.toLowerCase();
    const found = wallets.find(
      (w) => w.name.toLowerCase().includes(lower) || lower.includes(w.name.toLowerCase())
    );
    return found?.id || wallets[0]?.id || "";
  };

  const matchCategoryId = (name: string, kind: "expense" | "income") => {
    const lower = name.toLowerCase();
    const exact = categories.find((c) => c.kind === kind && c.name.toLowerCase() === lower);
    if (exact) return exact.id;
    const partial = categories.find(
      (c) =>
        c.kind === kind &&
        (c.name.toLowerCase().includes(lower) || lower.includes(c.name.toLowerCase()))
    );
    if (partial) return partial.id;
    return categories.find((c) => c.kind === kind)?.id || "";
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRec) {
      setError("Trình duyệt hiện tại chưa hỗ trợ nhập giọng nói (Web Speech API). Hãy gõ trực tiếp nhé!");
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRec as any)();
    recognition.lang = "vi-VN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    setError(null);

    recognition.onresult = (event: { results: { transcript: string }[][] }) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInputText((prev) => (prev ? `${prev}, ${transcript}` : transcript));
      }
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      setError("Không nghe rõ giọng nói. Vui lòng thử lại.");
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleParseText = async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    if (!text) return;
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/ai/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          today: todayISO(),
          wallets: wallets.map((w) => w.name),
          categories: categories.map((c) => ({ name: c.name, kind: c.kind })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể phân tích câu này.");
        return;
      }
      if (data.notice) setNotice(data.notice);
      if (!data.transactions || data.transactions.length === 0) {
        setError("Chưa nhận diện được khoản tiền nào. Hãy ghi rõ số tiền (VD: 55k, 1.2tr).");
        return;
      }
      setParsedList(data.transactions);
    } catch {
      setError("Lỗi kết nối máy chủ AI.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelected = async (file: File) => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      setPreviewImg(dataUrl);
      const [header, base64] = dataUrl.split(",");
      const mimeType = header.match(/data:(.*?);base64/)?.[1] || file.type || "image/jpeg";

      const res = await fetch("/api/ai/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          today: todayISO(),
          wallets: wallets.map((w) => w.name),
          categories: categories.map((c) => ({ name: c.name, kind: c.kind })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đọc hóa đơn.");
        return;
      }
      if (data.transactions?.length) {
        setParsedList(data.transactions);
        if (data.summary) setNotice(data.summary);
      } else {
        setError("AI chưa tìm thấy tổng tiền rõ ràng trên ảnh.");
      }
    } catch {
      setError("Không thể xử lý hình ảnh đã chọn.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSaveAll = async () => {
    if (parsedList.length === 0) return;
    setLoading(true);
    try {
      const nowTime = nowTimeHHmm();
      await addMultipleTransactions(
        parsedList.map((item) => {
          const kind = item.type === "income" ? "income" : "expense";
          return {
            type: kind,
            amount: Math.max(0, Math.round(item.amount)),
            walletId: matchWalletId(item.walletName),
            categoryId: matchCategoryId(item.categoryName, kind),
            tagIds: [],
            note: item.note || item.categoryName,
            date: item.date || todayISO(),
            time: nowTime,
            source: mode === "scan" ? "ai-scan" : "ai-chat",
          };
        })
      );
      onSaved?.(`AI đã lưu thành công ${parsedList.length} giao dịch!`);
      setParsedList([]);
      setInputText("");
      setPreviewImg(null);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Nhập nhanh bằng Gemini AI"
      subtitle="Chat/giọng nói tiếng Việt hoặc quét ảnh hóa đơn"
    >
      <div className="space-y-4">
        {/* Theme-reactive AI illustration banner */}
        <div
          className="rounded-2xl p-3.5 flex items-center gap-3 border"
          style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
        >
          <AiAssistantIllustration className="w-20 h-16 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--theme-primary)" }} />
              Tách nhiều khoản trong 1 câu
            </div>
            <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: "var(--theme-muted)" }}>
              Gõ tự nhiên như nhắn tin hoặc tải ảnh bill chuyển khoản, AI tự nhận diện số tiền, ví và hạng mục.
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl" style={{ backgroundColor: "var(--theme-surface)" }}>
          <button
            type="button"
            onClick={() => setMode("chat")}
            className="py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
            style={{
              backgroundColor: mode === "chat" ? "var(--theme-primary)" : "transparent",
              color: mode === "chat" ? "var(--theme-on-primary)" : "var(--theme-muted)",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Chat & Giọng nói
          </button>
          <button
            type="button"
            onClick={() => setMode("scan")}
            className="py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
            style={{
              backgroundColor: mode === "scan" ? "var(--theme-primary)" : "transparent",
              color: mode === "scan" ? "var(--theme-on-primary)" : "var(--theme-muted)",
            }}
          >
            <Camera className="w-3.5 h-3.5" />
            Quét Bill / Ảnh CK
          </button>
        </div>

        {mode === "chat" ? (
          <div className="space-y-3">
            <div
              className="rounded-2xl p-3 border"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            >
              <textarea
                rows={3}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder='VD: "Sáng ăn phở 55k tiền mặt, trà sữa 45k momo, đổ xăng 70k"'
                className="w-full bg-transparent text-sm outline-none resize-none"
              />
              <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--theme-border)" }}>
                <button
                  type="button"
                  onClick={handleVoiceInput}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"
                  style={{
                    backgroundColor: listening ? "var(--finance-expense)" : "var(--theme-card)",
                    color: listening ? "#ffffff" : "var(--theme-ink)",
                  }}
                >
                  {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {listening ? "Đang nghe..." : "Nói tiếng Việt"}
                </button>

                <button
                  type="button"
                  disabled={loading || !inputText.trim()}
                  onClick={() => void handleParseText()}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--theme-primary)",
                    color: "var(--theme-on-primary)",
                  }}
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Phân tích AI
                </button>
              </div>
            </div>

            {/* Sample Prompt Chips */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold" style={{ color: "var(--theme-muted)" }}>
                Thử nhanh câu mẫu:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setInputText(sample);
                      void handleParseText(sample);
                    }}
                    className="text-left text-[11px] px-2.5 py-1.5 rounded-xl border transition-colors"
                    style={{
                      backgroundColor: "var(--theme-card)",
                      borderColor: "var(--theme-border)",
                      color: "var(--theme-ink)",
                    }}
                  >
                    “{sample}”
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Receipt / Transfer Screenshot OCR */
          <div className="space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileSelected(file);
              }}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => fileRef.current?.click()}
              className="w-full py-8 px-4 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 transition-colors"
              style={{
                borderColor: "var(--theme-primary)",
                backgroundColor: "var(--theme-soft)",
                color: "var(--theme-primary-strong)",
              }}
            >
              {loading ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : (
                <Upload className="w-7 h-7" />
              )}
              <span className="text-sm font-bold">
                {loading ? "Gemini AI đang đọc hóa đơn..." : "Chụp hóa đơn hoặc chọn ảnh chuyển khoản"}
              </span>
              <span className="text-[11px] opacity-80">
                Hỗ trợ hóa đơn siêu thị, quán ăn, ảnh chụp VCB / Techcombank / MB / MoMo
              </span>
            </button>

            {previewImg ? (
              <img
                src={previewImg}
                alt="Ảnh hóa đơn đang quét"
                className="w-full max-h-44 object-contain rounded-2xl border"
                style={{ borderColor: "var(--theme-border)" }}
              />
            ) : null}
          </div>
        )}

        {/* Notice / Error */}
        {notice ? (
          <div
            className="text-xs p-3 rounded-xl border"
            style={{
              backgroundColor: "var(--theme-soft)",
              borderColor: "var(--theme-primary)",
              color: "var(--theme-primary-strong)",
            }}
          >
            {notice}
          </div>
        ) : null}

        {error ? (
          <div
            className="text-xs p-3 rounded-xl"
            style={{
              backgroundColor: "var(--finance-expense-soft)",
              color: "var(--finance-expense)",
            }}
          >
            {error}
          </div>
        ) : null}

        {/* Parsed Preview Cards */}
        {parsedList.length > 0 ? (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">
                Kết quả AI nhận diện ({parsedList.length} giao dịch)
              </span>
              <button
                type="button"
                onClick={() => setParsedList([])}
                className="text-[11px] font-semibold"
                style={{ color: "var(--theme-muted)" }}
              >
                Xóa hết
              </button>
            </div>

            {parsedList.map((item, idx) => (
              <div
                key={idx}
                className="p-3 rounded-2xl border space-y-2"
                style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={item.note}
                    onChange={(e) =>
                      setParsedList((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x))
                      )
                    }
                    className="flex-1 bg-transparent text-xs font-bold outline-none"
                  />
                  <span
                    className="text-sm font-extrabold tabular-nums shrink-0"
                    style={{
                      color:
                        item.type === "income"
                          ? "var(--finance-income)"
                          : "var(--finance-expense)",
                    }}
                  >
                    {item.type === "income" ? "+" : "-"}
                    {formatMoney(item.amount)}
                  </span>
                  <button
                    type="button"
                    aria-label="Bỏ giao dịch này"
                    onClick={() => setParsedList((prev) => prev.filter((_, i) => i !== idx))}
                    style={{ color: "var(--theme-muted)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span
                    className="px-2 py-0.5 rounded-lg font-semibold"
                    style={{ backgroundColor: "var(--theme-card)" }}
                  >
                    {item.categoryName}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-lg font-semibold"
                    style={{ backgroundColor: "var(--theme-card)" }}
                  >
                    {item.walletName || wallets[0]?.name}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-lg"
                    style={{ backgroundColor: "var(--theme-card)", color: "var(--theme-muted)" }}
                  >
                    {item.date}
                  </span>
                </div>
              </div>
            ))}

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleConfirmSaveAll()}
              className="w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm"
              style={{
                backgroundColor: "var(--theme-primary)",
                color: "var(--theme-on-primary)",
              }}
            >
              <Check className="w-4 h-4" />
              Lưu tất cả ({parsedList.length} giao dịch)
            </button>
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}
