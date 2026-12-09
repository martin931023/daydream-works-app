import { chromium } from "@playwright/test";
import fs from "fs";
import path from "path";

const base = process.env.APP_URL || "http://127.0.0.1:3460";
const outDir = path.resolve("docs/screenshots");
const artifactDir = "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(artifactDir, { recursive: true });

const password = "DaydreamDemo!1";

const browser = await chromium.launch();

async function shot(page, name) {
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
  const file = path.join(outDir, name);
  await page.screenshot({ path: file, fullPage: false });
  fs.copyFileSync(file, path.join(artifactDir, name));
  console.log(name);
}

async function login(page, email) {
  await page.context().clearCookies();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "My work" }).waitFor();
}

for (const [width, height, suffix] of [
  [1440, 1100, "desktop"],
  [390, 1400, "mobile"],
]) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
  await shot(page, `login-${suffix}.png`);

  await login(page, "aina.designer@daydream.demo");
  await shot(page, `my-work-${suffix}.png`);

  await login(page, "amelia.admin@daydream.demo");
  await page.goto(`${base}/overview`);
  await page.getByRole("heading", { name: "Overview" }).waitFor();
  await shot(page, `overview-${suffix}.png`);

  await page.goto(`${base}/projects`);
  await page.getByRole("link", { name: /Pavilion Boutique Fit-out/ }).click();
  await page.getByRole("heading", { name: /Pavilion Boutique Fit-out/ }).waitFor();
  await shot(page, `project-tasks-${suffix}.png`);
  await page.getByTestId("tab-files").click();
  await page.getByText("Approved for production").first().waitFor();
  await shot(page, `project-files-${suffix}.png`);

  await login(page, "lina.pm@daydream.demo");
  await page.goto(`${base}/notifications`);
  await page.getByRole("heading", { name: "Notifications", exact: true }).waitFor();
  await shot(page, `notifications-${suffix}.png`);
  await context.close();
}

{
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const director = await desktop.newPage();
  await login(director, "amelia.admin@daydream.demo");
  await director.goto(`${base}/schedule`);
  await director.getByRole("heading", { name: "Team schedule" }).waitFor();
  await shot(director, "schedule-week-desktop.png");
  await director.getByTestId("leave-form").scrollIntoViewIfNeeded();
  await director.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
  const leaveFile = path.join(outDir, "leave-form.png");
  await director.getByTestId("leave-form").screenshot({ path: leaveFile });
  fs.copyFileSync(leaveFile, path.join(artifactDir, "leave-form.png"));
  console.log("leave-form.png");
  await desktop.close();

  const designerContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const designer = await designerContext.newPage();
  await login(designer, "aina.designer@daydream.demo");
  await designer.goto(`${base}/schedule`);
  const busy = designer.getByTestId("busy-block").first();
  await busy.waitFor();
  await busy.scrollIntoViewIfNeeded();
  await shot(designer, "schedule-week-desktop-designer.png");
  await designerContext.close();

  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phone = await phoneContext.newPage();
  await login(phone, "amelia.admin@daydream.demo");
  await phone.goto(`${base}/schedule`);
  await phone.getByTestId("schedule-day").locator("article").first().scrollIntoViewIfNeeded();
  await shot(phone, "schedule-mobile.png");
  await phoneContext.close();
}

await browser.close();
