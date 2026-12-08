import { NextResponse } from "next/server";
import { SESSION_COOKIE, logoutCurrent, sessionCookieOptions } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await logoutCurrent();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(new Date(0)), maxAge: 0 });
    return res;
  } catch (error) {
    return toErrorResponse(error);
  }
}
