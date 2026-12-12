import { expect, test } from "@playwright/test";
import { loginPage, users } from "./helpers";

const widths = [320, 390, 820, 1440];
const paths = ["/", "/projects", "/hours?view=sheet", "/hours?view=sheet&span=month", "/hours?view=onsite", "/claims/review", "/project-codes"];

test("pages stay inside the screen and phone nav labels stay on one line", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  expect(await overflow(page)).toBeLessThanOrEqual(1);

  await loginPage(page, users.admin.email);
  for (const width of widths) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : width === 820 ? 1180 : 900 });
    for (const path of paths) {
      await page.goto(path);
      expect(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(1);
    }
    if (width <= 800) {
      const labels = page.locator("nav[aria-label='Main'].bottom-nav a, nav.bottom-nav a");
      const count = await labels.count();
      expect(count).toBeGreaterThan(0);
      for (let index = 0; index < count; index += 1) {
        const lines = await labels.nth(index).evaluate((el) => {
          const text = [...el.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
          if (!text) return 0;
          const range = document.createRange();
          range.selectNodeContents(text);
          return range.getClientRects().length;
        });
        expect(lines, `nav label ${index} at ${width}`).toBe(1);
      }
      await expect(page.getByTestId("nav-my-work")).toHaveText("Work");
    }
  }
});

async function overflow(page: import("@playwright/test").Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
