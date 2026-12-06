import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sổ Tay Thu Chi AI",
    short_name: "Thu Chi AI",
    description:
      "Ứng dụng PWA quản lý thu chi Local-first tích hợp Gemini AI, đa theme & biểu đồ dual nhiều tháng.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f8fa",
    theme_color: "#059669",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
