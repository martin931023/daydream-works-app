import { expect, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import { addDays, klToday } from "../src/lib/dates";

export const password = "Test-password-1";
export const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

export const users = {
  admin: { email: "admin@daydream.test", name: "Amelia Tan" },
  pm1: { email: "pm1@daydream.test", name: "Lina Rahman" },
  pm2: { email: "pm2@daydream.test", name: "Daniel Ong" },
  member1: { email: "member1@daydream.test", name: "Aina Yusuf" },
  member2: { email: "member2@daydream.test", name: "Hafiz Karim" },
};

export function tomorrow() {
  return addDays(klToday(), 1);
}

export function yesterday() {
  return addDays(klToday(), -1);
}

export async function expectOk(response: APIResponse) {
  const text = await response.text();
  expect(response.ok(), text).toBeTruthy();
  return text ? JSON.parse(text) : {};
}

export async function login(request: APIRequestContext, email: string) {
  const response = await request.post("/api/auth/login", { data: { email, password } });
  const body = await expectOk(response);
  return body.user as { id: string; email: string; name: string; role: string };
}

export async function loginPage(page: Page, email: string) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      break;
    } catch (error) {
      if (attempt === 1) throw error;
      await page.waitForLoadState("domcontentloaded").catch(() => undefined);
    }
  }
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Morning|Afternoon|Evening,/ })).toBeVisible();
}

export async function userId(request: APIRequestContext, email: string) {
  const body = await expectOk(await request.get("/api/users"));
  const found = (body.users as { id: string; email: string }[]).find((person) => person.email === email);
  if (!found) throw new Error(`Missing ${email}`);
  return found.id;
}

export async function createProject(request: APIRequestContext, name: string, teamEmails: string[] = []) {
  const me = await expectOk(await request.get("/api/auth/me"));
  const teamMemberIds = [];
  for (const email of teamEmails) teamMemberIds.push(await userId(request, email));
  return expectOk(
    await request.post("/api/projects", {
      data: {
        name,
        projectManagerId: me.user.id,
        type: "RETAIL_INTERIOR",
        teamMemberIds,
      },
    }),
  ) as { id: string };
}

export async function createTask(
  request: APIRequestContext,
  projectId: string,
  ownerId: string,
  input: Record<string, unknown> = {},
) {
  return expectOk(
    await request.post("/api/tasks", {
      data: {
        projectId,
        title: input.title ?? `Task ${Date.now()}`,
        ownerId,
        dueDate: input.dueDate ?? tomorrow(),
        ...input,
      },
    }),
  ) as { id: string };
}
