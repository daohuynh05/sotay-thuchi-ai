import * as XLSX from "xlsx";
import { db, updateSettings } from "./db";
import type { FullBackupPayload } from "./types";
import { todayISO } from "./format";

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
