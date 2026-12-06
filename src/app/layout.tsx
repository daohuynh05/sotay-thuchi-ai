import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sổ Tay Thu Chi AI — Quản lý tài chính cá nhân & gia đình",
  description:
    "Ứng dụng web PWA quản lý thu chi Local-first tích hợp Gemini AI, siêu tùy biến đa theme kèm Illustration và báo cáo Dual biến động nhiều tháng.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Thu Chi AI",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0b101b" },
  ],
};

/**
 * Tiny synchronous FOUC-prevention inline script following Modern Web Guidance:
 * Applies stored color-scheme and theme palette immediately before first paint.
 */
const themeInitScript = `
(function(){
  try {
    var s = localStorage.getItem('color-scheme');
    var p = localStorage.getItem('color-palette') || 'emerald';
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (s === 'light' || s === 'dark') {
      if (meta) meta.setAttribute('content', s);
      document.documentElement.dataset.scheme = s;
    } else {
      if (meta) meta.setAttribute('content', 'light dark');
    }
    document.documentElement.dataset.palette = p;
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icon.svg" />
      </head>
      <body className="antialiased selection:bg-emerald-500/20">{children}</body>
    </html>
  );
}
