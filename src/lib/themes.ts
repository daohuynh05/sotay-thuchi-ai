import type { ThemePaletteId } from "./types";

export interface ThemePaletteMeta {
  id: ThemePaletteId;
  name: string;
  subtitle: string;
  previewPrimary: string;
  previewAccent: string;
  previewSoft: string;
  previewBg: string;
}

export const THEME_PALETTES: ThemePaletteMeta[] = [
  {
    id: "emerald",
    name: "Ngọc Lục Bảo",
    subtitle: "Fintech thịnh vượng & cân bằng",
    previewPrimary: "#059669",
    previewAccent: "#0d9488",
    previewSoft: "#d1fae5",
    previewBg: "#ecfdf5",
  },
  {
    id: "ocean",
    name: "Đại Dương Sâu",
    subtitle: "Tối giản hiện đại kiểu Revolut",
    previewPrimary: "#2563eb",
    previewAccent: "#0284c7",
    previewSoft: "#dbeafe",
    previewBg: "#eff6ff",
  },
  {
    id: "terracotta",
    name: "Hoàng Hôn Ấm",
    subtitle: "Ấm áp, năng lượng & thân thiện",
    previewPrimary: "#ea580c",
    previewAccent: "#d97706",
    previewSoft: "#ffedd5",
    previewBg: "#fff7ed",
  },
  {
    id: "violet",
    name: "Tím Hoàng Gia",
    subtitle: "Tinh tế, sáng tạo & đậm chất AI",
    previewPrimary: "#7c3aed",
    previewAccent: "#6366f1",
    previewSoft: "#ede9fe",
    previewBg: "#f5f3ff",
  },
  {
    id: "sakura",
    name: "Hoa Anh Đào",
    subtitle: "Nhẹ nhàng, tươi mới & dịu mắt",
    previewPrimary: "#e11d48",
    previewAccent: "#ec4899",
    previewSoft: "#ffe4e6",
    previewBg: "#fff1f2",
  },
  {
    id: "slate",
    name: "Đá Phiến Tối Giản",
    subtitle: "Sang trọng đơn sắc chuẩn Apple",
    previewPrimary: "#0f172a",
    previewAccent: "#475569",
    previewSoft: "#e2e8f0",
    previewBg: "#f8fafc",
  },
];

export const CURRENCY_META: Record<
  string,
  { symbol: string; name: string; defaultRateToVnd: number }
> = {
  VND: { symbol: "₫", name: "Việt Nam Đồng", defaultRateToVnd: 1 },
  USD: { symbol: "$", name: "Đô la Mỹ", defaultRateToVnd: 25400 },
  EUR: { symbol: "€", name: "Euro", defaultRateToVnd: 27500 },
  JPY: { symbol: "¥", name: "Yên Nhật", defaultRateToVnd: 168 },
  THB: { symbol: "฿", name: "Baht Thái", defaultRateToVnd: 740 },
  SGD: { symbol: "S$", name: "Đô la Singapore", defaultRateToVnd: 19000 },
  KRW: { symbol: "₩", name: "Won Hàn Quốc", defaultRateToVnd: 18.5 },
};
