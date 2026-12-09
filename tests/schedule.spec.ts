import { expect, test } from "@playwright/test";
import { addDays, klToday } from "../src/lib/dates";
import { createTask, expectOk, login, userId, users } from "./helpers";

test("leave shows on the schedule, and only a director sees the type", async ({ browser }) => {
  const owner = await browser.newContext();
  const other = await browser.newContext();
  const director = await browser.newContext();
  await login(owner.request, users.member1.email);
  await login(other.request, users.member2.email);
  await login(director.request, users.admin.email);
  const note = `Private clinic ${Date.now()}`;
  const today = klToday();
  const created = await expectOk(
    await owner.request.post("/api/leave", {
      data: {
        startDate: today,
        endDate: today,
        type: "MEDICAL",
        note,
      },
    }),
  );

  const memberView = await expectOk(await other.request.get("/api/schedule?view=week"));
  const memberJson = JSON.stringify(memberView);
  expect(memberJson).toContain("On leave");
  expect(memberJson).not.toContain("MEDICAL");
  expect(memberJson).not.toContain(note);
  expect(memberJson).not.toContain("Medical leave");

  const directorView = await expectOk(await director.request.get("/api/schedule?view=week"));
  const directorJson = JSON.stringify(directorView);
  expect(directorJson).toContain("Medical leave");
  expect(directorJson).toContain(note);

  await owner.request.delete(`/api/leave/${created.id}`);
  await owner.close();
  await other.close();
  await director.close();
});

test("someone outside a project sees Busy, and the schedule API hides the title", async ({ browser }) => {
  const pm = await browser.newContext();
  const outsider = await browser.newContext();
  const director = await browser.newContext();
  await login(pm.request, users.pm1.email);
  await login(outsider.request, users.member2.email);
  await login(director.request, users.admin.email);
  const owner = await userId(pm.request, users.member1.email);
  const title = `Secret drawing ${Date.now()}`;
  const projectName = `Secret studio ${Date.now()}`;
  const project = await expectOk(
    await pm.request.post("/api/projects", {
      data: {
        name: projectName,
        projectManagerId: (await expectOk(await pm.request.get("/api/auth/me"))).user.id,
        type: "RENOVATION",
        teamMemberIds: [owner],
      },
    }),
  );
  await createTask(pm.request, project.id, owner, { title, dueDate: klToday() });

  const hidden = await expectOk(await outsider.request.get("/api/schedule?view=week"));
  const hiddenJson = JSON.stringify(hidden);
  expect(hiddenJson).not.toContain(title);
  expect(hiddenJson).not.toContain(projectName);

  const shown = await expectOk(await director.request.get("/api/schedule?view=week"));
  expect(JSON.stringify(shown)).toContain(title);

  const page = await outsider.newPage();
  await page.goto("/schedule");
  await expect(page.getByTestId("busy-block").first()).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);

  await pm.close();
  await outsider.close();
  await director.close();
});

test("you can change your own leave, and only a director can change someone else's", async ({ browser }) => {
  const owner = await browser.newContext();
  const other = await browser.newContext();
  const director = await browser.newContext();
  await login(owner.request, users.member1.email);
  await login(other.request, users.member2.email);
  await login(director.request, users.admin.email);
  const start = addDays(klToday(), 10);
  const created = await expectOk(
    await owner.request.post("/api/leave", {
      data: { startDate: start, endDate: start, type: "ANNUAL", note: "Own leave" },
    }),
  );

  const updated = await owner.request.patch(`/api/leave/${created.id}`, {
    data: { startDate: start, endDate: addDays(start, 1), type: "ANNUAL", note: "Extended" },
  });
  expect(updated.ok()).toBeTruthy();

  const blocked = await other.request.patch(`/api/leave/${created.id}`, {
    data: { startDate: start, endDate: start, type: "OTHER" },
  });
  expect(blocked.status()).toBe(403);
  const blockedDelete = await other.request.delete(`/api/leave/${created.id}`);
  expect(blockedDelete.status()).toBe(403);

  const directorEdit = await director.request.patch(`/api/leave/${created.id}`, {
    data: { startDate: start, endDate: start, type: "ANNUAL", halfDay: true },
  });
  expect(directorEdit.ok()).toBeTruthy();

  const removed = await owner.request.delete(`/api/leave/${created.id}`);
  expect(removed.ok()).toBeTruthy();

  const tooLong = await owner.request.post("/api/leave", {
    data: { startDate: start, endDate: addDays(start, 60), type: "ANNUAL" },
  });
  expect(tooLong.status()).toBe(400);
  expect((await tooLong.json()).error).toMatch(/60 days/);

  await owner.close();
  await other.close();
  await director.close();
});
