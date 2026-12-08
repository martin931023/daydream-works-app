import { NextResponse } from "next/server";
import { SESSION_COOKIE, loginWithPassword, sessionCookieOptions } from "@/lib/auth";
import { assertSameOrigin, readJson } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";
import { loginSchema } from "@/lib/validators";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const input = loginSchema.parse(await readJson(req));
    const result = await loginWithPassword(input.email, input.password);
    const res = NextResponse.json({ user: result.user });
    res.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions(result.expiresAt));
    return res;
  } catch (error) {
    return toErrorResponse(error);
  }
}
