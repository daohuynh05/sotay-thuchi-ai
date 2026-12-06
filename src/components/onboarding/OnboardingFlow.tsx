"use client";

import React, { useState } from "react";
import { Check, Moon, Sparkles, Sun, Monitor, ArrowRight, ArrowLeft, Wallet } from "lucide-react";
import { THEME_PALETTES } from "@/lib/themes";
import { completeOnboarding } from "@/lib/db";
import { useTheme } from "@/components/ThemeProvider";
import { OnboardingHeroIllustration } from "@/components/illustrations/ThemeIllustrations";
import type { ColorSchemePreference, ThemePaletteId } from "@/lib/types";

export function OnboardingFlow({ onCompleted }: { onCompleted: () => void }) {
  const { colorScheme, palette, setColorScheme, setPalette } = useTheme();
  const [step, setStep] = useState<1 | 2>(1);
  const [userName, setUserName] = useState("");
  const [payday, setPayday] = useState(1);
  const [cashBalance, setCashBalance] = useState("2000000");
  const [bankBalance, setBankBalance] = useState("15000000");
  const [saving, setSaving] = useState(false);

  const handleFinish = async (loadDemoData: boolean) => {
    setSaving(true);
    try {
      await completeOnboarding({
        userName: userName.trim() || "Bạn",
        paydayOfMonth: payday,
        palette,
        colorScheme,
        loadDemoData,
        customWallets: loadDemoData
          ? undefined
          : [
              { name: "Tiền mặt", type: "cash", balance: Number(cashBalance) || 0 },
              { name: "Tài khoản Ngân hàng", type: "bank", balance: Number(bankBalance) || 0 },
            ],
      });
      onCompleted();
    } finally {
      setSaving(false);
    }
  };

  const schemeOptions: { id: ColorSchemePreference; label: string; icon: React.ReactNode }[] = [
    { id: "system", label: "Hệ thống", icon: <Monitor className="w-3.5 h-3.5" /> },
    { id: "light", label: "Sáng", icon: <Sun className="w-3.5 h-3.5" /> },
    { id: "dark", label: "Tối", icon: <Moon className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="min-h-dvh flex flex-col justify-between max-w-md mx-auto px-5 py-7"
      style={{ backgroundColor: "var(--theme-bg)", color: "var(--theme-ink)" }}
    >
      {/* Top progress */}
      <div>
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: "var(--theme-primary)", color: "var(--theme-on-primary)" }}
            >
              ₫
            </span>
            <span className="font-bold text-base tracking-tight">Sổ Tay Thu Chi AI</span>
          </div>
          <span
            className="text-xs font-medium px-2.5 py-1 rounded-full"
            style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
          >
            Bước {step}/2
          </span>
        </div>

        {/* Hero Illustration reacts live to chosen theme & light/dark mode! */}
        <div
          className="rounded-3xl p-5 flex flex-col items-center text-center mb-5 border transition-colors"
          style={{
            backgroundColor: "var(--theme-card)",
            borderColor: "var(--theme-border)",
          }}
        >
          <OnboardingHeroIllustration className="w-56 h-40 mb-2" />
          <h1 className="text-xl font-bold tracking-tight">
            {step === 1 ? "Chọn phong cách của riêng bạn" : "Thiết lập chu kỳ & ví ban đầu"}
          </h1>
          <p className="text-xs mt-1.5 leading-relaxed max-w-xs" style={{ color: "var(--theme-muted)" }}>
            {step === 1
              ? "Toàn bộ giao diện và hình minh họa sẽ đổi màu đồng bộ theo chủ đề bạn chọn. Dữ liệu lưu 100% trên máy bạn."
              : "Tùy chỉnh ngày bắt đầu chu kỳ lương và chọn dùng dữ liệu mẫu 6 tháng hoặc bắt đầu từ số 0."}
          </p>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            {/* Light / Dark / System */}
            <div
              className="rounded-2xl p-3.5 border"
              style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
            >
              <div className="text-xs font-semibold mb-2.5" style={{ color: "var(--theme-muted)" }}>
                Chế độ hiển thị
              </div>
              <div className="grid grid-cols-3 gap-2">
                {schemeOptions.map((opt) => {
                  const active = colorScheme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setColorScheme(opt.id)}
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition-all border"
                      style={{
                        backgroundColor: active ? "var(--theme-primary)" : "var(--theme-surface)",
                        color: active ? "var(--theme-on-primary)" : "var(--theme-ink)",
                        borderColor: active ? "var(--theme-primary)" : "transparent",
                      }}
                    >
                      {opt.icon}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6 Palette Swatches */}
            <div
              className="rounded-2xl p-3.5 border"
              style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
            >
              <div className="text-xs font-semibold mb-2.5" style={{ color: "var(--theme-muted)" }}>
                Màu chủ đạo & Illustration (6 bộ)
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {THEME_PALETTES.map((p) => {
                  const active = palette === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPalette(p.id as ThemePaletteId)}
                      className="flex items-center gap-2 p-2 rounded-xl border text-left transition-all"
                      style={{
                        backgroundColor: active ? "var(--theme-soft)" : "var(--theme-surface)",
                        borderColor: active ? "var(--theme-primary)" : "transparent",
                      }}
                    >
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 shadow-sm"
                        style={{
                          background: `linear-gradient(135deg, ${p.previewPrimary}, ${p.previewAccent})`,
                        }}
                      >
                        {active ? <Check className="w-3.5 h-3.5 text-white" /> : null}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold leading-tight">{p.name}</div>
                        <div
                          className="text-[10px] truncate mt-0.5"
                          style={{ color: "var(--theme-muted)" }}
                        >
                          {p.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div
              className="rounded-2xl p-4 border space-y-3"
              style={{ backgroundColor: "var(--theme-card)", borderColor: "var(--theme-border)" }}
            >
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
                  Tên gọi của bạn
                </label>
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="VD: Minh, Lan..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
                  style={{
                    backgroundColor: "var(--theme-surface)",
                    borderColor: "var(--theme-border)",
                    color: "var(--theme-ink)",
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--theme-muted)" }}>
                  Ngày bắt đầu chu kỳ lương hàng tháng (Custom Fiscal Month)
                </label>
                <div className="flex gap-2">
                  {[1, 5, 10, 15, 25].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPayday(d)}
                      className="flex-1 py-2 rounded-xl text-xs font-bold border transition-all"
                      style={{
                        backgroundColor: payday === d ? "var(--theme-primary)" : "var(--theme-surface)",
                        color: payday === d ? "var(--theme-on-primary)" : "var(--theme-ink)",
                        borderColor: payday === d ? "var(--theme-primary)" : "transparent",
                      }}
                    >
                      Ngày {d}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
                    Số dư Tiền mặt (₫)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={cashBalance}
                    onChange={(e) => setCashBalance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm tabular-nums border outline-none"
                    style={{
                      backgroundColor: "var(--theme-surface)",
                      borderColor: "var(--theme-border)",
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--theme-muted)" }}>
                    Số dư Ngân hàng (₫)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={bankBalance}
                    onChange={(e) => setBankBalance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm tabular-nums border outline-none"
                    style={{
                      backgroundColor: "var(--theme-surface)",
                      borderColor: "var(--theme-border)",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom CTA */}
      <div className="pt-5 space-y-2.5 pb-safe">
        {step === 1 ? (
          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: "var(--theme-primary)",
              color: "var(--theme-on-primary)",
            }}
          >
            Tiếp tục thiết lập
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish(true)}
              className="w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-transform active:scale-[0.98] disabled:opacity-60"
              style={{
                backgroundColor: "var(--theme-primary)",
                color: "var(--theme-on-primary)",
              }}
            >
              <Sparkles className="w-4 h-4" />
              {saving ? "Đang khởi tạo..." : "Khám phá ngay với dữ liệu mẫu 6 tháng"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish(false)}
              className="w-full py-3 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 border transition-colors"
              style={{
                backgroundColor: "var(--theme-card)",
                borderColor: "var(--theme-border)",
                color: "var(--theme-ink)",
              }}
            >
              <Wallet className="w-4 h-4" />
              Bắt đầu sổ trắng với số dư ở trên
            </button>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="w-full py-2 text-xs font-medium flex items-center justify-center gap-1"
              style={{ color: "var(--theme-muted)" }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay lại chọn giao diện
            </button>
          </>
        )}
      </div>
    </div>
  );
}
