import { GoogleGenAI } from "@google/genai";
import type { ParsedAiTransaction } from "./types";

const rateBucket = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(clientKey: string): { allowed: boolean; remaining: number } {
  const limit = Number(process.env.AI_RATE_LIMIT_PER_HOUR || 60);
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const entry = rateBucket.get(clientKey);

  if (!entry || entry.resetAt <= now) {
    rateBucket.set(clientKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }
  if (entry.count >= limit) {
    return { allowed: false, remaining: 0 };
  }
  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count };
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local-client";
}

export function getGeminiClient(): { client: GoogleGenAI; model: string; fallbackModels: string[] } | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const primary = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const pool = [primary, "gemini-3.5-flash-lite", "gemini-4-hydrogen", "gemini-3.1-flash-lite"];
  const fallbackModels = Array.from(new Set(pool));
  return {
    client: new GoogleGenAI({ apiKey }),
    model: primary,
    fallbackModels,
  };
}

export async function createInteractionWithFallback(
  params: Omit<Parameters<GoogleGenAI["interactions"]["create"]>[0], "model">
) {
  const gemini = getGeminiClient();
  if (!gemini) return null;

  let lastError: unknown;
  for (const model of gemini.fallbackModels) {
    try {
      const interaction = await gemini.client.interactions.create({
        ...params,
        model,
      } as Parameters<GoogleGenAI["interactions"]["create"]>[0]);
      return { interaction, model };
    } catch (err) {
      lastError = err;
      console.warn(`[Gemini Fallback] Model ${model} failed, trying next...`);
    }
  }
  throw lastError;
}

/**
 * Built-in Vietnamese natural-language fallback parser so quick-entry works even
 * before the deployer adds GEMINI_API_KEY to .env.local.
 */
export function localVietnameseParseFallback(
  text: string,
  todayISO: string,
  walletNames: string[],
  categoryNames: string[]
): ParsedAiTransaction[] {
  const segments = text
    .split(/[,;\n]+|\bvà\b/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedAiTransaction[] = [];

  for (const seg of segments) {
    // Match Vietnamese money expressions: 55k, 1.5tr, 2 triệu, 500 nghìn, 120000, 35.000đ
    const moneyMatch = seg.match(
      /(\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr|nghìn|nghin|ngàn|ngan|k|đ|d|vnd)?\b/i
    );
    if (!moneyMatch) continue;

    let rawNum = moneyMatch[1];
    const unit = (moneyMatch[2] || "").toLowerCase();
    let amount = 0;

    if (unit === "tr" || unit === "triệu" || unit === "trieu") {
      amount = Math.round(parseFloat(rawNum.replace(",", ".")) * 1_000_000);
    } else if (unit === "tỷ" || unit === "ty") {
      amount = Math.round(parseFloat(rawNum.replace(",", ".")) * 1_000_000_000);
    } else if (unit === "k" || unit === "nghìn" || unit === "nghin" || unit === "ngàn" || unit === "ngan") {
      amount = Math.round(parseFloat(rawNum.replace(",", ".")) * 1_000);
    } else {
      amount = Math.round(Number(rawNum.replace(/[.,]/g, "")));
      if (amount > 0 && amount < 1000) amount *= 1000;
    }

    if (!amount || amount <= 0) continue;

    const lower = seg.toLowerCase();
    const isIncome = /(lương|thưởng|nhận|thu nhập|freelance|bán được|hoàn tiền|lãi)/i.test(lower);
    const type: ParsedAiTransaction["type"] = isIncome ? "income" : "expense";

    // Infer category
    let categoryName = isIncome ? "Thu nhập khác" : "Chi phí khác";
    if (/(cà phê|cafe|coffee|trà sữa|matcha|highlands|phúc long)/i.test(lower)) categoryName = "Cà phê & Trà sữa";
    else if (/(ăn sáng|bánh mì|xôi|phở sáng)/i.test(lower)) categoryName = "Ăn sáng";
    else if (/(chợ|siêu thị|winmart|coop|rau|thịt)/i.test(lower)) categoryName = "Đi chợ / Siêu thị";
    else if (/(ăn|phở|bún|cơm|lẩu|nướng|trưa|tối|bánh)/i.test(lower)) categoryName = "Ăn uống";
    else if (/(xăng|đổ xăng)/i.test(lower)) categoryName = "Đổ xăng";
    else if (/(grab|taxi|be |xanh sm|xe ôm)/i.test(lower)) categoryName = "Grab / Taxi";
    else if (/(gửi xe|rửa xe|sửa xe)/i.test(lower)) categoryName = "Gửi xe / Bảo dưỡng";
    else if (/(điện|nước|internet|wifi|mạng|fpt)/i.test(lower)) categoryName = "Điện, Nước, Internet";
    else if (/(thuê nhà|tiền nhà|trọ)/i.test(lower)) categoryName = "Tiền nhà / Trả góp";
    else if (/(shopee|lazada|tiki|mua|áo|quần|giày)/i.test(lower)) categoryName = "Mua sắm";
    else if (/(thuốc|khám|bệnh viện|nha khoa)/i.test(lower)) categoryName = "Thuốc & Khám bệnh";
    else if (/(gym|thể thao|cầu lông|bơi)/i.test(lower)) categoryName = "Thể thao / Gym";
    else if (/(lương)/i.test(lower)) categoryName = "Lương chính";
    else if (/(thưởng)/i.test(lower)) categoryName = "Thưởng & Phụ cấp";
    else if (/(freelance|dự án)/i.test(lower)) categoryName = "Làm thêm / Freelance";

    // Match user's existing category list if available
    const matchedCat = categoryNames.find((c) => c.toLowerCase() === categoryName.toLowerCase());
    if (matchedCat) categoryName = matchedCat;

    // Infer wallet
    let walletName: string | undefined;
    for (const w of walletNames) {
      const wl = w.toLowerCase();
      if (
        lower.includes(wl) ||
        (wl.includes("vcb") && /\bvcb\b|vietcombank/i.test(lower)) ||
        (wl.includes("momo") && /momo/i.test(lower)) ||
        (wl.includes("tiền mặt") && /tiền mặt|tien mat|tm\b/i.test(lower)) ||
        (wl.includes("ngân hàng") && /bank|ck|chuyển khoản|thẻ/i.test(lower))
      ) {
        walletName = w;
        break;
      }
    }

    // Relative date
    let date = todayISO;
    if (/hôm qua|hom qua/i.test(lower)) {
      const d = new Date(`${todayISO}T12:00:00`);
      d.setDate(d.getDate() - 1);
      date = d.toISOString().slice(0, 10);
    }

    const cleanNote = seg
      .replace(moneyMatch[0], "")
      .replace(/\b(vcb|momo|tiền mặt|tien mat|hôm qua|hom qua)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    results.push({
      type,
      amount,
      note: cleanNote ? cleanNote.charAt(0).toUpperCase() + cleanNote.slice(1) : categoryName,
      categoryName,
      walletName,
      date,
      confidence: 0.72,
    });
  }

  return results;
}
