import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { checkRateLimit, clearRateLimit, recordFailedAttempt } from "@/lib/rate-limit";
import type { UserRole } from "@/lib/rkas-rules";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username dan password wajib diisi" },
        { status: 400 }
      );
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rateKey = `${ip}:${username}`;
    const limit = checkRateLimit(rateKey);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan login gagal. Coba lagi beberapa menit lagi." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      recordFailedAttempt(rateKey);
      return NextResponse.json(
        { error: "Username atau password salah" },
        { status: 401 }
      );
    }

    clearRateLimit(rateKey);
    const sessionUser = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role as UserRole,
    };

    await setSessionCookie(sessionUser);
    return NextResponse.json({ user: sessionUser });
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid" }, { status: 400 });
  }
}
