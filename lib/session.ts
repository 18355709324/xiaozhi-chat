import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "./cookie-name";

export { SESSION_COOKIE };

function encodeSecret(): Uint8Array | null {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) return null;
  return new TextEncoder().encode(s);
}

/** 登录成功签发 Cookie 时使用；未配置 SESSION_SECRET 会抛错 */
export function requireSecret(): Uint8Array {
  const k = encodeSecret();
  if (!k) {
    throw new Error("SESSION_SECRET_MISSING_OR_TOO_SHORT");
  }
  return k;
}

export async function createSessionToken(userId: number): Promise<string> {
  return new SignJWT({ sub: String(userId) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(requireSecret());
}

/** Route Handler / Server Component 中读取当前登录用户 id */
export async function getSessionUserId(): Promise<number | null> {
  try {
    const secret = encodeSecret();
    if (!secret) return null;
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secret);
    const sub = payload.sub;
    if (sub === undefined || sub === null) return null;
    const id = parseInt(String(sub), 10);
    return Number.isFinite(id) ? id : null;
  } catch {
    return null;
  }
}

export function sessionCookieOptions(): {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
} {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  };
}
