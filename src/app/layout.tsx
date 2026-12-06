import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sổ Tay Thu Chi AI — Quản lý tài chính cá nhân & gia đình",
  description:
    "Ứng dụng web PWA quản lý thu chi Local-first tích hợp Gemini AI, siêu tùy biến đa theme kèm Illustration và báo cáo Dual biến động nhiều tháng.",
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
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
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
      </head>
      <body className="antialiased selection:bg-emerald-500/20">{children}</body>
    </html>
  );
}
