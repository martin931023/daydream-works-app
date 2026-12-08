import { chromium } from "@playwright/test";
import fs from "fs";
import path from "path";

const base = process.env.APP_URL || "http://127.0.0.1:3460";
const outDir = path.resolve("docs/screenshots");
const artifactDir = "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(artifactDir, { recursive: true });

const password = "DaydreamDemo!1";
const aina = "aina.designer@daydream.demo";
const lina = "lina.pm@daydream.demo";

const browser = await chromium.launch();

async function login(page, email) {
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "My work" }).waitFor();
}

async function save(page, name, fullPage = true) {
  const file = path.join(outDir, name);
  await page.screenshot({ path: file, fullPage });
  fs.copyFileSync(file, path.join(artifactDir, name));
  console.log(name);
}

const desktop = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
const desk = await desktop.newPage();
await login(desk, aina);
await save(desk, "my-work-desktop.png");

const mobile = await browser.newContext({ viewport: { width: 390, height: 1500 } });
const phone = await mobile.newPage();
await login(phone, aina);
await save(phone, "my-work-mobile.png", false);
const taskHref = await phone.getByRole("link", { name: /Floor finish schedule/ }).getAttribute("href");
await phone.setViewportSize({ width: 390, height: 1100 });
await phone.goto(`${base}${taskHref}`);
await phone.getByRole("button", { name: "Update progress" }).click();
await phone.getByTestId("update-note").fill("Tile laid in the entrance. Edge sample still to come.");
await phone.getByTestId("update-form").evaluate((node) => node.scrollIntoView({ block: "start" }));
await save(phone, "quick-update-mobile.png", false);

await desk.getByRole("button", { name: "Sign out" }).click();
await desk.waitForURL(/\/login/);
await login(desk, lina);
await desk.getByRole("link", { name: "Projects" }).first().click();
await desk.getByRole("link", { name: /Pavilion Boutique Fit-out/ }).click();
await desk.getByRole("heading", { name: /Pavilion Boutique Fit-out/ }).waitFor();
await save(desk, "project-tasks.png");
await desk.getByTestId("tab-files").click();
await desk.getByText("Approved for production").first().waitFor();
await save(desk, "project-files.png");
await desk.goto(`${base}/overview`);
await desk.getByRole("heading", { name: "Overview" }).waitFor();
await save(desk, "overview.png");

await browser.close();
