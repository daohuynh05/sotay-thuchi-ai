"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Cloud,
  Download,
  FileSpreadsheet,
  FileText,
  ImageDown,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  Wallet as WalletIcon,
  Zap,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import {
  CloudVaultIllustration,
  OnboardingHeroIllustration,
} from "@/components/illustrations/ThemeIllustrations";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { AmountText } from "@/components/ui/AmountText";
import { AppIcon } from "@/components/ui/IconPicker";
import { THEME_PALETTES } from "@/lib/themes";
import { db, updateSettings } from "@/lib/db";
import {
  exportAnalyticsReportPNG,
  exportBackupJSON,
  exportExcelWorkbook,
  exportTransactionsCSV,
  getGoogleDriveConfig,
  importBackupJSON,
  importTransactionsCSV,
  requestGoogleDriveAccessToken,
  restoreBackupFromGoogleDrive,
  uploadBackupToGoogleDrive,
} from "@/lib/export-import";
import {
  getFiscalMonthKeyForDate,
  getFiscalPeriodRange,
  shiftMonthKey,
  todayISO,
  uid,
} from "@/lib/format";
import type {
  AppSettings,
  Category,
  ColorSchemePreference,
  DefaultAddAction,
  QuickTemplate,
  ThemePaletteId,
  Transaction,
  Wallet,
  WalletType,
} from "@/lib/types";

interface SettingsViewProps {
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  quickTemplates: QuickTemplate[];
  settings: AppSettings;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export function SettingsView({
  wallets,
  categories,
  transactions,
  quickTemplates,
  settings,
  onBack,
  onToast,
}: SettingsViewProps) {
  const { colorScheme, palette, setColorScheme, setPalette } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const [modal, setModal] = useState<"wallet" | "category" | "template" | null>(null);
  // New Wallet
  const [wName, setWName] = useState("");
  const [wType, setWType] = useState<WalletType>("bank");
  const [wBalance, setWBalance] = useState("0");

  // New Category
  const [cName, setCName] = useState("");
  const [cKind, setCKind] = useState<"expense" | "income">("expense");
  const [cParent, setCParent] = useState("");

  // Add / Edit Quick Template
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tName, setTName] = useState("");
  const [tType, setTType] = useState<"expense" | "income">("expense");
  const [tAmount, setTAmount] = useState("45000");
  const [tWalletId, setTWalletId] = useState("");
  const [tCatId, setTCatId] = useState("cat_food_coffee");
  const [tNote, setTNote] = useState("");
  const [tIcon, setTIcon] = useState("Coffee");

  const TEMPLATE_ICONS = [
    "Coffee",
    "Utensils",
    "Croissant",
    "Fuel",
    "Navigation",
    "Car",
    "ShoppingBag",
    "ShoppingBasket",
    "Zap",
    "Home",
    "Smartphone",
    "Dumbbell",
    "Gift",
    "Briefcase",
    "Award",
    "Sparkles",
  ];

  const openCreateTemplate = () => {
    setEditingTemplateId(null);
    setTName("");
    setTType("expense");
    setTAmount("45000");
    setTWalletId(wallets[0]?.id || "wal_cash");
    setTCatId(categories.find((c) => c.kind === "expense")?.id || "cat_food_coffee");
    setTNote("");
    setTIcon("Coffee");
    setModal("template");
  };

  const openEditTemplate = (tpl: QuickTemplate) => {
    setEditingTemplateId(tpl.id);
    setTName(tpl.name);
    setTType(tpl.type);
    setTAmount(String(tpl.amount));
    setTWalletId(wallets.some((w) => w.id === tpl.walletId) ? tpl.walletId : wallets[0]?.id || "");
    setTCatId(tpl.categoryId);
    setTNote(tpl.note || "");
    setTIcon(tpl.icon || "Zap");
    setModal("template");
  };

  const moveTemplate = async (idx: number, delta: -1 | 1) => {
    const ordered = [...quickTemplates].sort((a, b) => a.order - b.order);
    const target = idx + delta;
    if (target < 0 || target >= ordered.length) return;
    [ordered[idx], ordered[target]] = [ordered[target], ordered[idx]];
    await Promise.all(
      ordered.map((tpl, i) => db.quickTemplates.update(tpl.id, { order: i + 1 }))
    );
  };

  const [driveBusy, setDriveBusy] = useState<"upload" | "restore" | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);

  const driveConfig = getGoogleDriveConfig();

  const ensureDriveToken = async (): Promise<string> => {
    if (driveToken) return driveToken;
    const { accessToken } = await requestGoogleDriveAccessToken();
    setDriveToken(accessToken);
    return accessToken;
  };

  const handleDriveUpload = async () => {
    setDriveBusy("upload");
    try {
      const token = await ensureDriveToken();
      await uploadBackupToGoogleDrive(token);
      onToast("Đã sao lưu toàn bộ dữ liệu lên Google Drive cá nhân!");
    } catch (e) {
      setDriveToken(null);
      onToast(e instanceof Error ? e.message : "Sao lưu Google Drive thất bại.");
    } finally {
      setDriveBusy(null);
    }
  };

  const handleDriveRestore = async () => {
    setDriveBusy("restore");
    try {
      const token = await ensureDriveToken();
      const res = await restoreBackupFromGoogleDrive(token);
      onToast(`Đã khôi phục ${res.transactionsCount} giao dịch & ${res.walletsCount} ví từ Google Drive!`);
    } catch (e) {
      setDriveToken(null);
      onToast(e instanceof Error ? e.message : "Khôi phục Google Drive thất bại.");
    } finally {
      setDriveBusy(null);
    }
  };

  const moveWidget = async (idx: number, delta: -1 | 1) => {
    const next = [...settings.homeWidgets];
    const target = idx + delta;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    await updateSettings({ homeWidgets: next });
  };

  const toggleWidget = async (idx: number) => {
    const next = settings.homeWidgets.map((w, i) =>
      i === idx ? { ...w, enabled: !w.enabled } : w
    );
    await updateSettings({ homeWidgets: next });
  };

  const handleImportJson = async (file: File) => {
    try {
      const res = await importBackupJSON(file);
      onToast(`Đã khôi phục ${res.transactionsCount} giao dịch & ${res.walletsCount} ví!`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Tệp JSON không hợp lệ.");
    }
  };

  const handleImportCsv = async (file: File) => {
    try {
      const count = await importTransactionsCSV(file);
      onToast(`Đã nhập thành công ${count} giao dịch từ tệp CSV!`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Tệp CSV không hợp lệ.");
    }
  };

  const handleQuickExportPng = async () => {
    try {
      const currKey = getFiscalMonthKeyForDate(todayISO(), settings.paydayOfMonth);
      const months = [-5, -4, -3, -2, -1, 0].map((d) => {
        const key = shiftMonthKey(currKey, d);
        return getFiscalPeriodRange(key, settings.paydayOfMonth);
      });
      const monthlyRows = months.map((r) => {
        let income = 0;
        let expense = 0;
        for (const tx of transactions) {
          if (tx.excludeFromReport || tx.date < r.start || tx.date > r.end) continue;
          if (tx.type === "income") income += tx.amount;
          else if (tx.type === "expense") expense += tx.amount;
        }
        return { label: r.shortLabel, income, expense, net: income - expense };
      });
      const totalIncome = monthlyRows.reduce((s, r) => s + r.income, 0);
      const totalExpense = monthlyRows.reduce((s, r) => s + r.expense, 0);
      const net = totalIncome - totalExpense;
      const savingsRate = totalIncome > 0 ? Math.round((net / totalIncome) * 100) : 0;

      const catMap = new Map(categories.map((c) => [c.id, c]));
      const catTotals = new Map<string, number>();
      const minStart = months[0].start;
      const maxEnd = months[months.length - 1].end;
      for (const tx of transactions) {
        if (tx.excludeFromReport || tx.type !== "expense" || tx.date < minStart || tx.date > maxEnd) continue;
        const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
        const rootId = cat?.parentId || cat?.id || "other";
        catTotals.set(rootId, (catTotals.get(rootId) || 0) + tx.amount);
      }
      const sumExp = Array.from(catTotals.values()).reduce((a, b) => a + b, 0);
      const topCategories = Array.from(catTotals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id, amount]) => {
          const c = catMap.get(id);
          return {
            name: c?.name || "Khác",
            color: c?.color || "#64748b",
            amount,
            percent: sumExp > 0 ? Math.round((amount / sumExp) * 100) : 0,
          };
        });

      const mode = await exportAnalyticsReportPNG({
        title: "Báo cáo Thu – Chi 6 tháng",
        subtitle: `${months[0].shortLabel} – ${months[months.length - 1].shortLabel}`,
        privacyMode: settings.privacyMode,
        totalIncome,
        totalExpense,
        net,
        savingsRate,
        monthlyRows,
        topCategories,
      });
      onToast(mode === "shared" ? "Đã mở menu lưu ảnh PNG!" : "Đã tải ảnh báo cáo PNG!");
    } catch {
      onToast("Không thể xuất ảnh PNG lúc này.");
    }
  };

  const handleAddWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wName.trim()) return;
    const iconMap: Record<WalletType, string> = {
      cash: "Banknote",
      bank: "Landmark",
      ewallet: "Wallet",
      credit: "CreditCard",
      savings: "PiggyBank",
    };
    const bal = Number(wBalance) || 0;
    await db.wallets.add({
      id: uid("wal"),
      name: wName.trim(),
      type: wType,
      currency: "VND",
      initialBalance: bal,
      balance: bal,
      icon: iconMap[wType],
      color: "#2563eb",
      order: wallets.length + 1,
      createdAt: new Date().toISOString(),
    });
    setWName("");
    setWBalance("0");
    setModal(null);
    onToast("Đã thêm ví mới!");
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    await db.categories.add({
      id: uid("cat"),
      name: cName.trim(),
      kind: cKind,
      parentId: cParent || null,
      icon: "Tag",
      color: cKind === "income" ? "#10b981" : "#6366f1",
      order: categories.length + 1,
    });
    setCName("");
    setCParent("");
    setModal(null);
    onToast("Đã thêm hạng mục tùy chỉnh!");
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim() || Number(tAmount) <= 0) return;
    const targetWallet = tWalletId || wallets[0]?.id || "wal_cash";
    const payload = {
      name: tName.trim(),
      type: tType,
      amount: Math.round(Number(tAmount)),
      walletId: targetWallet,
      categoryId: tCatId,
      tagIds: [] as string[],
      note: tNote.trim() || tName.trim(),
      icon: tIcon || "Zap",
    };

    if (editingTemplateId) {
      await db.quickTemplates.update(editingTemplateId, payload);
      onToast(`Đã cập nhật mẫu "${payload.name}"!`);
    } else {
      await db.quickTemplates.add({
        id: uid("tpl"),
        ...payload,
        order: quickTemplates.length + 1,
      });
      onToast(`Đã thêm mẫu ghi nhanh "${payload.name}"!`);
    }
    setEditingTemplateId(null);
    setTName("");
    setModal(null);
  };

  const schemeOptions: { id: ColorSchemePreference; label: string; icon: React.ReactNode }[] = [
    { id: "system", label: "Hệ thống", icon: <Monitor className="w-3.5 h-3.5" /> },
    { id: "light", label: "Sáng", icon: <Sun className="w-3.5 h-3.5" /> },
    { id: "dark", label: "Tối", icon: <Moon className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <header className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight">Tùy biến & Dữ liệu</h1>
          <p className="text-xs" style={{ color: "var(--theme-muted)" }}>
            Chủ đề Illustration • Widgets • Sao lưu cá nhân
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="px-3.5 py-2 rounded-2xl text-xs font-bold border"
          style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
        >
          Xong
        </button>
      </header>

      {/* 1. Theme & Live Illustration Studio */}
      <section
        className="rounded-3xl p-4 border space-y-3.5"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
          <h2 className="text-sm font-extrabold">Studio Giao diện & Illustration</h2>
        </div>

        {/* Live Illustration Preview */}
        <div
          className="rounded-2xl p-3 flex items-center justify-center gap-4 border"
          style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
        >
          <OnboardingHeroIllustration className="w-36 h-28" />
          <div className="text-xs space-y-1 max-w-[140px]">
            <div className="font-extrabold" style={{ color: "var(--theme-primary-strong)" }}>
              Đồng bộ màu 100%
            </div>
            <p className="text-[11px] leading-snug" style={{ color: "var(--theme-muted)" }}>
              Chọn bảng màu bên dưới để xem toàn bộ hình minh họa đổi sắc thái tức thì.
            </p>
          </div>
        </div>

        {/* Light / Dark / System */}
        <div className="grid grid-cols-3 gap-2">
          {schemeOptions.map((opt) => {
            const active = colorScheme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setColorScheme(opt.id)}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all"
                style={{
                  backgroundColor: active ? "var(--theme-primary)" : "var(--theme-surface)",
                  color: active ? "var(--theme-on-primary)" : "var(--theme-ink)",
                }}
              >
                {opt.icon}
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* 6 Palettes */}
        <div className="grid grid-cols-2 gap-2">
          {THEME_PALETTES.map((p) => {
            const active = palette === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPalette(p.id as ThemePaletteId)}
                className="flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-all"
                style={{
                  backgroundColor: active ? "var(--theme-soft)" : "var(--theme-surface)",
                  borderColor: active ? "var(--theme-primary)" : "transparent",
                }}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${p.previewPrimary}, ${p.previewAccent})`,
                  }}
                >
                  {active ? <Check className="w-3.5 h-3.5 text-white" /> : null}
                </span>
                <span className="text-xs font-bold truncate">{p.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Home Widget Customizer */}
      <section
        className="rounded-3xl p-4 border space-y-3"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
          <div>
            <h2 className="text-sm font-extrabold">Tùy biến Trang chủ (Widgets)</h2>
            <p className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
              Bật/tắt và đổi thứ tự các khối hiển thị trên màn hình chính
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          {settings.homeWidgets.map((w, idx) => (
            <div
              key={w.id}
              className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl"
              style={{ backgroundColor: "var(--theme-surface)" }}
            >
              <label className="flex items-center gap-2.5 text-xs font-bold cursor-pointer flex-1">
                <input
                  type="checkbox"
                  checked={w.enabled}
                  onChange={() => void toggleWidget(idx)}
                  className="w-4 h-4"
                />
                <span>{w.label}</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  aria-label="Đưa lên"
                  onClick={() => void moveWidget(idx, -1)}
                  className="p-1.5 rounded-lg disabled:opacity-30"
                  style={{ backgroundColor: "var(--theme-card)" }}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === settings.homeWidgets.length - 1}
                  aria-label="Đưa xuống"
                  onClick={() => void moveWidget(idx, 1)}
                  className="p-1.5 rounded-lg disabled:opacity-30"
                  style={{ backgroundColor: "var(--theme-card)" }}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Custom (+) Button, Form Fields & Fiscal Payday */}
      <section
        className="rounded-3xl p-4 border space-y-3.5"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
          <h2 className="text-sm font-extrabold">Tùy biến Nút (+), Form & Chu kỳ lương</h2>
        </div>

        <div>
          <div className="text-xs font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
            Hành vi mặc định khi bấm nút (+) ở giữa:
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: "manual", label: "Nhập tay" },
                { id: "ai-chat", label: "AI Chat" },
                { id: "ai-scan", label: "Quét Bill" },
              ] as { id: DefaultAddAction; label: string }[]
            ).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => void updateSettings({ defaultAddAction: a.id })}
                className="py-2 rounded-xl text-xs font-bold"
                style={{
                  backgroundColor:
                    settings.defaultAddAction === a.id
                      ? "var(--theme-primary)"
                      : "var(--theme-surface)",
                  color:
                    settings.defaultAddAction === a.id
                      ? "var(--theme-on-primary)"
                      : "var(--theme-ink)",
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
            Ngày bắt đầu chu kỳ lương hàng tháng (1 – 28):
          </div>
          <div className="flex items-center gap-2">
            {[1, 5, 10, 15, 25].map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => void updateSettings({ paydayOfMonth: day })}
                className="flex-1 py-2 rounded-xl text-xs font-bold"
                style={{
                  backgroundColor:
                    settings.paydayOfMonth === day ? "var(--theme-primary)" : "var(--theme-surface)",
                  color:
                    settings.paydayOfMonth === day ? "var(--theme-on-primary)" : "var(--theme-ink)",
                }}
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="text-xs font-semibold" style={{ color: "var(--theme-muted)" }}>
            Hiển thị trường mở rộng trên form ghi chép:
          </div>
          {(
            [
              { key: "tags", label: "Nhãn (Multi-Tag)" },
              { key: "event", label: "Sự kiện / Chuyến đi" },
              { key: "excludeFromReport", label: "Cờ Không tính vào báo cáo" },
            ] as const
          ).map((f) => (
            <label
              key={f.key}
              className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer"
              style={{ backgroundColor: "var(--theme-surface)" }}
            >
              <span className="text-xs font-semibold">{f.label}</span>
              <input
                type="checkbox"
                checked={settings.showAdvancedFormFields[f.key]}
                onChange={(e) =>
                  void updateSettings({
                    showAdvancedFormFields: {
                      ...settings.showAdvancedFormFields,
                      [f.key]: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 4. Wallets, Categories & Quick Templates */}
      <section
        className="rounded-3xl p-4 border space-y-3"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <WalletIcon className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
            <h2 className="text-sm font-extrabold">Ví & Tài khoản ({wallets.length})</h2>
          </div>
          <button
            type="button"
            onClick={() => setModal("wallet")}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold"
            style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm ví
          </button>
        </div>

        <div className="space-y-1.5">
          {wallets.map((w) => (
            <div
              key={w.id}
              className="flex items-center justify-between px-3 py-2.5 rounded-2xl"
              style={{ backgroundColor: "var(--theme-surface)" }}
            >
              <div className="flex items-center gap-2.5">
                <AppIcon name={w.icon} className="w-4 h-4" style={{ color: w.color }} />
                <div>
                  <div className="text-xs font-bold">{w.name}</div>
                  <div className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                    <AmountText amount={w.balance} privacyMode={settings.privacyMode} />
                  </div>
                </div>
              </div>
              {wallets.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Xóa ví ${w.name}`}
                  onClick={async () => {
                    await db.wallets.delete(w.id);
                    onToast(`Đã xóa ví ${w.name}`);
                  }}
                  style={{ color: "var(--theme-muted)" }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: "var(--theme-border)" }}>
          <button
            type="button"
            onClick={() => setModal("category")}
            className="py-2.5 px-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-1.5"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm Hạng mục
          </button>
          <button
            type="button"
            onClick={openCreateTemplate}
            className="py-2.5 px-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-1.5"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          >
            <Zap className="w-3.5 h-3.5" />
            Thêm Mẫu nhanh
          </button>
        </div>
      </section>

      {/* 4b. Quick Templates Full Manager (Edit, Reorder, Delete) */}
      <section
        className="rounded-3xl p-4 border space-y-3"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4" style={{ color: "var(--theme-primary)" }} />
            <div>
              <h2 className="text-sm font-extrabold">Mẫu Ghi nhanh 1 chạm ({quickTemplates.length})</h2>
              <p className="text-[11px]" style={{ color: "var(--theme-muted)" }}>
                Sửa tên, số tiền, ví, hạng mục, icon hoặc đổi thứ tự
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCreateTemplate}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0"
            style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm
          </button>
        </div>

        {quickTemplates.length === 0 ? (
          <p className="text-xs text-center py-3" style={{ color: "var(--theme-muted)" }}>
            Chưa có mẫu ghi nhanh nào. Bấm &ldquo;Thêm&rdquo; để tạo nút 1 chạm cho khoản hay tiêu.
          </p>
        ) : (
          <div className="space-y-2">
            {[...quickTemplates]
              .sort((a, b) => a.order - b.order)
              .map((tpl, idx, arr) => {
                const walletName = wallets.find((w) => w.id === tpl.walletId)?.name || "";
                const catName = categories.find((c) => c.id === tpl.categoryId)?.name || "";
                return (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl"
                    style={{ backgroundColor: "var(--theme-surface)" }}
                  >
                    <button
                      type="button"
                      onClick={() => openEditTemplate(tpl)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "var(--theme-soft)",
                          color: "var(--theme-primary-strong)",
                        }}
                      >
                        <AppIcon name={tpl.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{tpl.name}</div>
                        <div className="text-[11px] truncate" style={{ color: "var(--theme-muted)" }}>
                          <span
                            className="font-bold"
                            style={{
                              color:
                                tpl.type === "income"
                                  ? "var(--finance-income)"
                                  : "var(--finance-expense)",
                            }}
                          >
                            <AmountText
                              amount={tpl.type === "income" ? tpl.amount : -tpl.amount}
                              privacyMode={settings.privacyMode}
                              compact
                              showSign
                            />
                          </span>
                          {walletName ? ` • ${walletName}` : ""}
                          {catName ? ` • ${catName}` : ""}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label="Đưa mẫu lên"
                        onClick={() => void moveTemplate(idx, -1)}
                        className="p-1.5 rounded-lg disabled:opacity-30"
                        style={{ backgroundColor: "var(--theme-card)" }}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === arr.length - 1}
                        aria-label="Đưa mẫu xuống"
                        onClick={() => void moveTemplate(idx, 1)}
                        className="p-1.5 rounded-lg disabled:opacity-30"
                        style={{ backgroundColor: "var(--theme-card)" }}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Sửa mẫu ${tpl.name}`}
                        onClick={() => openEditTemplate(tpl)}
                        className="p-1.5 rounded-lg"
                        style={{ backgroundColor: "var(--theme-card)", color: "var(--theme-primary)" }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa mẫu ${tpl.name}`}
                        onClick={async () => {
                          await db.quickTemplates.delete(tpl.id);
                          onToast(`Đã xóa mẫu "${tpl.name}"`);
                        }}
                        className="p-1.5 rounded-lg"
                        style={{ backgroundColor: "var(--theme-card)", color: "var(--finance-expense)" }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </section>

      {/* 5. Backup, Export & Personal Google Drive Sync */}
      <section
        className="rounded-3xl p-4 border space-y-3"
        style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
      >
        <div className="flex items-center gap-3">
          <CloudVaultIllustration className="w-20 h-16 shrink-0" />
          <div>
            <h2 className="text-sm font-extrabold">Sao lưu & Quyền tự chủ dữ liệu</h2>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--theme-muted)" }}>
              Dữ liệu nằm 100% trên thiết bị của bạn. Xuất JSON / Excel 1 chạm hoặc đồng bộ lên Google Drive cá nhân.
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportJson(f);
            e.target.value = "";
          }}
        />
        <input
          ref={csvInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportCsv(f);
            e.target.value = "";
          }}
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={async () => {
              await exportBackupJSON();
              onToast("Đã tải tệp sao lưu JSON!");
            }}
            className="py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5"
            style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
          >
            <Download className="w-3.5 h-3.5" />
            Xuất JSON Backup
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          >
            <Upload className="w-3.5 h-3.5" />
            Khôi phục JSON
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={async () => {
              const mode = await exportTransactionsCSV();
              onToast(mode === "shared" ? "Đã mở lưu/chia sẻ tệp CSV!" : "Đã tải file CSV (UTF-8)!");
            }}
            className="py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          >
            <FileText className="w-3.5 h-3.5" style={{ color: "var(--theme-primary)" }} />
            Tải file CSV
          </button>
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          >
            <Upload className="w-3.5 h-3.5" style={{ color: "var(--theme-primary)" }} />
            Nhập từ CSV
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={async () => {
              await exportExcelWorkbook();
              onToast("Đã xuất file Excel (.xlsx) thành công!");
            }}
            className="py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border"
            style={{
              backgroundColor: "var(--theme-soft)",
              borderColor: "var(--theme-primary)",
              color: "var(--theme-primary-strong)",
            }}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Xuất Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => void handleQuickExportPng()}
            className="py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border"
            style={{
              backgroundColor: "var(--theme-soft)",
              borderColor: "var(--theme-primary)",
              color: "var(--theme-primary-strong)",
            }}
          >
            <ImageDown className="w-3.5 h-3.5" />
            Tải ảnh Báo cáo
          </button>
        </div>

        {/* Google Drive AppData Sync Panel */}
        <div
          className="p-3.5 rounded-2xl border space-y-2.5"
          style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Cloud className="w-4 h-4 shrink-0" style={{ color: "var(--theme-primary)" }} />
              Đồng bộ Google Drive Cá Nhân
            </span>
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
              style={{
                backgroundColor: driveConfig.configured
                  ? "var(--finance-income-soft)"
                  : "var(--theme-card)",
                color: driveConfig.configured ? "var(--finance-income)" : "var(--theme-muted)",
              }}
            >
              {driveConfig.configured
                ? settings.googleDriveConnectedEmail
                  ? "Đã kết nối"
                  : "Sẵn sàng"
                : "Chưa có Client ID"}
            </span>
          </div>

          {driveConfig.configured ? (
            <>
              <p className="text-[11px] leading-relaxed" style={{ color: "var(--theme-muted)" }}>
                {settings.googleDriveConnectedEmail
                  ? `Tài khoản: ${settings.googleDriveConnectedEmail}. Dữ liệu lưu trong thư mục AppData ẩn riêng tư trên Drive của bạn.`
                  : "Đăng nhập Google để sao lưu & khôi phục dữ liệu giữa các điện thoại/máy tính qua thư mục AppData riêng tư."}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={driveBusy !== null}
                  onClick={() => void handleDriveUpload()}
                  className="py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--theme-primary)",
                    color: "var(--theme-on-primary)",
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {driveBusy === "upload" ? "Đang lưu..." : "Lưu lên Drive"}
                </button>
                <button
                  type="button"
                  disabled={driveBusy !== null}
                  onClick={() => void handleDriveRestore()}
                  className="py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--theme-card)",
                    borderColor: "var(--theme-border)",
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  {driveBusy === "restore" ? "Đang tải..." : "Khôi phục Drive"}
                </button>
              </div>
              {settings.lastBackupAt ? (
                <div className="text-[10px]" style={{ color: "var(--theme-muted)" }}>
                  Lần sao lưu gần nhất: {new Date(settings.lastBackupAt).toLocaleString("vi-VN")}
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-[11px] leading-relaxed" style={{ color: "var(--theme-muted)" }}>
              Thêm biến môi trường <code>NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_ID</code> trên Vercel (hoặc{" "}
              <code>.env.local</code>) để bật nút đăng nhập & đồng bộ 1 chạm lên Google Drive cá nhân cho mọi người dùng.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={async () => {
            await updateSettings({ onboardingCompleted: false });
          }}
          className="w-full py-2.5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5"
          style={{ color: "var(--theme-muted)" }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Mở lại màn hình Thiết lập ban đầu (Onboarding)
        </button>
      </section>

      {/* Modals */}
      <BottomSheet open={modal === "wallet"} onClose={() => setModal(null)} title="Thêm Ví / Tài khoản">
        <form onSubmit={handleAddWallet} className="space-y-3.5">
          <input
            type="text"
            required
            placeholder="Tên ví (VD: Techcombank, ZaloPay, Quỹ dự phòng)"
            value={wName}
            onChange={(e) => setWName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          />
          <select
            value={wType}
            onChange={(e) => setWType(e.target.value as WalletType)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          >
            <option value="cash">Tiền mặt</option>
            <option value="bank">Tài khoản Ngân hàng</option>
            <option value="ewallet">Ví điện tử (MoMo, ZaloPay...)</option>
            <option value="credit">Thẻ tín dụng</option>
            <option value="savings">Tiết kiệm / Tích lũy</option>
          </select>
          <input
            type="number"
            placeholder="Số dư ban đầu (VNĐ)"
            value={wBalance}
            onChange={(e) => setWBalance(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          />
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-bold text-sm"
            style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
          >
            Lưu Ví
          </button>
        </form>
      </BottomSheet>

      <BottomSheet open={modal === "category"} onClose={() => setModal(null)} title="Thêm Hạng mục tùy chỉnh">
        <form onSubmit={handleAddCategory} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            {(["expense", "income"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setCKind(k);
                  setCParent("");
                }}
                className="py-2 rounded-xl text-xs font-bold"
                style={{
                  backgroundColor: cKind === k ? "var(--theme-primary)" : "var(--theme-surface)",
                  color: cKind === k ? "var(--theme-on-primary)" : "var(--theme-ink)",
                }}
              >
                {k === "expense" ? "Hạng mục Chi" : "Hạng mục Thu"}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            placeholder="Tên hạng mục (VD: Nuôi thú cưng, Chơi cầu lông)"
            value={cName}
            onChange={(e) => setCName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          />
          <select
            value={cParent}
            onChange={(e) => setCParent(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
            style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
          >
            <option value="">Hạng mục cấp cha (Gốc)</option>
            {categories
              .filter((c) => c.kind === cKind && !c.parentId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  Thuộc mục cha: {c.name}
                </option>
              ))}
          </select>
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-bold text-sm"
            style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
          >
            Lưu Hạng mục
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={modal === "template"}
        onClose={() => {
          setModal(null);
          setEditingTemplateId(null);
        }}
        title={editingTemplateId ? "Chỉnh sửa Mẫu ghi nhanh" : "Thêm Mẫu ghi nhanh 1 chạm"}
        subtitle="Chạm 1 lần ngoài Trang chủ để ghi thẳng giao dịch này"
      >
        <form onSubmit={handleSaveTemplate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            {(["expense", "income"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setTType(k);
                  const first = categories.find((c) => c.kind === k);
                  if (first) setTCatId(first.id);
                }}
                className="py-2 rounded-xl text-xs font-bold"
                style={{
                  backgroundColor:
                    tType === k
                      ? k === "income"
                        ? "var(--finance-income)"
                        : "var(--finance-expense)"
                      : "var(--theme-surface)",
                  color: tType === k ? "#ffffff" : "var(--theme-ink)",
                }}
              >
                {k === "expense" ? "Mẫu Chi tiêu" : "Mẫu Thu nhập"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
                Tên nút ghi nhanh
              </label>
              <input
                type="text"
                required
                placeholder="VD: Cà phê sáng"
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
                Số tiền (VNĐ)
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                placeholder="35000"
                value={tAmount}
                onChange={(e) => setTAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-sm font-bold tabular-nums border outline-none"
                style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
                Ví mặc định
              </label>
              <select
                value={tWalletId}
                onChange={(e) => setTWalletId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold border outline-none"
                style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
                Hạng mục
              </label>
              <select
                value={tCatId}
                onChange={(e) => setTCatId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold border outline-none"
                style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
              >
                {categories
                  .filter((c) => c.kind === tType)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.parentId ? `↳ ${c.name}` : c.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
              Ghi chú tự điền (tùy chọn)
            </label>
            <input
              type="text"
              placeholder="Để trống sẽ dùng tên nút"
              value={tNote}
              onChange={(e) => setTNote(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{ backgroundColor: "var(--theme-surface)", borderColor: "var(--theme-border)" }}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
              Chọn biểu tượng (Icon)
            </label>
            <div className="grid grid-cols-8 gap-1.5">
              {TEMPLATE_ICONS.map((iconName) => {
                const active = tIcon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setTIcon(iconName)}
                    aria-label={iconName}
                    className="aspect-square rounded-xl flex items-center justify-center border transition-all"
                    style={{
                      backgroundColor: active ? "var(--theme-primary)" : "var(--theme-surface)",
                      color: active ? "var(--theme-on-primary)" : "var(--theme-ink)",
                      borderColor: active ? "var(--theme-primary)" : "transparent",
                    }}
                  >
                    <AppIcon name={iconName} className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-bold text-sm"
            style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
          >
            {editingTemplateId ? "Lưu thay đổi mẫu" : "Lưu Mẫu 1 chạm"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
