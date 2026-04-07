"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "登录失败");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("网络错误，请稍后再试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-amber-50 via-sky-50 to-emerald-50 px-4">
      <div className="w-full max-w-md rounded-3xl border-2 border-amber-200 bg-white/90 p-8 shadow-xl backdrop-blur-sm">
        <h1 className="text-center text-3xl font-bold text-amber-600">小智老师</h1>
        <p className="mt-2 text-center text-lg text-slate-600">同学你好，请先登录 ✨</p>

        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="username" className="mb-2 block text-base font-medium text-slate-700">
              账号
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border-2 border-amber-200 bg-white px-4 py-3 text-lg outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
              placeholder="例如 student1"
              disabled={loading}
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-base font-medium text-slate-700">
              密码
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border-2 border-amber-200 bg-white px-4 py-3 text-lg outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
              placeholder="••••••"
              disabled={loading}
            />
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-700" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !username.trim() || !password}
            className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 py-4 text-lg font-semibold text-white shadow-md transition hover:from-amber-500 hover:to-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "登录中…" : "登录"}
          </button>
        </form>
      </div>
    </main>
  );
}
