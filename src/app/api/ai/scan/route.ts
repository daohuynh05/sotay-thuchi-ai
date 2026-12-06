import { NextResponse } from "next/server";
import { checkRateLimit, createInteractionWithFallback, getClientIp } from "@/lib/gemini";
import type { ParsedAiTransaction } from "@/lib/types";

interface ScanRequestBody {
  imageBase64: string; // pure base64 without data: prefix
  mimeType: string;
  today: string;
  wallets: string[];
  categories: { name: string; kind: "expense" | "income" }[];
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`scan:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Bạn đã vượt quá giới hạn lượt quét AI trong giờ này." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as ScanRequestBody;
    if (!body.imageBase64 || !body.mimeType) {
      return NextResponse.json({ error: "Thiếu dữ liệu hình ảnh hóa đơn." }, { status: 400 });
    }

    const today = body.today || new Date().toISOString().slice(0, 10);
    const walletNames = Array.isArray(body.wallets) ? body.wallets : [];
    const catPromptList = (body.categories || [])
      .map((c) => `- ${c.name} (${c.kind === "income" ? "Thu" : "Chi"})`)
      .join("\n");

    const systemInstruction = `Bạn là chuyên gia OCR hóa đơn và ảnh chụp màn hình chuyển khoản ngân hàng Việt Nam (VCB, Techcombank, MB, ACB, TPBank, MoMo, ZaloPay, hóa đơn siêu thị, quán ăn).
Nhiệm vụ: Trích xuất chính xác tổng số tiền thanh toán thực tế, tên cửa hàng/nội dung chuyển khoản, ngày giao dịch (nếu không thấy trên ảnh thì dùng ${today}), đoán ví tương ứng (${walletNames.join(", ")}) và chọn hạng mục phù hợp nhất trong danh sách:
${catPromptList}`;

    const result = await createInteractionWithFallback({
      store: false,
      system_instruction: systemInstruction,
      input: [
        {
          type: "text",
          text: "Hãy đọc hình ảnh hóa đơn / biến động chuyển khoản này và trả về danh sách giao dịch JSON chuẩn xác.",
        },
        {
          type: "image",
          data: body.imageBase64,
          mime_type: body.mimeType,
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            merchant: { type: "string" },
            summary: { type: "string" },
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
      return NextResponse.json(
        {
          error:
            "Tính năng Quét hóa đơn / Ảnh chuyển khoản (OCR) cần cấu hình GEMINI_API_KEY trong tệp .env.local của server.",
          missingApiKey: true,
        },
        { status: 503 }
      );
    }

    const raw = (result.interaction as { output_text?: string }).output_text || "{}";
    const parsed = JSON.parse(raw) as {
      merchant?: string;
      summary?: string;
      transactions?: ParsedAiTransaction[];
    };

    return NextResponse.json({
      merchant: parsed.merchant || "",
      summary: parsed.summary || "",
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      mode: "gemini",
      model: result.model,
    });
  } catch (err) {
    console.error("[AI Scan Error]", err);
    return NextResponse.json(
      { error: "Không thể đọc hình ảnh hóa đơn. Hãy thử chụp ảnh rõ nét hơn." },
      { status: 500 }
    );
  }
}
