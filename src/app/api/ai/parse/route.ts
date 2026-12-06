import { NextResponse } from "next/server";
import {
  checkRateLimit,
  createInteractionWithFallback,
  getClientIp,
  localVietnameseParseFallback,
} from "@/lib/gemini";
import type { ParsedAiTransaction } from "@/lib/types";

interface ParseRequestBody {
  text: string;
  today: string;
  wallets: string[];
  categories: { name: string; kind: "expense" | "income" }[];
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`parse:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Bạn đã vượt quá giới hạn lượt gọi AI trong giờ này. Vui lòng thử lại sau." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as ParseRequestBody;
    const text = (body.text || "").trim();
    if (!text) {
      return NextResponse.json({ error: "Vui lòng nhập nội dung giao dịch." }, { status: 400 });
    }

    const today = body.today || new Date().toISOString().slice(0, 10);
    const walletNames = Array.isArray(body.wallets) ? body.wallets : [];
    const categoryNames = Array.isArray(body.categories) ? body.categories.map((c) => c.name) : [];

    const catPromptList = (body.categories || [])
      .map((c) => `- ${c.name} (${c.kind === "income" ? "Thu" : "Chi"})`)
      .join("\n");

    const systemInstruction = `Bạn là trợ lý kế toán cá nhân tiếng Việt cực kỳ chính xác.
Nhiệm vụ: Tách câu nhập tự nhiên của người dùng thành danh sách các giao dịch tài chính có cấu trúc JSON.
- Ngày hôm nay là: ${today}. Nếu người dùng nói "hôm qua", "tuần trước", "sáng nay"... hãy tính ra đúng ngày YYYY-MM-DD.
- Đơn vị tiền VNĐ: "55k" = 55000, "1.5tr" = 1500000, "2 triệu 3" = 2300000.
- Danh sách Ví hiện có của người dùng: ${walletNames.join(", ") || "Tiền mặt, Ngân hàng VCB, Ví MoMo"}.
- Danh sách Hạng mục hiện có (hãy chọn tên khớp chính xác nhất):
${catPromptList}
- Nếu một câu chứa nhiều khoản chi/thu (VD: "ăn phở 55k vcb, đổ xăng 70k tiền mặt"), hãy tách thành nhiều phần tử riêng biệt trong mảng transactions.`;

    const result = await createInteractionWithFallback({
      store: false,
      system_instruction: systemInstruction,
      input: text,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            transactions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  type: { type: "string", enum: ["expense", "income", "transfer"] },
                  amount: { type: "number" },
                  note: { type: "string" },
                  categoryName: { type: "string" },
                  walletName: { type: "string" },
                  date: { type: "string", description: "YYYY-MM-DD" },
                  confidence: { type: "number" },
                },
                required: ["type", "amount", "note", "categoryName", "date"],
              },
            },
          },
          required: ["transactions"],
        },
      },
    });

    if (!result) {
      const transactions = localVietnameseParseFallback(text, today, walletNames, categoryNames);
      return NextResponse.json({
        transactions,
        mode: "local-fallback",
        notice:
          "Đang dùng bộ tách tiếng Việt nội bộ (chưa thiết lập GEMINI_API_KEY trên server). Thêm GEMINI_API_KEY để kích hoạt Gemini AI thông minh hơn.",
      });
    }

    const raw = (result.interaction as { output_text?: string }).output_text || "{}";
    const parsed = JSON.parse(raw) as { transactions?: ParsedAiTransaction[] };

    return NextResponse.json({
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      mode: "gemini",
      model: result.model,
    });
  } catch (err) {
    console.error("[AI Parse Error]", err);
    return NextResponse.json(
      { error: "Không thể phân tích nội dung lúc này. Vui lòng thử lại hoặc nhập tay." },
      { status: 500 }
    );
  }
}
