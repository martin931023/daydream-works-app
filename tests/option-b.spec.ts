import { test, expect } from "@playwright/test";
import { login, users, userId, createProject, createTask, yesterday } from "./helpers";

test("Option B lets the owner start a late task and post progress from My Work", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const email = users.member2.email;
  const project = await createProject(page.request, "Site check " + Date.now(), [email]);
  const task = await createTask(page.request, project.id, await userId(page.request, email), {
    title: "Inspect joinery " + Date.now(), dueDate: yesterday(),
  });
  await page.context().clearCookies();
  await login(page.request, email);
  await page.setViewportSize({width:390, height:844});
  await page.goto("/?projectId=" + project.id);
  await expect(page.getByTestId("nav-my-work")).toHaveCSS("background-color", "rgb(252, 88, 16)");
  await expect(page.locator(".bottom-nav")).toHaveCSS("background-color", "rgb(255, 252, 247)");
  const focus = page.locator(".focus-task");
  await expect(focus.locator(".late-line")).toHaveCSS("color", "rgb(164, 52, 41)");
  await expect(focus.locator("a.work-title")).toHaveAttribute("href", "/tasks/" + task.id);
  await focus.getByTestId("start-work").click();
  await expect(focus.getByText("In progress")).toBeVisible();
  await focus.getByRole("button", {name:"Post update"}).click();
  await focus.getByTestId("update-note").fill("Confirmed the laminate.");
  await focus.getByTestId("update-submit").click();
  await expect(focus.getByText("Update posted.")).toBeVisible();
  await focus.locator("a.work-title").click();
  await expect(page.getByText("Confirmed the laminate.").first()).toBeVisible();
});

test("the mobile project picker carries the chosen site into clock-in and shows errors inside the dialog", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const email = users.member2.email;
  const id = Date.now();
  const first = await createProject(page.request, "Joinery " + id, [email]);
  const second = await createProject(page.request, "Painting " + id, [email]);
  await page.context().clearCookies();
  await login(page.request, email);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.locator(".site-choice select").selectOption(first.id);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".attendance-name")).toContainText("Joinery " + id);
  await page.getByTestId("clock-in").click();
  const dialog = page.getByRole("dialog", { name: "Clock in" });
  const picker = dialog.getByLabel("Project");
  await expect(picker).toHaveValue(first.id);
  await page.route("**/api/clock/preview", route => route.fulfill({
    status: 400, contentType: "application/json", body: JSON.stringify({ error: "Preview failed" }),
  }), { times: 1 });
  await picker.selectOption(second.id);
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByTestId("clock-in-confirm")).toBeDisabled();
  await picker.selectOption(second.id);
  await expect(dialog.getByTestId("clock-in-confirm")).toBeEnabled();
  await expect(picker).toHaveValue(second.id);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
});
