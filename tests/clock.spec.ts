import { expect, test } from "@playwright/test";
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
