import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/session";
import { cookies } from "next/headers";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      username?: unknown;
      password?: unknown;
    };
    const username =
      typeof body.username === "string" ? body.username.trim() : "";
    const password =
      typeof body.password === "string" ? body.password : "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "请输入账号和密码。" },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user) {
      return NextResponse.json(
        { error: "账号或密码不正确。" },
        { status: 401 },
      );
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return NextResponse.json(
        { error: "账号或密码不正确。" },
        { status: 401 },
      );
    }

    const token = await createSessionToken(user.id);
    const jar = await cookies();
    jar.set(SESSION_COOKIE, token, sessionCookieOptions());

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message === "SESSION_SECRET_MISSING_OR_TOO_SHORT") {
      return NextResponse.json(
        { error: "服务器未配置 SESSION_SECRET，请联系老师。" },
        { status: 500 },
      );
    }
    console.error("POST /api/auth/login:", e);
    return NextResponse.json(
      { error: "登录失败，请稍后再试。" },
      { status: 500 },
    );
  }
}
