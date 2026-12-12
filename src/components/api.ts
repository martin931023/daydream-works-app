"use client";

export class ApiError extends Error {}

export async function send(url: string, options: { method?: string; body?: unknown } = {}) {
  const method = options.method ?? "POST";
  const body = options.body;
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetch(url, {
    method,
    headers: body !== undefined && !isForm ? { "Content-Type": "application/json" } : undefined,
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    // A failed sign-in is a 401 with a message for this form. Redirecting here
    // reloads /login and wipes that message before it can render.
    if (!url.includes("/api/auth/login")) {
      window.location.href = "/login";
      throw new ApiError("Please sign in.");
    }
    throw new ApiError(typeof data.error === "string" ? data.error : "Email or password is incorrect.");
  }
  if (!res.ok) {
    throw new ApiError(typeof data.error === "string" ? data.error : "Something went wrong.");
  }
  return data as Record<string, unknown>;
}
