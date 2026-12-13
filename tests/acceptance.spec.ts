import { expect, test } from "@playwright/test";
import { klToday } from "../src/lib/dates";
import {
  createProject,
  createTask,
  expectOk,
  login,
  loginPage,
  password,
  png,
  tomorrow,
  userId,
  users,
  yesterday,
} from "./helpers";

test("a manager creates a project and the assignee sees it in My Work", async ({ page }) => {
  const name = `Retail interior ${Date.now()}`;
  const title = `Layout the cash desk ${Date.now()}`;
  await loginPage(page, users.pm1.email);
  await page.goto("/projects/new");
  await page.getByLabel("Project name").fill(name);
  await page.getByText("More details", { exact: true }).click();
  await page.getByRole("checkbox", { name: /Aina Yusuf/ }).check();
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();

  await page.getByLabel("Task title").fill(title);
  await page.getByLabel("Accountable owner").selectOption({ label: users.member1.name });
  await page.getByLabel("Due date").fill(tomorrow());
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/);
  await loginPage(page, users.member1.email);
  await expect(page.getByTestId("section-upcoming").getByText(title)).toBeVisible();
  await expect(page.getByTestId("section-today")).toContainText("You have no tasks due today");
});

test("staff post a photo update on a mobile viewport", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Mobile ${Date.now()}`, [users.member1.email]);
  const task = await createTask(page.request, project.id, owner, {
    title: `Photo task ${Date.now()}`,
    dueDate: klToday(),
  });
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await loginPage(page, users.member1.email);
  await expect(page.getByTestId("nav-my-work")).toBeVisible();
  await page.goto(`/tasks/${task.id}`);
  await page.getByRole("button", { name: "Update progress" }).click();
  const photo = page.getByTestId("update-photo");
  await expect(photo).toHaveAttribute("accept", "image/*");
  expect(await photo.getAttribute("capture")).toBeNull();
  await expect(page.getByTestId("update-camera")).toHaveAttribute("capture", "environment");
  await page.getByTestId("update-note").fill("Hung the first panel.");
  await photo.setInputFiles({ name: "panel.png", mimeType: "image/png", buffer: png });
  await page.getByTestId("update-submit").click();
  await expect(page.getByText("Hung the first panel.")).toBeVisible();
  await expect(page.getByRole("img", { name: "panel.png" }).first()).toBeVisible();
});

test("an update shows in project activity and the overview", async ({ page }) => {
  const note = `Progress note ${Date.now()}`;
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Activity ${Date.now()}`, [users.member1.email]);
  const task = await createTask(page.request, project.id, owner, { title: `Activity task ${Date.now()}` });
  await page.context().clearCookies();
  await login(page.request, users.member1.email);
  await page.goto(`/tasks/${task.id}`);
  await page.getByRole("button", { name: "Update progress" }).click();
  await page.getByTestId("update-note").fill(note);
  await page.getByTestId("update-submit").click();
  await expect(page.getByText(note)).toBeVisible();

  await page.goto(`/projects/${project.id}?tab=tasks`);
  await expect(page.getByTestId("project-activity")).toContainText(note);

  await page.context().clearCookies();
  await loginPage(page, users.pm1.email);
  await page.goto("/overview");
  await expect(page.getByTestId("overview-updates")).toContainText(note);
});

test("a blocker can be flagged and then resolved, and the history stays", async ({ page }) => {
  const reason = `Waiting on the mall permit ${Date.now()}`;
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Blocker ${Date.now()}`, [users.member1.email]);
  const task = await createTask(page.request, project.id, owner, { title: `Blocked task ${Date.now()}` });
  await page.context().clearCookies();
  await loginPage(page, users.member1.email);
  await page.goto(`/tasks/${task.id}`);
  await page.getByRole("button", { name: "I'm blocked" }).click();
  await page.getByTestId("blocker-reason").fill(reason);
  await page.getByTestId("blocker-help").fill("Lina Rahman");
  await page.getByTestId("blocker-submit").click();
  await expect(page.getByTestId("open-blocker")).toContainText(reason);
  await expect(page.getByText("Blocked", { exact: true }).first()).toBeVisible();

  await page.context().clearCookies();
  await loginPage(page, users.pm1.email);
  await page.goto("/overview");
  await expect(page.getByTestId("overview-blocked")).toContainText(reason);

  await page.goto(`/tasks/${task.id}`);
  await page.getByTestId("resolve-blocker").click();
  await expect(page.getByTestId("open-blocker")).toHaveCount(0);
  await expect(page.getByText(reason)).toBeVisible();
  await expect(page.getByText(/Blocker resolved/)).toBeVisible();
});

test("a reviewer can request changes and can approve", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Review ${Date.now()}`, [users.member1.email]);
  const changes = await createTask(page.request, project.id, owner, {
    title: `Changes task ${Date.now()}`,
    reviewRequired: true,
  });
  const approval = await createTask(page.request, project.id, owner, {
    title: `Approval task ${Date.now()}`,
    reviewRequired: true,
  });
  await page.context().clearCookies();
  await loginPage(page, users.member1.email);
  await page.goto(`/tasks/${changes.id}`);
  await page.getByTestId("submit-review").click();
  await expect(page.getByText("Needs review")).toBeVisible();
  await page.goto(`/tasks/${approval.id}`);
  await page.getByTestId("submit-review").click();
  await expect(page.getByText("Needs review")).toBeVisible();

  await page.context().clearCookies();
  await loginPage(page, users.pm1.email);
  await page.goto("/overview");
  await expect(page.getByTestId("overview-review")).toContainText("Changes task");
  await page.goto(`/tasks/${changes.id}`);
  const comment = "Please update the finish schedule.";
  await page.getByTestId("review-comment").fill(comment);
  await page.getByTestId("review-changes").click();
  await expect(page.getByText("Doing")).toBeVisible();
  await expect(page.getByText(comment).first()).toBeVisible();

  await page.goto(`/tasks/${approval.id}`);
  await page.getByTestId("review-approve").click();
  await expect(page.getByText("Done", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Approved the work.")).toBeVisible();
});

test("overdue tasks show, and finished or same-day tasks do not", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Overdue ${Date.now()}`, [users.member1.email]);
  const late = `Late drawing ${Date.now()}`;
  const todayTitle = `Due today ${Date.now()}`;
  const doneTitle = `Already done ${Date.now()}`;
  await createTask(page.request, project.id, owner, { title: late, dueDate: yesterday() });
  await createTask(page.request, project.id, owner, { title: todayTitle, dueDate: klToday() });
  const done = await createTask(page.request, project.id, owner, { title: doneTitle, dueDate: yesterday() });
  await page.context().clearCookies();
  await login(page.request, users.member1.email);
  await expectOk(await page.request.post(`/api/tasks/${done.id}/submit`, { data: {} }));

  await page.goto("/");
  const overdue = page.getByTestId("section-overdue");
  await expect(overdue).toContainText(late);
  await expect(overdue).toContainText("Overdue");
  await expect(overdue).not.toContainText(todayTitle);
  await expect(overdue).not.toContainText(doneTitle);
  await expect(page.getByTestId("section-today")).toContainText(todayTitle);

  const mine = await expectOk(await page.request.get("/api/me/tasks"));
  expect(mine.overdue.some((task: { title: string }) => task.title === late)).toBeTruthy();
  expect(mine.overdue.some((task: { title: string }) => task.title === doneTitle)).toBeFalsy();
  expect(mine.dueToday.some((task: { title: string }) => task.title === todayTitle)).toBeTruthy();
});

test("data and files are still there after refresh and sign-in", async ({ page }) => {
  const note = `Still here ${Date.now()}`;
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Persist ${Date.now()}`, [users.member1.email]);
  const task = await createTask(page.request, project.id, owner, { title: `Persist task ${Date.now()}` });
  const uploaded = await expectOk(
    await page.request.post(`/api/projects/${project.id}/files`, {
      multipart: {
        category: "REFERENCES",
        title: "Keep me",
        note: "",
        file: { name: "keep.png", mimeType: "image/png", buffer: png },
      },
    }),
  );
  await page.context().clearCookies();
  await loginPage(page, users.member1.email);
  await page.goto(`/tasks/${task.id}`);
  await page.getByRole("button", { name: "Update progress" }).click();
  await page.getByTestId("update-note").fill(note);
  await page.getByTestId("update-submit").click();
  // Reload only after the server has acknowledged the save.
  await expect(page.getByText("Update posted.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(note)).toBeVisible();

  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "dw_session")?.httpOnly).toBe(true);
  expect(await page.evaluate(() => document.cookie.includes("dw_session"))).toBe(false);

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/);
  await loginPage(page, users.member1.email);
  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByText(note)).toBeVisible();
  const file = await page.request.get(`/api/revisions/${uploaded.revision.id}`);
  expect(file.ok()).toBeTruthy();
  expect(Buffer.from(await file.body()).equals(png)).toBe(true);
});

test("a phone user can sign out from the account page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginPage(page, users.member1.email);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
