import { NextResponse } from "next/server";
import { checkRateLimit, createInteractionWithFallback, getClientIp } from "@/lib/gemini";

interface ChatRequestBody {
  question: string;
  history?: { role: "user" | "assistant"; content: string }[];
  context: {
    userName: string;
    totalBalance: number;
    paydayOfMonth: number;
    monthlySummary: { month: string; income: number; expense: number; net: number }[];
    topCategoriesCurrentMonth: { name: string; amount: number; percent: number }[];
    budgetsStatus: { name: string; spent: number; limit: number; percent: number }[];
    recentTransactions: { date: string; type: string; amount: number; category: string; note: string }[];
  };
}

function buildLocalAdvisorFallback(body: ChatRequestBody): string {
  const { context } = body;
  const latest = context.monthlySummary[context.monthlySummary.length - 1];
  const prev = context.monthlySummary[context.monthlySummary.length - 2];
  const topCat = context.topCategoriesCurrentMonth[0];
  const overBudgets = context.budgetsStatus.filter((b) => b.percent >= 80);

  const fmt = (n: number) => `${new Intl.NumberFormat("vi-VN").format(Math.round(n))}₫`;

  const lines: string[] = [
    `**Tóm tắt nhanh tài chính của ${context.userName}:**`,
    `- Tổng số dư hiện tại: **${fmt(context.totalBalance)}**`,
  ];

  if (latest) {
    lines.push(
      `- Kỳ gần nhất (${latest.month}): Thu **${fmt(latest.income)}**, Chi **${fmt(latest.expense)}**, Dòng tiền ròng **${latest.net >= 0 ? "+" : ""}${fmt(latest.net)}**.`
    );
  }
  if (latest && prev && prev.expense > 0) {
    const deltaPct = Math.round(((latest.expense - prev.expense) / prev.expense) * 100);
    lines.push(
      `- So với kỳ trước (${prev.month}): chi tiêu đang ${deltaPct >= 0 ? `tăng **+${deltaPct}%**` : `giảm **${deltaPct}%**`}.`
    );
  }
  if (topCat) {
    lines.push(`- Hạng mục chi nhiều nhất kỳ này: **${topCat.name}** (${fmt(topCat.amount)} — chiếm ${topCat.percent}%).`);
  }
  if (overBudgets.length > 0) {
    lines.push(
      `- ⚠️ Ngân sách cần chú ý: ${overBudgets.map((b) => `**${b.name}** (${b.percent}%)`).join(", ")}.`
    );
  } else {
    lines.push(`- ✅ Tất cả ngân sách hiện đang trong vùng an toàn dưới 80%.`);
  }

  lines.push(
    `\n> *Lưu ý: Chưa cấu hình \`GEMINI_API_KEY\` trên server nên đang hiển thị phân tích tự động nội bộ. Hãy thêm \`GEMINI_API_KEY\` vào \`.env.local\` để trò chuyện chuyên sâu với Gemini AI.*`
  );
  return lines.join("\n");
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`chat:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Bạn đã vượt quá giới hạn lượt hỏi AI trong giờ này." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as ChatRequestBody;
    const question = (body.question || "").trim();
    if (!question) {
      return NextResponse.json({ error: "Vui lòng nhập câu hỏi." }, { status: 400 });
    }

    const systemInstruction = `Bạn là cố vấn tài chính cá nhân thông minh, gần gũi, nói tiếng Việt tự nhiên và súc tích.
Dựa HOÀN TOÀN vào dữ liệu tài chính thực tế của người dùng dưới đây để trả lời câu hỏi, chỉ ra con số cụ thể (định dạng VNĐ dễ đọc), phát hiện bất thường và đưa ra 2-3 gợi ý thực tế có thể làm ngay. Không bịa số liệu ngoài dữ liệu cung cấp.

DỮ LIỆU TÀI CHÍNH CỦA NGƯỜI DÙNG:
${JSON.stringify(body.context, null, 2)}`;

    const historyText = (body.history || [])
      .slice(-6)
      .map((m) => `${m.role === "user" ? "Người dùng" : "Trợ lý"}: ${m.content}`)
      .join("\n");

    const prompt = historyText
      ? `Lịch sử hội thoại gần đây:\n${historyText}\n\nCâu hỏi mới: ${question}`
      : question;

    const result = await createInteractionWithFallback({
      store: false,
      system_instruction: systemInstruction,
      input: prompt,
    });

    if (!result) {
      return NextResponse.json({
        answer: buildLocalAdvisorFallback(body),
        mode: "local-fallback",
      });
    }

    const answer = (result.interaction as { output_text?: string }).output_text;

    return NextResponse.json({
      answer: answer || "Xin lỗi, mình chưa thể phân tích câu hỏi này. Hãy thử hỏi cụ thể hơn nhé!",
      mode: "gemini",
      model: result.model,
    });
  } catch (err) {
    console.error("[AI Chat Error]", err);
    return NextResponse.json(
      { error: "Không thể kết nối Trợ lý AI lúc này. Vui lòng thử lại sau." },
      { status: 500 }
    );
  }
}
