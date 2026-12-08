import { NextResponse } from "next/server";
import { AppError, toErrorResponse } from "./errors";

export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return;
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError(403, "Cross-origin request blocked.");
  }
  if (originHost !== host) {
    throw new AppError(403, "Cross-origin request blocked.");
  }
}

export async function readJson(req: Request) {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "The request could not be read.");
  }
}

export async function handle(req: Request, fn: () => Promise<unknown>) {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") assertSameOrigin(req);
    const data = await fn();
    if (data instanceof Response) return data;
    return NextResponse.json(data ?? { ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export function queryFrom(url: string) {
  const { searchParams } = new URL(url);
  return Object.fromEntries(searchParams.entries());
}
