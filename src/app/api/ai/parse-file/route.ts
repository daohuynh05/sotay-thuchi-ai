import { NextResponse } from "next/server";
import {
  checkRateLimit,
  createInteractionWithFallback,
  getClientIp,
} from "@/lib/gemini";
import type { ParsedAiTransaction } from "@/lib/types";

interface ParseFileRequestBody {
  fileName?: string;
  rowsText: string;
  defaultWalletName?: string;
  today: string;
  wallets: string[];
  categories: { name: string; kind: "expense" | "income" }[];
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`parse-file:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Bạn đã vượt quá giới hạn lượt đọc file AI trong giờ này. Vui lòng thử lại sau." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as ParseFileRequestBody;
    const rowsText = (body.rowsText || "").trim();
    if (!rowsText) {
      return NextResponse.json({ error: "Nội dung file CSV/Excel trống." }, { status: 400 });
    }

    const today = body.today || new Date().toISOString().slice(0, 10);
    const walletNames = Array.isArray(body.wallets) ? body.wallets : [];
    const defaultWallet = body.defaultWalletName || walletNames[0] || "Ngân hàng VCB";
    const catPromptList = (body.categories || [])
      .map((c) => `- ${c.name} (${c.kind === "income" ? "Thu" : "Chi"})`)
      .join("\n");

    const systemInstruction = `Bạn là chuyên gia phân tích sao kê ngân hàng và bảng tính thu chi tại Việt Nam (Vietcombank, Techcombank, MB, ACB, TPBank, BIDV, VPBank, MoMo, ZaloPay, MISA, Money Lover, Excel/CSV tùy chỉnh).

Nhiệm vụ: Đọc dữ liệu bảng CSV dưới đây (file: "${body.fileName || "saoke.csv"}") và trích xuất TẤT CẢ các dòng giao dịch tài chính hợp lệ thành mảng JSON.

Quy tắc bắt buộc:
1. Bỏ qua các dòng tiêu đề cột, dòng trống, dòng tổng kết ("Tổng cộng", "Số dư đầu kỳ", "Số dư cuối kỳ", thông tin tài khoản).
2. Nhận diện chính xác loại giao dịch:
   - "expense" nếu là tiền ra / ghi nợ / số âm / chi tiêu.
   - "income" nếu là tiền vào / ghi có / nhận lương / hoàn tiền / số dương ở cột thu.
   - "transfer" nếu rõ ràng là chuyển tiền nội bộ giữa các tài khoản của chính người dùng.
3. "amount" LUÔN là số dương (VNĐ nguyên, VD 55000, không có dấu phẩy/chấm/ký hiệu tiền tệ).
4. "date" định dạng chuẩn YYYY-MM-DD (chuyển đổi từ dd/mm/yyyy, dd-mm-yy hoặc ngày trong file; nếu thiếu thì dùng ${today}).
5. "note": Làm sạch diễn giải ngân hàng rườm rà (VD: "MBVCB.123456.GRABFOOD..." -> "Đặt đồ ăn GrabFood") thành ghi chú tiếng Việt ngắn gọn, dễ hiểu.
6. "categoryName": Chọn ĐÚNG tên hạng mục khớp nhất trong danh sách sau:
${catPromptList}
7. "walletName": Nếu file không chỉ rõ từng ví, dùng "${defaultWallet}". Danh sách ví hiện có: ${walletNames.join(", ")}.`;

    const result = await createInteractionWithFallback({
      store: false,
      system_instruction: systemInstruction,
      input: `Dữ liệu sao kê / CSV cần phân tích:\n\n${rowsText}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            summary: { type: "string", description: "Tóm tắt ngắn gọn nguồn sao kê/file vừa đọc" },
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
            "Tính năng AI đọc file CSV/Excel sao kê cần cấu hình GEMINI_API_KEY trên server.",
          missingApiKey: true,
        },
        { status: 503 }
      );
    }

    const raw = (result.interaction as { output_text?: string }).output_text || "{}";
    const parsed = JSON.parse(raw) as {
      summary?: string;
      transactions?: ParsedAiTransaction[];
    };

    const validTransactions = (Array.isArray(parsed.transactions) ? parsed.transactions : []).filter(
      (t) => Number.isFinite(Number(t.amount)) && Number(t.amount) > 0
    );

    return NextResponse.json({
      summary: parsed.summary || "",
      transactions: validTransactions,
      mode: "gemini",
      model: result.model,
    });
  } catch (err) {
    console.error("[AI Parse File Error]", err);
    return NextResponse.json(
      { error: "Không thể đọc file CSV/Excel lúc này. Hãy thử file gọn hơn hoặc kiểm tra định dạng." },
      { status: 500 }
    );
  }
}
