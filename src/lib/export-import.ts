import * as XLSX from "xlsx";
import { addMultipleTransactions, db, updateSettings } from "./db";
import type { FullBackupPayload, Transaction } from "./types";
import { formatMoney, nowTimeHHmm, todayISO } from "./format";

export async function buildBackupPayload(): Promise<FullBackupPayload> {
  const [
    wallets,
    categories,
    tags,
    transactions,
    budgets,
    recurringRules,
    bills,
    events,
    quickTemplates,
    settings,
  ] = await Promise.all([
    db.wallets.toArray(),
    db.categories.toArray(),
    db.tags.toArray(),
    db.transactions.toArray(),
    db.budgets.toArray(),
    db.recurringRules.toArray(),
    db.bills.toArray(),
    db.events.toArray(),
    db.quickTemplates.toArray(),
    db.settings.toArray(),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: "sotay-thuchi-ai",
    data: {
      wallets,
      categories,
      tags,
      transactions,
      budgets,
      recurringRules,
      bills,
      events,
      quickTemplates,
      settings,
    },
  };
}

export async function exportBackupJSON(): Promise<void> {
  const payload = await buildBackupPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sotay-thuchi-backup-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  await updateSettings({ lastBackupAt: new Date().toISOString() });
}

export async function importBackupJSON(file: File): Promise<{
  transactionsCount: number;
  walletsCount: number;
}> {
  const text = await file.text();
  const parsed = JSON.parse(text) as FullBackupPayload;
  if (!parsed || parsed.app !== "sotay-thuchi-ai" || !parsed.data) {
    throw new Error("Tệp sao lưu không hợp lệ hoặc sai định dạng Sổ Tay Thu Chi AI.");
  }

  await db.transaction(
    "rw",
    [
      db.wallets,
      db.categories,
      db.tags,
      db.transactions,
      db.budgets,
      db.recurringRules,
      db.bills,
      db.events,
      db.quickTemplates,
      db.settings,
    ],
    async () => {
      await Promise.all([
        db.wallets.clear(),
        db.categories.clear(),
        db.tags.clear(),
        db.transactions.clear(),
        db.budgets.clear(),
        db.recurringRules.clear(),
        db.bills.clear(),
        db.events.clear(),
        db.quickTemplates.clear(),
        db.settings.clear(),
      ]);

      await Promise.all([
        db.wallets.bulkPut(parsed.data.wallets || []),
        db.categories.bulkPut(parsed.data.categories || []),
        db.tags.bulkPut(parsed.data.tags || []),
        db.transactions.bulkPut(parsed.data.transactions || []),
        db.budgets.bulkPut(parsed.data.budgets || []),
        db.recurringRules.bulkPut(parsed.data.recurringRules || []),
        db.bills.bulkPut(parsed.data.bills || []),
        db.events.bulkPut(parsed.data.events || []),
        db.quickTemplates.bulkPut(parsed.data.quickTemplates || []),
        db.settings.bulkPut(parsed.data.settings || []),
      ]);
    }
  );

  return {
    transactionsCount: parsed.data.transactions?.length ?? 0,
    walletsCount: parsed.data.wallets?.length ?? 0,
  };
}

export async function exportExcelWorkbook(): Promise<void> {
  const [wallets, categories, tags, transactions, budgets] = await Promise.all([
    db.wallets.toArray(),
    db.categories.toArray(),
    db.tags.toArray(),
    db.transactions.orderBy("date").reverse().toArray(),
    db.budgets.toArray(),
  ]);

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const tagMap = new Map(tags.map((t) => [t.id, t.name]));

  const txRows = transactions.map((tx) => ({
    "Ngày": tx.date,
    "Giờ": tx.time || "",
    "Loại":
      tx.type === "expense"
        ? "Chi tiêu"
        : tx.type === "income"
          ? "Thu nhập"
          : tx.type === "transfer"
            ? "Chuyển khoản"
            : "Điều chỉnh",
    "Số tiền (VNĐ)": tx.amount,
    "Ví nguồn": walletMap.get(tx.walletId) || tx.walletId,
    "Ví đích": tx.toWalletId ? walletMap.get(tx.toWalletId) || tx.toWalletId : "",
    "Hạng mục": tx.splits?.length
      ? tx.splits.map((s) => `${catMap.get(s.categoryId) || ""}: ${s.amount}`).join(" | ")
      : tx.categoryId
        ? catMap.get(tx.categoryId) || ""
        : "",
    "Nhãn (Tags)": tx.tagIds.map((id) => `#${tagMap.get(id) || id}`).join(", "),
    "Ghi chú": tx.note,
    "Không tính báo cáo": tx.excludeFromReport ? "Có" : "Không",
    "Nguồn": tx.source || "manual",
  }));

  const walletRows = wallets.map((w) => ({
    "Tên ví": w.name,
    "Loại": w.type,
    "Tiền tệ": w.currency,
    "Số dư ban đầu": w.initialBalance,
    "Số dư hiện tại": w.balance,
    "Loại trừ tổng": w.excludeFromTotal ? "Có" : "Không",
  }));

  const budgetRows = budgets.map((b) => ({
    "Tên ngân sách": b.name,
    "Hạn mức": b.amount,
    "Cộng dồn (Rollover)": b.rollover ? "Bật" : "Tắt",
    "Ngưỡng cảnh báo (%)": b.alertThreshold,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(txRows), "Giao dich");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(walletRows), "Vi Tai khoan");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(budgetRows), "Ngan sach");

  XLSX.writeFile(wb, `sotay-thuchi-${todayISO()}.xlsx`);
  await updateSettings({ lastBackupAt: new Date().toISOString() });
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Trigger download or native iOS Share Sheet (for iOS PWA compatibility where <a download> is limited).
 */
async function deliverBlobFile(blob: Blob, filename: string, title: string): Promise<"shared" | "downloaded"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return "shared";
      }
    } catch (err) {
      // If user dismissed share sheet, do not force fallback error; if unsupported, fall through to download
      if (err instanceof Error && err.name === "AbortError") {
        return "shared";
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return "downloaded";
}

/**
 * Export transactions as UTF-8 BOM CSV (opens cleanly in Excel & Numbers with full Vietnamese diacritics).
 */
export async function exportTransactionsCSV(
  customTransactions?: Transaction[],
  filenameSuffix?: string
): Promise<"shared" | "downloaded"> {
  const [wallets, categories, tags, allTx] = await Promise.all([
    db.wallets.toArray(),
    db.categories.toArray(),
    db.tags.toArray(),
    customTransactions ? Promise.resolve(customTransactions) : db.transactions.orderBy("date").reverse().toArray(),
  ]);

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const tagMap = new Map(tags.map((t) => [t.id, t.name]));

  const headers = [
    "Ngày",
    "Giờ",
    "Loại",
    "Số tiền (VNĐ)",
    "Ví nguồn",
    "Ví đích",
    "Hạng mục",
    "Nhãn (Tags)",
    "Ghi chú",
    "Không tính báo cáo",
    "Nguồn",
  ];

  const rows = allTx.map((tx) => {
    const typeLabel =
      tx.type === "expense"
        ? "Chi tiêu"
        : tx.type === "income"
          ? "Thu nhập"
          : tx.type === "transfer"
            ? "Chuyển khoản"
            : "Điều chỉnh";
    const catText = tx.splits?.length
      ? tx.splits.map((s) => `${catMap.get(s.categoryId) || ""}: ${s.amount}`).join(" | ")
      : tx.categoryId
        ? catMap.get(tx.categoryId) || ""
        : "";
    const tagText = tx.tagIds.map((id) => `#${tagMap.get(id) || id}`).join(" ");

    return [
      tx.date,
      tx.time || "",
      typeLabel,
      tx.amount,
      walletMap.get(tx.walletId) || tx.walletId,
      tx.toWalletId ? walletMap.get(tx.toWalletId) || tx.toWalletId : "",
      catText,
      tagText,
      tx.note,
      tx.excludeFromReport ? "Có" : "Không",
      tx.source || "manual",
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
  const suffix = filenameSuffix ? `-${filenameSuffix}` : "";
  const mode = await deliverBlobFile(blob, `sotay-thuchi${suffix}-${todayISO()}.csv`, "Sổ giao dịch CSV");
  await updateSettings({ lastBackupAt: new Date().toISOString() });
  return mode;
}

/**
 * Import transactions from a CSV file (compatible with our exported CSV or basic spreadsheet CSVs).
 */
export async function importTransactionsCSV(file: File): Promise<number> {
  const raw = (await file.text()).replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new Error("Tệp CSV trống hoặc không có dòng dữ liệu.");

  const parseCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const [wallets, categories] = await Promise.all([db.wallets.toArray(), db.categories.toArray()]);
  const defaultWalletId = wallets[0]?.id || "wal_cash";
  const defaultExpCat = categories.find((c) => c.kind === "expense")?.id || "cat_other_exp";
  const defaultIncCat = categories.find((c) => c.kind === "income")?.id || "cat_other_inc";

  const toAdd: Omit<Transaction, "id" | "createdAt" | "updatedAt">[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 4) continue;

    const dateVal = /^\d{4}-\d{2}-\d{2}$/.test(cols[0]) ? cols[0] : todayISO();
    const timeVal = cols[1] || nowTimeHHmm();
    const typeRaw = (cols[2] || "").toLowerCase();
    const amountVal = Math.abs(Number(String(cols[3] || "0").replace(/[^0-9.-]/g, "")));
    if (!amountVal || !Number.isFinite(amountVal)) continue;

    const isIncome = typeRaw.includes("thu") || typeRaw.includes("income");
    const isTransfer = typeRaw.includes("chuyển") || typeRaw.includes("transfer");
    const txType: Transaction["type"] = isTransfer ? "transfer" : isIncome ? "income" : "expense";

    const walletName = (cols[4] || "").toLowerCase();
    const matchedWallet = wallets.find((w) => w.name.toLowerCase() === walletName)?.id || defaultWalletId;
    const toWalletName = (cols[5] || "").toLowerCase();
    const matchedToWallet = isTransfer
      ? wallets.find((w) => w.name.toLowerCase() === toWalletName)?.id
      : undefined;

    const catName = (cols[6] || "").toLowerCase();
    const matchedCat =
      categories.find((c) => c.name.toLowerCase() === catName)?.id ||
      (isIncome ? defaultIncCat : defaultExpCat);

    const noteVal = cols[8] || cols[6] || "Nhập từ CSV";

    toAdd.push({
      type: txType,
      amount: Math.round(amountVal),
      walletId: matchedWallet,
      toWalletId: matchedToWallet,
      categoryId: isTransfer ? undefined : matchedCat,
      tagIds: [],
      note: noteVal,
      date: dateVal,
      time: timeVal,
      excludeFromReport: isTransfer || (cols[9] || "").toLowerCase() === "có",
      source: "manual",
    });
  }

  if (toAdd.length === 0) {
    throw new Error("Không tìm thấy dòng giao dịch hợp lệ nào trong tệp CSV.");
  }

  await addMultipleTransactions(toAdd);
  return toAdd.length;
}

export interface ReportImagePayload {
  title: string;
  subtitle: string;
  privacyMode: boolean;
  totalIncome: number;
  totalExpense: number;
  net: number;
  savingsRate: number;
  monthlyRows: { label: string; income: number; expense: number; net: number }[];
  topCategories: { name: string; color: string; amount: number; percent: number }[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Generates a Retina-crisp 1080x1520 PNG Fintech Report Card using the user's ACTIVE CSS Theme Palette.
 * Works 100% reliably on iOS Safari / iOS PWA (supports native Share -> Save to Photos) & Desktop.
 */
export async function exportAnalyticsReportPNG(
  payload: ReportImagePayload
): Promise<"shared" | "downloaded"> {
  const styles = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;

  const bg = v("--theme-bg", "#f6f8fa");
  const card = v("--theme-card", "#ffffff");
  const surface = v("--theme-surface", "#eef2f6");
  const ink = v("--theme-ink", "#0f172a");
  const muted = v("--theme-muted", "#64748b");
  const border = v("--theme-border", "#e2e8f0");
  const primary = v("--theme-primary", "#059669");
  const accent = v("--theme-accent", "#0d9488");
  const onPrimary = v("--theme-on-primary", "#ffffff");
  const incomeColor = v("--finance-income", "#059669");
  const expenseColor = v("--finance-expense", "#e11d48");

  const W = 1080;
  const H = 1520;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ xuất ảnh Canvas.");

  const fmt = (n: number, compact = false) =>
    payload.privacyMode ? "••••••" : formatMoney(n, "VND", compact);

  // Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Top Gradient Banner
  const grad = ctx.createLinearGradient(48, 48, W - 48, 260);
  grad.addColorStop(0, primary);
  grad.addColorStop(1, accent);
  drawRoundedRect(ctx, 48, 48, W - 96, 210, 36);
  ctx.fillStyle = grad;
  ctx.fill();

  // Decorative circles on banner
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(W - 110, 95, 95, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W - 210, 225, 55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Banner Text
  ctx.fillStyle = onPrimary;
  ctx.font = "700 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText("SỔ TAY THU CHI AI • BÁO CÁO TÀI CHÍNH", 86, 108);

  ctx.font = "800 44px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText(payload.title, 86, 168);

  ctx.globalAlpha = 0.9;
  ctx.font = "500 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText(`${payload.subtitle}  •  Xuất ngày ${todayISO()}`, 86, 218);
  ctx.globalAlpha = 1;

  // 3 KPI Cards
  const kpiY = 286;
  const kpiGap = 24;
  const kpiW = (W - 96 - kpiGap * 2) / 3;
  const kpiH = 158;
  const kpis = [
    { label: "TỔNG THU", value: fmt(payload.totalIncome, true), sub: fmt(payload.totalIncome), color: incomeColor },
    { label: "TỔNG CHI", value: fmt(payload.totalExpense, true), sub: fmt(payload.totalExpense), color: expenseColor },
    {
      label: "TIẾT KIỆM",
      value: `${payload.savingsRate}%`,
      sub: `Ròng ${payload.net >= 0 ? "+" : ""}${fmt(payload.net, true)}`,
      color: primary,
    },
  ];

  kpis.forEach((k, idx) => {
    const x = 48 + idx * (kpiW + kpiGap);
    drawRoundedRect(ctx, x, kpiY, kpiW, kpiH, 28);
    ctx.fillStyle = card;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = k.color;
    ctx.font = "800 21px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(k.label, x + 28, kpiY + 46);

    ctx.fillStyle = k.color;
    ctx.font = "800 42px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(k.value, x + 28, kpiY + 102);

    ctx.fillStyle = muted;
    ctx.font = "600 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(k.sub, x + 28, kpiY + 136);
  });

  // Dual Bar + Net Cashflow Chart Card
  const chartCardY = 472;
  const chartCardH = 510;
  drawRoundedRect(ctx, 48, chartCardY, W - 96, chartCardH, 32);
  ctx.fillStyle = card;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = "800 30px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText("Biến động Dual Thu – Chi & Dòng tiền ròng", 84, chartCardY + 56);

  // Legend
  const legendItems = [
    { label: "Thu nhập", color: incomeColor },
    { label: "Chi tiêu", color: expenseColor },
    { label: "Dòng tiền ròng", color: primary },
  ];
  let lx = 84;
  ctx.font = "700 21px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  for (const item of legendItems) {
    drawRoundedRect(ctx, lx, chartCardY + 76, 18, 18, 5);
    ctx.fillStyle = item.color;
    ctx.fill();
    ctx.fillStyle = muted;
    ctx.fillText(item.label, lx + 28, chartCardY + 92);
    lx += 195;
  }

  // Plot area
  const plotX = 148;
  const plotY = chartCardY + 130;
  const plotW = W - 96 - 140;
  const plotH = 310;

  const rows = payload.monthlyRows;
  const maxVal = Math.max(
    1,
    ...rows.map((r) => Math.max(r.income, r.expense, Math.abs(r.net)))
  );
  const niceMax = Math.ceil(maxVal / 1_000_000) * 1_000_000 || maxVal;

  // Gridlines & Y labels
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.font = "600 19px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  for (let g = 0; g <= 4; g++) {
    const ratio = g / 4;
    const gy = plotY + plotH - ratio * plotH;
    ctx.beginPath();
    ctx.setLineDash(g === 0 ? [] : [6, 6]);
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = muted;
    ctx.textAlign = "right";
    ctx.fillText(fmt(niceMax * ratio, true), plotX - 14, gy + 6);
  }
  ctx.textAlign = "left";

  if (rows.length > 0) {
    const stepW = plotW / rows.length;
    const barW = Math.min(34, Math.max(12, stepW * 0.28));
    const netPoints: { x: number; y: number }[] = [];

    rows.forEach((r, i) => {
      const cx = plotX + stepW * i + stepW / 2;
      const incH = (r.income / niceMax) * plotH;
      const expH = (r.expense / niceMax) * plotH;

      // Income Bar
      drawRoundedRect(ctx, cx - barW - 3, plotY + plotH - incH, barW, Math.max(4, incH), 8);
      ctx.fillStyle = incomeColor;
      ctx.fill();

      // Expense Bar
      drawRoundedRect(ctx, cx + 3, plotY + plotH - expH, barW, Math.max(4, expH), 8);
      ctx.fillStyle = expenseColor;
      ctx.fill();

      // Net line point (clamped into plot area)
      const clampedNet = Math.max(0, r.net);
      const netY = plotY + plotH - (clampedNet / niceMax) * plotH;
      netPoints.push({ x: cx, y: netY });

      // X-axis label
      ctx.fillStyle = muted;
      ctx.font = "700 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(rows.length > 7 ? r.label.split("/")[0] : r.label, cx, plotY + plotH + 34);
    });

    // Net Cashflow Line
    ctx.textAlign = "left";
    ctx.strokeStyle = primary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    netPoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();

    for (const pt of netPoints) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = card;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = primary;
      ctx.stroke();
    }
  }

  // Top 5 Categories Card
  const catCardY = 1010;
  const catCardH = 420;
  drawRoundedRect(ctx, 48, catCardY, W - 96, catCardH, 32);
  ctx.fillStyle = card;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = "800 30px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText("Top hạng mục nổi bật", 84, catCardY + 56);

  const topCats = payload.topCategories.slice(0, 5);
  if (topCats.length === 0) {
    ctx.fillStyle = muted;
    ctx.font = "500 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("Chưa có dữ liệu hạng mục trong khoảng thời gian đã chọn.", 84, catCardY + 120);
  } else {
    topCats.forEach((c, idx) => {
      const y = catCardY + 100 + idx * 62;
      // Dot
      ctx.beginPath();
      ctx.arc(96, y + 6, 9, 0, Math.PI * 2);
      ctx.fillStyle = c.color;
      ctx.fill();

      // Category name
      ctx.fillStyle = ink;
      ctx.font = "700 23px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      ctx.fillText(c.name, 120, y + 14);

      // Amount & % right aligned
      ctx.textAlign = "right";
      ctx.fillStyle = ink;
      ctx.font = "800 23px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      ctx.fillText(`${fmt(c.amount)} (${c.percent}%)`, W - 84, y + 14);
      ctx.textAlign = "left";

      // Progress track
      const trackW = W - 168;
      drawRoundedRect(ctx, 84, y + 26, trackW, 12, 6);
      ctx.fillStyle = surface;
      ctx.fill();

      // Progress fill
      const fillW = Math.max(12, (trackW * Math.min(100, c.percent)) / 100);
      drawRoundedRect(ctx, 84, y + 26, fillW, 12, 6);
      ctx.fillStyle = c.color;
      ctx.fill();
    });
  }

  // Footer
  ctx.fillStyle = muted;
  ctx.font = "600 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Tạo bởi Sổ Tay Thu Chi AI  •  sotay-thuchi-ai.vercel.app", W / 2, H - 36);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Không thể xuất tệp ảnh PNG."))),
      "image/png",
      1
    );
  });

  return deliverBlobFile(blob, `baocao-thuchi-${todayISO()}.png`, "Báo cáo Thu Chi AI");
}

/**
 * Personal Google Drive AppData Sync Adapter (Client-side OAuth2).
 * Uses `drive.appdata` scope so each user's backup lives privately inside THEIR OWN Google Drive.
 * Requires `NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_ID` env var when deploying with Drive sync enabled.
 */
const DRIVE_BACKUP_FILENAME = "sotay-thuchi-ai-backup.json";

export interface DriveSyncStatus {
  configured: boolean;
  clientId?: string;
}

export function getGoogleDriveConfig(): DriveSyncStatus {
  const envClientId = process.env.NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_ID?.trim();
  let localClientId = "";
  if (typeof window !== "undefined") {
    try {
      localClientId = localStorage.getItem("google_drive_client_id")?.trim() || "";
    } catch {
      // ignore
    }
  }
  const clientId = envClientId || localClientId;
  return {
    configured: Boolean(clientId && clientId.length > 10),
    clientId,
  };
}

let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Client only"));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (!gisLoadPromise) {
    gisLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Không thể tải Google Identity Services."));
      document.head.appendChild(script);
    });
  }
  return gisLoadPromise;
}

export async function requestGoogleDriveAccessToken(): Promise<{
  accessToken: string;
  email: string | null;
}> {
  const cfg = getGoogleDriveConfig();
  if (!cfg.configured || !cfg.clientId) {
    throw new Error("Chưa cấu hình NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_ID.");
  }

  await loadGoogleIdentityScript();

  const accessToken = await new Promise<string>((resolve, reject) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const oauth2 = (window as any).google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error("Google OAuth2 chưa sẵn sàng."));
      return;
    }
    const client = oauth2.initTokenClient({
      client_id: cfg.clientId,
      scope:
        "https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.email",
      callback: (resp: { access_token?: string; error?: string; error_description?: string }) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || "Đăng nhập Google bị hủy."));
          return;
        }
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: "" });
  });

  let email: string | null = null;
  try {
    const uRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (uRes.ok) {
      const info = (await uRes.json()) as { email?: string };
      email = info.email || null;
    }
  } catch {
    // optional email display
  }

  if (email) {
    await updateSettings({ googleDriveConnectedEmail: email });
  }
  return { accessToken, email };
}

export async function uploadBackupToGoogleDrive(accessToken: string): Promise<{ fileId: string; syncedAt: string }> {
  const payload = await buildBackupPayload();
  const content = JSON.stringify(payload);

  // 1. Check if backup file already exists in appDataFolder
  const listRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=name='${DRIVE_BACKUP_FILENAME}'&fields=files(id,name,modifiedTime)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!listRes.ok) throw new Error("Không thể kết nối Google Drive AppData.");
  const listJson = (await listRes.json()) as { files?: { id: string }[] };
  const existingId = listJson.files?.[0]?.id;

  let fileId = existingId;
  if (existingId) {
    const patchRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: content,
      }
    );
    if (!patchRes.ok) throw new Error("Cập nhật bản sao lưu Google Drive thất bại.");
  } else {
    const metadata = {
      name: DRIVE_BACKUP_FILENAME,
      parents: ["appDataFolder"],
      mimeType: "application/json",
    };
    const boundary = "sotay_thuchi_boundary";
    const body = [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      JSON.stringify(metadata),
      `--${boundary}`,
      "Content-Type: application/json",
      "",
      content,
      `--${boundary}--`,
    ].join("\r\n");

    const createRes = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body,
      }
    );
    if (!createRes.ok) throw new Error("Tạo bản sao lưu Google Drive thất bại.");
    const created = (await createRes.json()) as { id: string };
    fileId = created.id;
  }

  const syncedAt = new Date().toISOString();
  await updateSettings({ lastBackupAt: syncedAt });
  return { fileId: fileId || "", syncedAt };
}

export async function restoreBackupFromGoogleDrive(accessToken: string): Promise<{
  transactionsCount: number;
  walletsCount: number;
}> {
  const listRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=name='${DRIVE_BACKUP_FILENAME}'&fields=files(id,name,modifiedTime)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!listRes.ok) throw new Error("Không thể đọc dữ liệu Google Drive.");
  const listJson = (await listRes.json()) as { files?: { id: string }[] };
  const fileId = listJson.files?.[0]?.id;
  if (!fileId) {
    throw new Error("Chưa tìm thấy bản sao lưu nào trên Google Drive của tài khoản này.");
  }

  const fileRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!fileRes.ok) throw new Error("Tải bản sao lưu Google Drive thất bại.");
  const blob = await fileRes.blob();
  const file = new File([blob], DRIVE_BACKUP_FILENAME, { type: "application/json" });
  return importBackupJSON(file);
}
