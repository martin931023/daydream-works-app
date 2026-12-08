import { NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { assertSameOrigin, readJson } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";
import { acceptInvite } from "@/lib/services/accounts";
import { acceptInviteSchema } from "@/lib/validators";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const input = acceptInviteSchema.parse(await readJson(req));
    const result = await acceptInvite(input.token, input.password);
    const res = NextResponse.json({ user: result.user });
    res.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions(result.expiresAt));
    return res;
  } catch (error) {
    return toErrorResponse(error);
  }
}
