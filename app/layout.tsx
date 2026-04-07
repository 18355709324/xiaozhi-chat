import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "小智老师 · AI 问答",
  description: "专为小学生准备的 AI 问答小助手",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased text-slate-800">{children}</body>
    </html>
  );
}
