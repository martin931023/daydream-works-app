import { PrismaClient } from "@prisma/client";
import path from "path";
import { expect, test } from "@playwright/test";
import { ensureClaims } from "../prisma/seed-claims";
import { hashPassword } from "../src/lib/auth";
import { expectOk, login, users } from "./helpers";

test("claims stay inside the person and the project manager", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const code = `26-ZZ-${String(Date.now()).slice(-3)}`;
  const created = await expectOk(
    await page.request.post("/api/project-codes", { data: { code, name: "Claim job" } }),
  );
  const missing = await page.request.post("/api/claims", {
    data: { projectId: created.id, spentOn: "2026-12-02", category: "TRANSPORT", amount: "15.00", description: "Taxi" },
  });
  expect(missing.status()).toBe(400);

  await page.context().clearCookies();
  await login(page.request, users.member1.email);
  const claim = await expectOk(
    await page.request.post("/api/claims", {
      data: { projectId: created.id, spentOn: "2026-12-02", category: "PARKING_TOLL", amount: "12.50", description: "Toll" },
    }),
  );
  expect(claim.status).toBe("SUBMITTED");
  expect(claim.amountLabel).toBe("RM 12.50");

  await page.context().clearCookies();
  await login(page.request, users.member2.email);
  expect((await page.request.get(`/api/claims/${claim.id}`)).status()).toBe(404);
  expect((await page.request.get(`/api/claims/${claim.id}/receipt`)).status()).toBe(404);
  const decide = await page.request.post(`/api/claims/${claim.id}/decide`, { data: { decision: "approve" } });
  expect(decide.status()).toBe(404);

  await page.context().clearCookies();
  await login(page.request, users.pm2.email);
  expect((await page.request.get(`/api/claims/${claim.id}`)).status()).toBe(404);
  expect((await page.request.get(`/api/claims/review?projectId=${created.id}`)).status()).toBe(404);

  await page.context().clearCookies();
  await login(page.request, users.pm1.email);
  const approved = await expectOk(
    await page.request.post(`/api/claims/${claim.id}/decide`, { data: { decision: "approve" } }),
  );
  expect(approved.status).toBe("APPROVED");
  expect(approved.events.some((event: { action: string; actorName: string }) => event.action === "APPROVED" && event.actorName === users.pm1.name)).toBe(true);
  const payDenied = await page.request.post(`/api/claims/${claim.id}/pay`, { data: {} });
  expect(payDenied.status()).toBe(403);

  await page.context().clearCookies();
  await login(page.request, users.admin.email);
  const paid = await expectOk(await page.request.post(`/api/claims/${claim.id}/pay`, { data: {} }));
  expect(paid.status).toBe("PAID");
  const csv = await (await page.request.get("/api/claims/export")).text();
  expect(csv.split("\n")[0]).toContain("Code");
  expect(csv).toContain(code);
  expect(csv).toContain("12.50");
  expect(csv).toContain("Paid");
});

test("the claims top-up is idempotent and stays off real codes", async () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: `file:${path.resolve("prisma/test.db")}` } },
  });
  const passwordHash = await hashPassword("Test-password-1");
  const director = await prisma.user.findUnique({ where: { email: users.admin.email } });
  if (!director) throw new Error("Missing director");
  const demoUser = await prisma.user.upsert({
    where: { email: "aina.designer@daydream.demo" },
    update: {},
    create: { email: "aina.designer@daydream.demo", name: "Aina Yusuf", role: "TEAM_MEMBER", passwordHash },
  });
  const existing = await prisma.project.findUnique({ where: { code: "DEMO-RETAIL" } });
  if (!existing) {
    await prisma.project.create({
      data: {
        name: "[Demo] Pavilion Boutique Fit-out",
        code: "DEMO-RETAIL",
        type: "RETAIL_INTERIOR",
        demo: true,
        projectManagerId: director.id,
      },
    });
  }
  await ensureClaims(prisma);
  const real = await prisma.project.count({ where: { code: "26-CC-001" } });
  const demoClaims = await prisma.claim.count({ where: { description: { startsWith: "[Demo claim]" } } });
  const onReal = await prisma.claim.count({
    where: { description: { startsWith: "[Demo claim]" }, project: { code: "26-CC-001" } },
  });
  await ensureClaims(prisma);
  const realAgain = await prisma.project.count({ where: { code: "26-CC-001" } });
  const demoAgain = await prisma.claim.count({ where: { description: { startsWith: "[Demo claim]" } } });
  expect(real).toBe(1);
  expect(realAgain).toBe(1);
  expect(demoAgain).toBe(demoClaims);
  expect(demoClaims).toBeGreaterThan(0);
  expect(onReal).toBe(0);
  expect(demoUser.email).toContain("daydream.demo");
  const tagged = await prisma.project.findUnique({ where: { code: "DEMO-RESI" } });
  if (!tagged) {
    const open = await prisma.project.findFirst({ where: { name: "Residential", code: null } });
    if (!open) {
      await prisma.project.create({
        data: { name: "Residential", type: "OTHER", projectManagerId: director.id },
      });
    }
  }
  await ensureClaims(prisma);
  const residential = await prisma.project.findMany({ where: { code: "DEMO-RESI" } });
  expect(residential).toHaveLength(1);
  expect(residential[0]?.name).toBe("Residential");
  expect(residential[0]?.demo).toBe(true);
  await ensureClaims(prisma);
  expect(await prisma.project.count({ where: { code: "DEMO-RESI" } })).toBe(1);
  await prisma.$disconnect();
});

test("a designer opens project codes instead of a loading shell", async ({ page }) => {
  await login(page.request, users.member1.email);
  const response = await page.goto("/project-codes");
  expect(response?.ok()).toBeTruthy();
  await expect(page.getByRole("heading", { name: "Project codes" })).toBeVisible();
  await expect(page.getByText("Job codes you can claim against.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add code" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  const html = await page.content();
  expect(html).toContain("Project codes");
  expect(html).not.toBe("Loading…");
  const denied = await page.request.post("/api/project-codes", { data: { code: "26-ZZ-222", name: "Nope" } });
  expect(denied.status()).toBe(403);
});
