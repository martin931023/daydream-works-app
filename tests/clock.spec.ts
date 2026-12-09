import { PrismaClient } from "@prisma/client";
import path from "path";
import { expect, test } from "@playwright/test";
import { ensureDemoClock } from "../prisma/seed-clock-demo";
import { hashPassword } from "../src/lib/auth";
import { createProject, expectOk, login, users } from "./helpers";

test("clock-in, breaks, corrections, export, and isolation", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const name = `Site yard ${Date.now()}`;
  const project = await createProject(page.request, name, [users.member1.email]);
  await expectOk(
    await page.request.patch(`/api/projects/${project.id}`, {
      data: { siteLatitude: 3.1178, siteLongitude: 101.6774, siteRadiusM: 300, siteAddress: "Mid Valley" },
    }),
  );

  await page.context().clearCookies();
  await login(page.request, users.member1.email);
  const near = await expectOk(
    await page.request.post("/api/clock", {
      data: { projectId: project.id, latitude: 3.11781, longitude: 101.67741 },
    }),
  );
  expect(near.farFromSite).toBe(false);
  expect(near.inLat).toBeCloseTo(3.11781, 4);
  await expectOk(
    await page.request.post(`/api/clock/${near.id}/out`, {
      data: { latitude: 3.11781, longitude: 101.67741 },
    }),
  );

  const missingReason = await page.request.post("/api/clock", {
    data: { projectId: project.id, latitude: 3.16, longitude: 101.75 },
  });
  expect(missingReason.status()).toBe(400);

  const far = await expectOk(
    await page.request.post("/api/clock", {
      data: { projectId: project.id, latitude: 3.16, longitude: 101.75, farReason: "Supplier run" },
    }),
  );
  expect(far.farFromSite).toBe(true);
  await expectOk(
    await page.request.post(`/api/clock/${far.id}/break`, {
      data: { action: "start", latitude: 3.16, longitude: 101.75 },
    }),
  );
  await new Promise((resolve) => setTimeout(resolve, 40));
  const ended = await expectOk(
    await page.request.post(`/api/clock/${far.id}/break`, {
      data: { action: "end", latitude: 3.16, longitude: 101.75 },
    }),
  );
  expect(ended.breakMs).toBeGreaterThan(0);
  const closed = await expectOk(
    await page.request.post(`/api/clock/${far.id}/out`, { data: { locationUnavailable: true } }),
  );
  const span = new Date(closed.clockOutAt).getTime() - new Date(closed.clockInAt).getTime();
  expect(closed.paidMs).toBeLessThan(span);
  expect(closed.paidMs + closed.breakMs).toBeLessThanOrEqual(span + 5);
  expect(closed.outNoLocation).toBe(true);

  await page.context().clearCookies();
  await login(page.request, users.pm1.email);
  const corrected = await expectOk(
    await page.request.patch(`/api/clock/${far.id}`, {
      data: {
        clockOutAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        reason: "Missed the clock-out",
      },
    }),
  );
  expect(corrected.corrections[0].summary).toContain("clock-out");
  expect(corrected.corrections[0].reason).toBe("Missed the clock-out");
  expect(corrected.corrections[0].editorName).toBe(users.pm1.name);

  const csvRes = await page.request.get("/api/clock/export?view=week");
  expect(csvRes.ok()).toBeTruthy();
  const csv = await csvRes.text();
  expect(csv.split("\n")[0]).toContain("Paid hours");
  expect(csv).toContain(users.member1.name);
  expect(csv).toContain(name);
  expect(csv).toContain("Far from site");
  expect(csv).toContain("Missed the clock-out");

  const personId = String(far.userId);
  await page.context().clearCookies();
  await login(page.request, users.pm2.email);
  const outside = await page.request.get(`/api/clock/hours?view=week&personId=${personId}&projectId=${project.id}`);
  expect(outside.status()).toBe(404);

  await page.context().clearCookies();
  await login(page.request, users.member2.email);
  expect((await page.request.get(`/api/clock/${far.id}`)).status()).toBe(404);
  expect((await page.request.get(`/api/clock/${far.id}/photo`)).status()).toBe(404);
  const outsider = await (await page.request.get("/api/clock/export?view=month")).text();
  expect(outsider).not.toContain(users.member1.name);
  expect(outsider).not.toContain("Supplier run");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/hours?view=sheet");
  await expect(page.getByRole("heading", { name: "My hours" })).toBeVisible();
  await expect(page.getByText(users.member1.name)).toHaveCount(0);

  await page.context().clearCookies();
  await login(page.request, users.pm2.email);
  expect((await page.request.get(`/api/clock/${far.id}`)).status()).toBe(404);
  const otherPm = await (await page.request.get("/api/clock/export?view=week")).text();
  expect(otherPm).not.toContain(name);
  await page.goto("/hours?view=onsite");
  await expect(page.getByText(name)).toHaveCount(0);
});

test("a phone clock-in reads location only when the person clocks in", async ({ browser }) => {
  const setup = await browser.newContext();
  const api = await setup.newPage();
  await login(api.request, users.pm1.email);
  const name = `Phone site ${Date.now()}`;
  const project = await createProject(api.request, name, [users.member1.email]);
  await expectOk(
    await api.request.patch(`/api/projects/${project.id}`, {
      data: { siteLatitude: 3.149, siteLongitude: 101.713, siteRadiusM: 300 },
    }),
  );
  await setup.close();

  const context = await browser.newContext({
    permissions: ["geolocation"],
    geolocation: { latitude: 3.149, longitude: 101.713 },
  });
  const page = await context.newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page.request, users.member1.email);
  await page.goto("/");
  await page.getByTestId("clock-in").click();
  const dialog = page.getByRole("dialog", { name: "Clock in" });
  await dialog.getByLabel("Project").selectOption({ label: name });
  await expect(dialog.getByTestId("far-warning")).toHaveCount(0);
  await dialog.getByTestId("clock-in-confirm").click();
  await expect(page.getByText("Clocked in")).toBeVisible();
  const open = await expectOk(await page.request.get("/api/clock"));
  expect(open.open.inNoLocation).toBe(false);
  expect(open.open.farFromSite).toBe(false);
  await context.close();
});

test("the hours sheet stays readable on a phone and the month grid scrolls inside the page", async ({ page }) => {
  await login(page.request, users.pm1.email);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/hours?view=sheet&span=week");
  await expect(page.getByRole("heading", { name: "Hours sheet" })).toBeVisible();
  await expect(page.getByTestId("hours-scroll")).toBeHidden();
  await expect(page.getByTestId("hours-cards")).toBeVisible();
  await expect(page.getByTestId("hours-cards")).toContainText(/Mon|Tue|Wed|Thu|Fri|Sat|Sun/);
  await expect(page.getByTestId("hours-cards")).toContainText("Total");
  const phoneOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(phoneOverflow).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/hours?view=sheet&span=month");
  await expect(page.getByTestId("hours-scroll")).toBeVisible();
  const widths = await page.evaluate(() => {
    const scroller = document.querySelector("[data-testid=hours-scroll]");
    return {
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      grid: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
    };
  });
  expect(widths.page).toBeLessThanOrEqual(1);
  expect(widths.grid).toBeGreaterThan(40);
});

test("the demo clock top-up is idempotent", async () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: `file:${path.resolve("prisma/test.db")}` } },
  });
  const passwordHash = await hashPassword("Test-password-1");
  const people = [
    ["hafiz.site@daydream.demo", "Hafiz Karim", "TEAM_MEMBER"],
    ["aina.designer@daydream.demo", "Aina Yusuf", "TEAM_MEMBER"],
    ["marcus.designer@daydream.demo", "Marcus Lee", "TEAM_MEMBER"],
    ["daniel.pm@daydream.demo", "Daniel Ong", "PROJECT_MANAGER"],
    ["lina.pm@daydream.demo", "Lina Rahman", "PROJECT_MANAGER"],
  ] as const;
  const ids: Record<string, string> = {};
  for (const [email, name, role] of people) {
    const row = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name, role, passwordHash },
    });
    ids[email] = row.id;
  }
  async function project(code: string, managerId: string, name: string) {
    const existing = await prisma.project.findUnique({ where: { code } });
    if (existing) return existing;
    return prisma.project.create({
      data: { name, code, type: "RETAIL_INTERIOR", projectManagerId: managerId, colour: "terra" },
    });
  }
  await project("DEMO-RETAIL", ids["lina.pm@daydream.demo"], "[Demo] Pavilion Boutique Fit-out");
  await project("DEMO-POPUP", ids["daniel.pm@daydream.demo"], "[Demo] Mid Valley Pop-up Kiosk");
  await project("DEMO-WINDOW", ids["lina.pm@daydream.demo"], "[Demo] Gardens Seasonal Window");
  await ensureDemoClock(prisma);
  const first = await prisma.clockEntry.count({ where: { note: { startsWith: "[Demo clock]" } } });
  await ensureDemoClock(prisma);
  const second = await prisma.clockEntry.count({ where: { note: { startsWith: "[Demo clock]" } } });
  expect(second).toBe(first);
  expect(first).toBeGreaterThan(0);
  await prisma.$disconnect();
});
