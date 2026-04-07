"use client";

import { useEffect, useRef, useState } from "react";

type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  text: string;
};

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [username, setUsername] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [me, msgRes] = await Promise.all([
          fetch("/api/auth/me"),
          fetch("/api/messages"),
        ]);
        if (cancelled) return;
        if (me.ok) {
          const u = (await me.json()) as { username?: string | null };
          setUsername(u.username ?? null);
        }
        if (msgRes.ok) {
          const data = (await msgRes.json()) as {
            messages: Array<{
              id: number;
              role: "user" | "assistant";
              content: string;
            }>;
          };
          setMessages(
            data.messages.map((m) => ({
              id: m.id,
              role: m.role,
              text: m.content,
            })),
          );
        }
      } finally {
        if (!cancelled) setBootLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  async function loadMessagesIntoState() {
    const r = await fetch("/api/messages");
    if (!r.ok) return;
    const data = (await r.json()) as {
      messages: Array<{
        id: number;
        role: "user" | "assistant";
        content: string;
      }>;
    };
    setMessages(
      data.messages.map((m) => ({
        id: m.id,
        role: m.role,
        text: m.content,
      })),
    );
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text || loading) return;

    const tempId = -Date.now();
    setInput("");
    setMessages((prev) => [...prev, { id: tempId, role: "user", text }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };

      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setMessages((prev) => [
          ...prev,
          {
            id: -Date.now(),
            role: "assistant",
            text: data.error ?? "出了点小问题，请稍后再试～",
          },
        ]);
        return;
      }

      if (typeof data.reply === "string" && data.reply.length > 0) {
        await loadMessagesIntoState();
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setMessages((prev) => [
          ...prev,
          {
            id: -Date.now(),
            role: "assistant",
            text: "没有收到回答，可以再问一次哦。",
          },
        ]);
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setMessages((prev) => [
        ...prev,
        {
          id: -Date.now(),
          role: "assistant",
          text: "网络好像断开了，检查一下网络再问吧～",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  if (bootLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-amber-50 via-sky-50 to-emerald-50 text-lg text-slate-600">
        加载中…
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-gradient-to-b from-amber-50 via-sky-50 to-emerald-50">
      <header className="shrink-0 border-b border-amber-200/80 bg-white/70 px-4 py-4 shadow-sm backdrop-blur-sm">
        <div className="relative mx-auto max-w-2xl text-center">
          <button
            type="button"
            onClick={() => void logout()}
            className="absolute right-0 top-0 rounded-xl border-2 border-amber-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-amber-50"
          >
            退出登录
          </button>
          <h1 className="text-2xl font-bold tracking-wide text-amber-600">小智老师</h1>
          <p className="mt-1 text-base text-slate-600">
            {username ? `${username}，` : ""}
            有问题尽管问，一起长知识 ✨
          </p>
        </div>
      </header>

      <div
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 overflow-y-auto px-4 py-5"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.length === 0 && (
          <p className="mt-8 text-center text-lg leading-relaxed text-slate-500">
            在下方输入你的问题，点「发送」，小智老师会回答你～
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-md bg-sky-400 px-4 py-3 text-lg leading-relaxed text-white shadow-md"
                  : "max-w-[85%] rounded-2xl rounded-bl-md border-2 border-[var(--chat-border)] bg-[var(--chat-bot)] px-4 py-3 text-lg leading-relaxed text-slate-800 shadow-sm"
              }
            >
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-md border-2 border-[var(--chat-border)] bg-white/90 px-4 py-3 text-lg text-amber-700">
              小智老师正在想……
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <footer className="shrink-0 border-t border-amber-200/80 bg-white/90 p-4 shadow-[0_-4px_20px_rgba(251,191,36,0.15)] backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl gap-3">
          <label htmlFor="question" className="sr-only">
            输入你的问题
          </label>
          <input
            id="question"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder="在这里输入问题……"
            disabled={loading}
            className="min-h-[52px] flex-1 rounded-xl border-2 border-amber-200 bg-white px-4 text-lg outline-none ring-sky-300 transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => void sendMessage()}
            disabled={loading || !input.trim()}
            className="min-h-[52px] shrink-0 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-6 text-lg font-semibold text-white shadow-md transition hover:from-amber-500 hover:to-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            发送
          </button>
        </div>
      </footer>
    </main>
  );
}
