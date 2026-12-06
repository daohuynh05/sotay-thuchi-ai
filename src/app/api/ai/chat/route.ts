import { NextResponse } from "next/server";
import { checkRateLimit, createInteractionWithFallback, getClientIp } from "@/lib/gemini";

export interface AiAdvisorHighlight {
  label: string;
  value: string;
  sub?: string;
  tone: "positive" | "warning" | "negative" | "neutral";
}

export interface AiAdvisorStructuredReply {
  headline: string;
  highlights: AiAdvisorHighlight[];
  analysisMarkdown: string;
  actionTips: string[];
  followUpQuestions: string[];
}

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

function buildLocalAdvisorFallback(body: ChatRequestBody): AiAdvisorStructuredReply {
  const { context } = body;
  const latest = context.monthlySummary[context.monthlySummary.length - 1];
  const prev = context.monthlySummary[context.monthlySummary.length - 2];
  const topCat = context.topCategoriesCurrentMonth[0];
  const overBudgets = context.budgetsStatus.filter((b) => b.percent >= 80);

  const fmt = (n: number) => `${new Intl.NumberFormat("vi-VN").format(Math.round(n))}₫`;

  const highlights: AiAdvisorHighlight[] = [
    {
      label: "Tổng số dư",
      value: fmt(context.totalBalance),
      tone: context.totalBalance >= 0 ? "positive" : "negative",
    },
  ];

  if (latest) {
    highlights.push({
      label: `Dòng tiền ${latest.month}`,
      value: `${latest.net >= 0 ? "+" : ""}${fmt(latest.net)}`,
      sub: `Thu ${fmt(latest.income)} • Chi ${fmt(latest.expense)}`,
      tone: latest.net >= 0 ? "positive" : "negative",
    });
  }
  if (topCat) {
    highlights.push({
      label: "Chi lớn nhất",
      value: topCat.name,
      sub: `${fmt(topCat.amount)} (${topCat.percent}%)`,
      tone: topCat.percent >= 40 ? "warning" : "neutral",
    });
  }

  const lines: string[] = [];
  if (latest && prev && prev.expense > 0) {
    const deltaPct = Math.round(((latest.expense - prev.expense) / prev.expense) * 100);
    lines.push(
      `- So với kỳ trước (**${prev.month}**), tổng chi tiêu hiện đang ${
        deltaPct >= 0 ? `tăng **+${deltaPct}%**` : `giảm **${deltaPct}%**`
      }.`
    );
  }
  if (overBudgets.length > 0) {
    lines.push(
      `- Các ngân sách cần chú ý: ${overBudgets.map((b) => `**${b.name}** (${b.percent}%)`).join(", ")}.`
    );
  } else {
    lines.push(`- Tất cả ngân sách hiện tại đều đang nằm gọn trong vùng an toàn dưới **80%**.`);
  }
  lines.push(
    `> Đang hiển thị tóm tắt tự động nội bộ. Khi server có \`GEMINI_API_KEY\`, trợ lý sẽ phân tích sâu hơn theo từng câu hỏi.`
  );

  return {
    headline: `Tóm tắt sức khỏe tài chính kỳ hiện tại của ${context.userName}`,
    highlights,
    analysisMarkdown: lines.join("\n"),
    actionTips: [
      topCat
        ? `Theo dõi sát nhóm ${topCat.name} (đang chiếm ${topCat.percent}% tổng chi) để tối ưu thêm mỗi tuần.`
        : "Duy trì thói quen ghi chép mỗi ngày để có báo cáo nhiều tháng chính xác.",
      "Đặt hạn mức Rollover cho các khoản chi không đều như Mua sắm hoặc Giải trí.",
    ],
    followUpQuestions: [
      "So sánh biến động thu chi 3 tháng gần đây",
      "Gợi ý cách tiết kiệm thêm 2 triệu/tháng",
    ],
  };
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

    const systemInstruction = `Bạn là cố vấn tài chính cá nhân thông minh, gần gũi, nói tiếng Việt tự nhiên, súc tích và hiển thị đẹp trên màn hình điện thoại.
Dựa HOÀN TOÀN vào dữ liệu tài chính thực tế của người dùng dưới đây để trả lời câu hỏi. Không bịa đặt số liệu ngoài dữ liệu cung cấp.

Trả về JSON có cấu trúc chuẩn xác:
- "headline": 1 câu kết luận ngắn gọn, rõ ý nhất (<= 110 ký tự, không dùng dấu **).
- "highlights": 2 đến 3 thẻ chỉ số KPI nổi bật liên quan trực tiếp câu hỏi (label ngắn, value gọn kiểu "4,15tr" hoặc "+14,7tr" hoặc "-18%", sub ngắn gọn nếu cần, tone là "positive" | "warning" | "negative" | "neutral").
- "analysisMarkdown": Phân tích chi tiết, súc tích (dùng danh sách gạch đầu dòng "- ", in đậm "**số tiền**" đúng chỗ, tối đa 4-6 dòng ngắn gọn dễ đọc trên mobile).
- "actionTips": 2 đến 3 gợi ý hành động thực tế có thể làm ngay (mỗi gợi ý 1 câu ngắn, không dùng dấu **).
- "followUpQuestions": 2 câu hỏi gợi ý nối tiếp ngắn gọn để người dùng chạm hỏi tiếp.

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
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            headline: { type: "string" },
            highlights: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  value: { type: "string" },
                  sub: { type: "string" },
                  tone: { type: "string", enum: ["positive", "warning", "negative", "neutral"] },
                },
                required: ["label", "value", "tone"],
              },
            },
            analysisMarkdown: { type: "string" },
            actionTips: {
              type: "array",
              items: { type: "string" },
            },
            followUpQuestions: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: ["headline", "highlights", "analysisMarkdown", "actionTips", "followUpQuestions"],
        },
      },
    });

    if (!result) {
      const structured = buildLocalAdvisorFallback(body);
      return NextResponse.json({
        structured,
        answer: `${structured.headline}\n${structured.analysisMarkdown}`,
        mode: "local-fallback",
      });
    }

    const raw = (result.interaction as { output_text?: string }).output_text || "{}";
    let structured: AiAdvisorStructuredReply;
    try {
      const parsed = JSON.parse(raw) as Partial<AiAdvisorStructuredReply>;
      structured = {
        headline: parsed.headline || "Phân tích tài chính từ dữ liệu của bạn",
        highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 4) : [],
        analysisMarkdown: parsed.analysisMarkdown || "",
        actionTips: Array.isArray(parsed.actionTips) ? parsed.actionTips.slice(0, 4) : [],
        followUpQuestions: Array.isArray(parsed.followUpQuestions)
          ? parsed.followUpQuestions.slice(0, 3)
          : [],
      };
    } catch {
      structured = {
        headline: "Phân tích từ Trợ lý Tài chính AI",
        highlights: [],
        analysisMarkdown: raw,
        actionTips: [],
        followUpQuestions: [],
      };
    }

    return NextResponse.json({
      structured,
      answer: `${structured.headline}\n${structured.analysisMarkdown}`,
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
