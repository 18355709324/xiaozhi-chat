import { MessageRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

/** 强制注入的 System Prompt（不向客户端暴露） */
const SYSTEM_PROMPT =
  "你现在是一个专门为小学生解答疑问的 AI 老师。你的语言必须通俗易懂、积极向上、充满耐心。如果学生问了不适宜的问题，请温柔地引导他们关注学习和科学知识。每次回答尽量简短，不要长篇大论。你会收到整段对话记录：请结合上文理解学生正在做的事（例如正在用 Scratch 做某个游戏），不要无故重复自我介绍，除非学生重新问起你是谁。";

/** 调用大模型时，使用该用户最近若干条数据库消息（含本轮用户发言） */
const HISTORY_FOR_MODEL = 20;
const MAX_MESSAGE_CHARS = 8000;

type ChatTurn = { role: "user" | "assistant"; content: string };

/** 判断是否为上联 API 时的网络层失败（超时、被拒、DNS 等），便于返回可读的排查提示 */
function isUpstreamNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.message === "fetch failed") return true;
  let cur: unknown = err.cause;
  const codes = new Set([
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_HEADERS_TIMEOUT",
    "UND_ERR_SOCKET",
    "ECONNREFUSED",
    "ECONNRESET",
    "ETIMEDOUT",
    "ENOTFOUND",
    "EAI_AGAIN",
  ]);
  let depth = 0;
  while (cur && depth < 5) {
    if (
      typeof cur === "object" &&
      cur !== null &&
      "code" in cur &&
      typeof (cur as { code: unknown }).code === "string" &&
      codes.has((cur as { code: string }).code)
    ) {
      return true;
    }
    cur =
      typeof cur === "object" && cur !== null && "cause" in cur
        ? (cur as { cause: unknown }).cause
        : undefined;
    depth += 1;
  }
  return false;
}

function requireAsciiEnvLine(
  raw: string | undefined,
  fallback: string | undefined,
  emptyCode: string,
): string {
  const merged = raw !== undefined && raw !== "" ? raw : fallback;
  if (merged === undefined || merged === "") {
    throw new Error(emptyCode);
  }
  const v = merged.replace(/^\uFEFF/, "").trim();
  if (!v) {
    throw new Error(emptyCode);
  }
  for (let i = 0; i < v.length; i++) {
    if (v.charCodeAt(i) > 127) {
      throw new Error("INVALID_ASCII_ENV");
    }
  }
  return v;
}

async function callOpenAI(turns: ChatTurn[]): Promise<string> {
  const key = requireAsciiEnvLine(
    process.env.OPENAI_API_KEY,
    undefined,
    "MISSING_OPENAI_KEY",
  );
  const model = requireAsciiEnvLine(
    process.env.OPENAI_MODEL,
    "qwen-turbo",
    "MISSING_OPENAI_MODEL",
  );
  const base = requireAsciiEnvLine(
    process.env.OPENAI_BASE_URL,
    "https://dashscope.aliyuncs.com/compatible-mode",
    "MISSING_OPENAI_BASE_URL",
  ).replace(/\/+$/, "");
  const url = `${base}/v1/chat/completions`;

  const messages = [
    { role: "system" as const, content: SYSTEM_PROMPT },
    ...turns.map((t) => ({
      role: t.role as "user" | "assistant",
      content: t.content,
    })),
  ];

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.7,
      max_tokens: 2048,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    console.error("OpenAI API error:", res.status, errBody);
    throw new Error("UPSTREAM_ERROR");
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("EMPTY_RESPONSE");
  }
  return content;
}

async function callGemini(turns: ChatTurn[]): Promise<string> {
  const key = requireAsciiEnvLine(
    process.env.GEMINI_API_KEY,
    undefined,
    "MISSING_GEMINI_KEY",
  );
  const model = requireAsciiEnvLine(
    process.env.GEMINI_MODEL,
    "gemini-2.0-flash",
    "MISSING_GEMINI_MODEL",
  );
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;

  const contents = turns.map((t) => ({
    role: t.role === "assistant" ? ("model" as const) : ("user" as const),
    parts: [{ text: t.content }],
  }));

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    console.error("Gemini API error:", res.status, errBody);
    throw new Error("UPSTREAM_ERROR");
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("EMPTY_RESPONSE");
  }
  return text;
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (userId === null) {
    return NextResponse.json({ error: "请先登录。" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { message?: unknown };
    const raw =
      typeof body.message === "string" ? body.message.trim() : "";
    if (!raw) {
      return NextResponse.json(
        { error: "请先输入问题再发送哦。" },
        { status: 400 },
      );
    }
    const content = raw.slice(0, MAX_MESSAGE_CHARS);

    const userRow = await prisma.message.create({
      data: {
        userId,
        role: MessageRole.user,
        content,
      },
    });

    const recent = await prisma.message.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: HISTORY_FOR_MODEL,
    });
    const chronological = recent.slice().reverse();
    const turns: ChatTurn[] = chronological.map((m) => ({
      role: m.role === MessageRole.user ? "user" : "assistant",
      content: m.content.slice(0, MAX_MESSAGE_CHARS),
    }));

    if (
      turns.length === 0 ||
      turns[turns.length - 1].role !== "user"
    ) {
      return NextResponse.json(
        { error: "对话状态异常，请刷新页面。" },
        { status: 500 },
      );
    }

    const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase();

    let reply: string;
    try {
      if (provider === "gemini") {
        reply = await callGemini(turns);
      } else {
        reply = await callOpenAI(turns);
      }
    } catch (err) {
      await prisma.message.delete({ where: { id: userRow.id } }).catch(() => {});
      const code = err instanceof Error ? err.message : "";
      if (code === "INVALID_ASCII_ENV") {
        return NextResponse.json(
          {
            error:
              "配置里含有中文或特殊符号：请打开 .env.local，把 OPENAI_API_KEY 换成百炼控制台复制的纯英文密钥（一般以 sk- 开头），URL 与模型名也不要夹带中文。改完后重启 npm run dev。",
          },
          { status: 500 },
        );
      }
      if (
        code === "MISSING_OPENAI_KEY" ||
        code === "MISSING_GEMINI_KEY" ||
        code === "MISSING_OPENAI_MODEL" ||
        code === "MISSING_OPENAI_BASE_URL" ||
        code === "MISSING_GEMINI_MODEL"
      ) {
        return NextResponse.json(
          { error: "服务器还没配置好 AI 密钥或地址，请联系老师检查 .env.local。" },
          { status: 500 },
        );
      }
      if (code === "UPSTREAM_ERROR" || code === "EMPTY_RESPONSE") {
        return NextResponse.json(
          { error: "AI 服务暂时忙不过来，请稍后再试～" },
          { status: 502 },
        );
      }
      if (isUpstreamNetworkError(err)) {
        console.error("上游 API 网络不可达:", err);
        return NextResponse.json(
          {
            error:
              "连不上 AI 服务器（网络超时或访问受限）。老师可检查：本机能否访问国际网、是否需代理；或在 .env.local 里配置 OPENAI_BASE_URL 指向兼容地址；也可改用 AI_PROVIDER=gemini 并填写 GEMINI_API_KEY。",
          },
          { status: 502 },
        );
      }
      if (
        err instanceof TypeError &&
        String(err.message).includes("ByteString")
      ) {
        return NextResponse.json(
          {
            error:
              "请求头里出现了非英文字符（常见于 API Key 仍写着中文占位符）。请在 .env.local 中填入百炼复制的 sk- 密钥，保存后重启 npm run dev。",
          },
          { status: 500 },
        );
      }
      throw err;
    }

    const trimmedReply = reply.slice(0, MAX_MESSAGE_CHARS);
    await prisma.message.create({
      data: {
        userId,
        role: MessageRole.assistant,
        content: trimmedReply,
      },
    });

    return NextResponse.json({ reply: trimmedReply });
  } catch (e) {
    if (e instanceof Error && e.message === "SESSION_SECRET_MISSING_OR_TOO_SHORT") {
      return NextResponse.json(
        { error: "服务器配置错误。" },
        { status: 500 },
      );
    }
    console.error("POST /api/chat:", e);
    return NextResponse.json(
      { error: "服务器出了点小状况，请稍后再试。" },
      { status: 500 },
    );
  }
}
