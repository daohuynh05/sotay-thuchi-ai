"use client";

import React, { useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Camera,
  Check,
  FileSpreadsheet,
  ImagePlus,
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
import { nowTimeHHmm, todayISO } from "@/lib/format";
import type { Category, ParsedAiTransaction, Wallet } from "@/lib/types";

export type AiEntryMode = "chat" | "scan" | "file";

interface AiQuickEntrySheetProps {
  open: boolean;
  initialMode?: AiEntryMode;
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

/**
 * Compress large mobile photos/screenshots on an offscreen canvas (max 1500px JPEG)
 * so iPhone 12MP photos upload fast and stay well under Vercel's serverless body limit.
 */
async function compressImageToBase64(file: File): Promise<{
  base64: string;
  mimeType: string;
  previewUrl: string;
}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = dataUrl;
    });

    const maxSide = 1500;
    let { width, height } = img;
    if (width > maxSide || height > maxSide) {
      const ratio = Math.min(maxSide / width, maxSide / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No canvas");
    ctx.drawImage(img, 0, 0, width, height);

    const compressedUrl = canvas.toDataURL("image/jpeg", 0.84);
    const base64 = compressedUrl.split(",")[1] || "";
    return { base64, mimeType: "image/jpeg", previewUrl: compressedUrl };
  } catch {
    const [header, base64] = dataUrl.split(",");
    const mimeType = header.match(/data:(.*?);base64/)?.[1] || file.type || "image/jpeg";
    return { base64, mimeType, previewUrl: dataUrl };
  }
}

/**
 * Reads a CSV or Excel (.xlsx/.xls) file into an array of clean CSV lines.
 */
async function extractTableLines(file: File): Promise<string[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) return [];
    const csv = XLSX.utils.sheet_to_csv(wb.Sheets[firstSheetName]);
    return csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.replace(/,/g, "").trim().length > 0);
  }
  const raw = (await file.text()).replace(/^\uFEFF/, "");
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.replace(/[,;\t]/g, "").trim().length > 0);
}

export function AiQuickEntrySheet({
  open,
  initialMode = "chat",
  onClose,
  wallets,
  categories,
  onSaved,
}: AiQuickEntrySheetProps) {
  const [mode, setMode] = useState<AiEntryMode>(initialMode);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewImgs, setPreviewImgs] = useState<string[]>([]);
  const [selectedFileWallet, setSelectedFileWallet] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [parsedList, setParsedList] = useState<ParsedAiTransaction[]>([]);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const csvFileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setNotice(null);
      setProgressText(null);
      if (!selectedFileWallet && wallets[0]) {
        setSelectedFileWallet(wallets[0].name);
      }
    }
  }, [open, initialMode, wallets, selectedFileWallet]);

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
    setProgressText("Gemini AI đang phân tích câu nhập...");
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
      setProgressText(null);
    }
  };

  const handleImagesSelected = async (fileList: FileList) => {
    const files = Array.from(fileList).slice(0, 5);
    if (files.length === 0) return;

    setError(null);
    setNotice(null);
    setLoading(true);
    const previews: string[] = [];
    const collected: ParsedAiTransaction[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        setProgressText(`Gemini AI đang đọc ảnh ${i + 1}/${files.length}...`);
        const { base64, mimeType, previewUrl } = await compressImageToBase64(files[i]);
        previews.push(previewUrl);
        setPreviewImgs([...previews]);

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
          setError(data.error || `Không thể đọc ảnh thứ ${i + 1}.`);
          continue;
        }
        if (Array.isArray(data.transactions)) {
          collected.push(...data.transactions);
        }
      }

      if (collected.length > 0) {
        setParsedList((prev) => [...prev, ...collected]);
        setNotice(
          `AI đã đọc xong ${files.length} ảnh và trích xuất được ${collected.length} giao dịch. Hãy kiểm tra rồi bấm Lưu tất cả.`
        );
      } else if (!error) {
        setError("AI chưa tìm thấy tổng tiền rõ ràng trên ảnh đã chọn.");
      }
    } catch {
      setError("Không thể xử lý hình ảnh đã chọn.");
    } finally {
      setLoading(false);
      setProgressText(null);
    }
  };

  const handleCsvOrExcelSelected = async (file: File) => {
    setError(null);
    setNotice(null);
    setUploadedFileName(file.name);
    setLoading(true);

    try {
      setProgressText("Đang đọc dữ liệu bảng từ file...");
      const lines = await extractTableLines(file);
      if (lines.length === 0) {
        setError("File trống hoặc không có dòng dữ liệu hợp lệ.");
        return;
      }

      // Keep header line + batch rows (35 rows per Gemini call, max 140 rows = 4 batches)
      const headerLine = lines[0];
      const bodyLines = lines.slice(1, 141);
      const batchSize = 35;
      const batches: string[] = [];

      if (bodyLines.length === 0) {
        batches.push(headerLine);
      } else {
        for (let i = 0; i < bodyLines.length; i += batchSize) {
          batches.push([headerLine, ...bodyLines.slice(i, i + batchSize)].join("\n"));
        }
      }

      const collected: ParsedAiTransaction[] = [];
      for (let b = 0; b < batches.length; b++) {
        setProgressText(
          `Gemini AI đang đọc sao kê lô ${b + 1}/${batches.length} (${Math.min((b + 1) * batchSize, bodyLines.length || 1)} dòng)...`
        );
        const res = await fetch("/api/ai/parse-file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            rowsText: batches[b],
            defaultWalletName: selectedFileWallet || wallets[0]?.name,
            today: todayISO(),
            wallets: wallets.map((w) => w.name),
            categories: categories.map((c) => ({ name: c.name, kind: c.kind })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "AI gặp lỗi khi đọc file sao kê.");
          break;
        }
        if (Array.isArray(data.transactions)) {
          collected.push(...data.transactions);
        }
      }

      if (collected.length > 0) {
        setParsedList(collected);
        const truncatedNote =
          lines.length - 1 > 140 ? " (đã đọc 140 dòng đầu tiên)" : "";
        setNotice(
          `AI đã phân tích "${file.name}"${truncatedNote} và tách ra ${collected.length} giao dịch sẵn sàng điền vào sổ!`
        );
      } else if (!error) {
        setError("AI không tìm thấy giao dịch thu/chi hợp lệ nào trong file này.");
      }
    } catch {
      setError("Không thể đọc định dạng file đã chọn. Hãy thử file .csv hoặc .xlsx.");
    } finally {
      setLoading(false);
      setProgressText(null);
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
            amount: Math.max(0, Math.round(Number(item.amount) || 0)),
            walletId: matchWalletId(item.walletName),
            categoryId: matchCategoryId(item.categoryName, kind),
            tagIds: [],
            note: item.note || item.categoryName,
            date: item.date || todayISO(),
            time: nowTime,
            source: mode === "chat" ? "ai-chat" : "ai-scan",
          };
        })
      );
      onSaved?.(`AI đã điền thành công ${parsedList.length} giao dịch vào sổ!`);
      setParsedList([]);
      setInputText("");
      setPreviewImgs([]);
      setUploadedFileName(null);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="AI Đọc & Điền Thu Chi"
      subtitle="Chat/Giọng nói, Tải ảnh hóa đơn hoặc File CSV/Excel sao kê"
    >
      <div className="space-y-4">
        {/* Theme-reactive AI illustration banner */}
        <div
          className="rounded-2xl p-3 flex items-center gap-3 border"
          style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
        >
          <AiAssistantIllustration className="w-16 h-14 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--theme-primary)" }} />
              Gemini AI tự tách & phân loại
            </div>
            <p className="text-[11px] mt-0.5 leading-snug" style={{ color: "var(--theme-muted)" }}>
              Tải ảnh bill/chuyển khoản hoặc file sao kê CSV/Excel ngân hàng bất kỳ — AI tự hiểu cột, tách khoản và gán hạng mục.
            </p>
          </div>
        </div>

        {/* 3-Tab Mode Switcher: Chat | Ảnh Bill | File CSV/Excel */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl" style={{ backgroundColor: "var(--theme-surface)" }}>
          {(
            [
              { id: "chat" as const, label: "Chat / Nói", icon: <Sparkles className="w-3.5 h-3.5" /> },
              { id: "scan" as const, label: "Ảnh Bill", icon: <Camera className="w-3.5 h-3.5" /> },
              { id: "file" as const, label: "File CSV", icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setMode(t.id);
                setError(null);
              }}
              className="py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-all"
              style={{
                backgroundColor: mode === t.id ? "var(--theme-primary)" : "transparent",
                color: mode === t.id ? "var(--theme-on-primary)" : "var(--theme-muted)",
              }}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* MODE 1: CHAT & VOICE */}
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
        ) : null}

        {/* MODE 2: UPLOAD IMAGES (GALLERY MULTI-SELECT + DIRECT CAMERA) */}
        {mode === "scan" ? (
          <div className="space-y-3">
            {/* Gallery Picker (NO capture attr -> iOS opens Photo Library & supports multiple!) */}
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleImagesSelected(e.target.files);
                e.target.value = "";
              }}
            />
            {/* Direct Camera Picker */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleImagesSelected(e.target.files);
                e.target.value = "";
              }}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => galleryInputRef.current?.click()}
                className="py-5 px-3 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 text-center transition-colors disabled:opacity-60"
                style={{
                  borderColor: "var(--theme-primary)",
                  backgroundColor: "var(--theme-soft)",
                  color: "var(--theme-primary-strong)",
                }}
              >
                <ImagePlus className="w-6 h-6" />
                <span className="text-xs font-extrabold">Chọn ảnh từ Thư viện</span>
                <span className="text-[10px] opacity-80">Chọn 1–5 ảnh CK / hóa đơn</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => cameraInputRef.current?.click()}
                className="py-5 px-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-colors disabled:opacity-60"
                style={{
                  borderColor: "var(--theme-border)",
                  backgroundColor: "var(--theme-surface)",
                  color: "var(--theme-ink)",
                }}
              >
                <Camera className="w-6 h-6" style={{ color: "var(--theme-primary)" }} />
                <span className="text-xs font-extrabold">Chụp ảnh mới</span>
                <span className="text-[10px]" style={{ color: "var(--theme-muted)" }}>
                  Chụp bill giấy trực tiếp
                </span>
              </button>
            </div>

            {previewImgs.length > 0 ? (
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {previewImgs.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`Ảnh hóa đơn ${i + 1}`}
                    className="w-20 h-24 object-cover rounded-xl border shrink-0"
                    style={{ borderColor: "var(--theme-border)" }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* MODE 3: UPLOAD CSV / EXCEL STATEMENT FOR AI READING */}
        {mode === "file" ? (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
                Gán mặc định vào Ví (khi sao kê không ghi tên ví)
              </label>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {wallets.map((w) => {
                  const active = selectedFileWallet === w.name;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedFileWallet(w.name)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border"
                      style={{
                        backgroundColor: active ? "var(--theme-soft)" : "var(--theme-surface)",
                        borderColor: active ? "var(--theme-primary)" : "transparent",
                        color: active ? "var(--theme-primary-strong)" : "var(--theme-ink)",
                      }}
                    >
                      {w.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <input
              ref={csvFileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleCsvOrExcelSelected(file);
                e.target.value = "";
              }}
            />

            <button
              type="button"
              disabled={loading}
              onClick={() => csvFileInputRef.current?.click()}
              className="w-full py-6 px-4 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 text-center transition-colors disabled:opacity-60"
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
              <span className="text-sm font-extrabold">
                {uploadedFileName && !loading
                  ? `Chọn file khác (vừa đọc: ${uploadedFileName})`
                  : "Tải lên file CSV hoặc Excel sao kê"}
              </span>
              <span className="text-[11px] opacity-85 leading-snug max-w-xs">
                Hỗ trợ sao kê VCB, Techcombank, MB, ACB, MoMo, MISA, Money Lover... AI tự hiểu cấu trúc cột & phân loại tự động!
              </span>
            </button>
          </div>
        ) : null}

        {/* Loading Progress Pill */}
        {loading && progressText ? (
          <div
            className="flex items-center gap-2 p-3 rounded-xl text-xs font-bold"
            style={{ backgroundColor: "var(--theme-surface)", color: "var(--theme-primary-strong)" }}
          >
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{progressText}</span>
          </div>
        ) : null}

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

        {/* Editable Parsed Preview Cards */}
        {parsedList.length > 0 ? (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold">
                Danh sách AI trích xuất ({parsedList.length} giao dịch)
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

            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {parsedList.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-2xl border space-y-2"
                  style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setParsedList((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, type: x.type === "income" ? "expense" : "income" }
                              : x
                          )
                        )
                      }
                      className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0"
                      style={{
                        backgroundColor:
                          item.type === "income"
                            ? "var(--finance-income-soft)"
                            : "var(--finance-expense-soft)",
                        color:
                          item.type === "income"
                            ? "var(--finance-income)"
                            : "var(--finance-expense)",
                      }}
                    >
                      {item.type === "income" ? "+ THU" : "- CHI"}
                    </button>

                    <input
                      type="text"
                      value={item.note}
                      onChange={(e) =>
                        setParsedList((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x))
                        )
                      }
                      className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                    />

                    <input
                      type="number"
                      inputMode="numeric"
                      value={item.amount}
                      onChange={(e) =>
                        setParsedList((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, amount: Number(e.target.value) || 0 } : x
                          )
                        )
                      }
                      className="w-24 text-right bg-transparent text-xs font-extrabold tabular-nums outline-none"
                      style={{
                        color:
                          item.type === "income"
                            ? "var(--finance-income)"
                            : "var(--finance-expense)",
                      }}
                    />

                    <button
                      type="button"
                      aria-label="Bỏ dòng này"
                      onClick={() => setParsedList((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ color: "var(--theme-muted)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-12 gap-1.5 text-[11px]">
                    <select
                      value={item.categoryName}
                      onChange={(e) =>
                        setParsedList((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, categoryName: e.target.value } : x))
                        )
                      }
                      className="col-span-5 px-2 py-1 rounded-lg font-semibold outline-none"
                      style={{ backgroundColor: "var(--theme-card)", color: "var(--theme-ink)" }}
                    >
                      {!categories.some(
                        (c) => c.name.toLowerCase() === item.categoryName.toLowerCase()
                      ) ? (
                        <option value={item.categoryName}>{item.categoryName}</option>
                      ) : null}
                      {categories
                        .filter((c) => c.kind === (item.type === "income" ? "income" : "expense"))
                        .map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.parentId ? `↳ ${c.name}` : c.name}
                          </option>
                        ))}
                    </select>

                    <select
                      value={item.walletName || wallets[0]?.name || ""}
                      onChange={(e) =>
                        setParsedList((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, walletName: e.target.value } : x))
                        )
                      }
                      className="col-span-4 px-2 py-1 rounded-lg font-semibold outline-none"
                      style={{ backgroundColor: "var(--theme-card)", color: "var(--theme-ink)" }}
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.name}>
                          {w.name}
                        </option>
                      ))}
                    </select>

                    <input
                      type="date"
                      value={item.date}
                      onChange={(e) =>
                        setParsedList((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, date: e.target.value } : x))
                        )
                      }
                      className="col-span-3 px-1 py-1 rounded-lg text-[10px] outline-none"
                      style={{ backgroundColor: "var(--theme-card)", color: "var(--theme-muted)" }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleConfirmSaveAll()}
              className="w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
              style={{
                backgroundColor: "var(--theme-primary)",
                color: "var(--theme-on-primary)",
              }}
            >
              <Check className="w-4 h-4" />
              Lưu tất cả vào sổ ({parsedList.length} giao dịch)
            </button>
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}
