import { expect, test } from "@playwright/test";
import { addDays, klToday } from "../src/lib/dates";
import { MAX_FILE_BYTES } from "../src/lib/files/limits";
import {
  createProject,
  createTask,
  expectOk,
  login,
  password,
  png,
  tomorrow,
  userId,
  users,
  yesterday,
} from "./helpers";

const pdf = Buffer.from("%PDF-1.1\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");

test("revisions are kept, only a manager can release, and a draft does not replace the release", async ({ browser }) => {
  const pm = await browser.newContext();
  const member = await browser.newContext();
  const other = await browser.newContext();
  const admin = await browser.newContext();
  await login(pm.request, users.pm1.email);
  await login(member.request, users.member1.email);
  await login(other.request, users.pm2.email);
  await login(admin.request, users.admin.email);
  const project = await createProject(pm.request, `Files ${Date.now()}`, [users.member1.email]);

  const first = await expectOk(
    await pm.request.post(`/api/projects/${project.id}/files`, {
      multipart: {
        category: "PRODUCTION_FILES",
        title: "Counter pack",
        note: "First issue",
        file: { name: "pack-r1.pdf", mimeType: "application/pdf", buffer: pdf },
      },
    }),
  );
  const second = await expectOk(
    await member.request.post(`/api/documents/${first.documentId}/revisions`, {
      multipart: {
        note: "Working copy",
        file: { name: "pack-r2.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.toString() + "\n% rev2") },
      },
    }),
  );
  expect(second.revisionNumber).toBe(2);
  expect(second.state).toBe("WORKING");

  let files = await expectOk(await pm.request.get(`/api/projects/${project.id}/files`));
  let doc = files.files[0];
  expect(doc.revisions.map((revision: { revisionNumber: number }) => revision.revisionNumber).sort()).toEqual([1, 2]);
  expect(doc.currentProduction).toBeNull();

  const memberApprove = await member.request.post(`/api/revisions/${first.revision.id}/approve`);
  expect(memberApprove.status()).toBe(403);
  const otherApprove = await other.request.post(`/api/revisions/${first.revision.id}/approve`);
  expect(otherApprove.status()).toBe(404);
  const otherDownload = await other.request.get(`/api/revisions/${first.revision.id}`);
  expect(otherDownload.status()).toBe(404);

  await expectOk(await pm.request.post(`/api/revisions/${first.revision.id}/approve`));
  const draft = await expectOk(
    await member.request.post(`/api/documents/${first.documentId}/revisions`, {
      multipart: {
        note: "Draft after release",
        file: { name: "pack-r3.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.1\n% draft\n%%EOF") },
      },
    }),
  );
  expect(draft.state).toBe("WORKING");
  files = await expectOk(await member.request.get(`/api/projects/${project.id}/files`));
  doc = files.files[0];
  expect(doc.currentProduction.revisionNumber).toBe(1);
  expect(doc.currentProduction.state).toBe("APPROVED");
  expect(doc.revisions.find((revision: { revisionNumber: number }) => revision.revisionNumber === 3).state).toBe("WORKING");
  expect(doc.revisions.find((revision: { revisionNumber: number }) => revision.revisionNumber === 2).state).toBe("WORKING");

  const oldBytes = await member.request.get(`/api/revisions/${first.revision.id}`);
  expect(oldBytes.ok()).toBeTruthy();
  expect(Buffer.from(await oldBytes.body()).equals(pdf)).toBe(true);

  await expectOk(await admin.request.post(`/api/revisions/${draft.id}/approve`));
  files = await expectOk(await pm.request.get(`/api/projects/${project.id}/files`));
  doc = files.files[0];
  expect(doc.currentProduction.revisionNumber).toBe(3);
  expect(doc.revisions.find((revision: { revisionNumber: number }) => revision.revisionNumber === 1).state).toBe("SUPERSEDED");
  const superseded = await member.request.get(`/api/revisions/${first.revision.id}`);
  expect(Buffer.from(await superseded.body()).equals(pdf)).toBe(true);

  await pm.close();
  await member.close();
  await other.close();
  await admin.close();
});

test("permissions block other projects by URL and API", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Private ${Date.now()}`, [users.member1.email]);
  const task = await createTask(page.request, project.id, owner, { title: `Private task ${Date.now()}` });
  const uploaded = await expectOk(
    await page.request.post(`/api/projects/${project.id}/files`, {
      multipart: {
        category: "SITE_PHOTOS",
        title: "Private photo",
        file: { name: "private.png", mimeType: "image/png", buffer: png },
      },
    }),
  );

  await page.context().clearCookies();
  await login(page.request, users.pm2.email);
  expect((await page.request.get(`/api/projects/${project.id}`)).status()).toBe(404);
  expect((await page.request.get(`/api/tasks/${task.id}`)).status()).toBe(404);
  expect((await page.request.get(`/api/revisions/${uploaded.revision.id}`)).status()).toBe(404);
  expect((await page.request.get("/api/projects")).ok()).toBeTruthy();
  const pm2List = await expectOk(await page.request.get("/api/projects?state=ALL"));
  expect(pm2List.projects.some((item: { id: string }) => item.id === project.id)).toBeFalsy();
  expect((await page.request.patch(`/api/projects/${project.id}`, { data: { name: "Stolen" } })).status()).toBe(404);

  await page.context().clearCookies();
  await login(page.request, users.member2.email);
  expect((await page.request.get(`/api/projects/${project.id}`)).status()).toBe(404);
  expect((await page.request.get(`/api/tasks/${task.id}`)).status()).toBe(404);
  expect((await page.request.get(`/api/projects/${project.id}/files`)).status()).toBe(404);
  expect((await page.request.get(`/api/revisions/${uploaded.revision.id}`)).status()).toBe(404);
  await page.goto(`/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: "We couldn’t find that" })).toBeVisible();
  await expect(page.getByText("Private")).toHaveCount(0);
  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByRole("heading", { name: "We couldn’t find that" })).toBeVisible();

  await page.context().clearCookies();
  await login(page.request, users.member1.email);
  expect((await page.request.get(`/api/projects/${project.id}`)).status()).toBe(200);
  expect((await page.request.patch(`/api/projects/${project.id}`, { data: { name: "Nope" } })).status()).toBe(403);
  expect((await page.request.post(`/api/tasks`, { data: { projectId: project.id, title: "Extra", ownerId: owner, dueDate: tomorrow() } })).status()).toBe(403);
  const overview = await page.request.get("/api/overview");
  expect(overview.status()).toBe(403);
});

test("updates need a note or a file, and bad files are rejected", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Validate ${Date.now()}`, [users.member1.email]);
  const task = await createTask(page.request, project.id, owner);
  await page.context().clearCookies();
  await login(page.request, users.member1.email);

  const empty = await page.request.post(`/api/tasks/${task.id}/updates`, { multipart: { note: "   ", status: "" } });
  expect(empty.status()).toBe(400);
  expect(await empty.json()).toMatchObject({ error: expect.stringMatching(/note or a file/i) });

  const noteOnly = await page.request.post(`/api/tasks/${task.id}/updates`, {
    multipart: { note: "Note only", status: "" },
  });
  expect(noteOnly.ok()).toBeTruthy();

  const fileOnly = await page.request.post(`/api/tasks/${task.id}/updates`, {
    multipart: {
      note: "",
      status: "",
      file: { name: "only.png", mimeType: "image/png", buffer: png },
    },
  });
  expect(fileOnly.ok()).toBeTruthy();

  const badType = await page.request.post(`/api/projects/${project.id}/files`, {
    multipart: {
      category: "REFERENCES",
      title: "Bad",
      file: { name: "script.exe", mimeType: "application/octet-stream", buffer: Buffer.from("nope") },
    },
  });
  expect(badType.status()).toBe(400);
  expect((await badType.json()).error).toMatch(/file type/i);

  const tooBig = await page.request.post(`/api/projects/${project.id}/files`, {
    multipart: {
      category: "REFERENCES",
      title: "Big",
      file: {
        name: "big.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.alloc(MAX_FILE_BYTES + 1, 1),
      },
    },
  });
  expect(tooBig.status()).toBe(400);
  expect((await tooBig.json()).error).toMatch(/100 MB/);

  const aboveOldLimit = 25 * 1024 * 1024;
  const accepted = await page.request.post(`/api/projects/${project.id}/files`, {
    multipart: {
      category: "DRAWINGS_ARTWORK",
      title: "Large drawing",
      file: {
        name: "large-drawing.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.alloc(aboveOldLimit, 2),
      },
    },
  });
  expect(accepted.ok()).toBeTruthy();
  const saved = await accepted.json();
  expect(saved.revision.sizeBytes).toBe(aboveOldLimit);
  expect(saved.revision.originalName).toBe("large-drawing.pdf");
});

test("overdue notifications are created once per task and due date", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const owner = await userId(page.request, users.member1.email);
  const project = await createProject(page.request, `Notify ${Date.now()}`, [users.member1.email]);
  const task = await createTask(page.request, project.id, owner, { title: `Notify late ${Date.now()}`, dueDate: yesterday() });
  await expectOk(await page.request.post("/api/notifications/scan-overdue"));
  await expectOk(await page.request.post("/api/notifications/scan-overdue"));
  const notes = await expectOk(await page.request.get("/api/notifications"));
  const overdue = notes.notifications.filter(
    (item: { type: string; taskId: string }) => item.type === "OVERDUE" && item.taskId === task.id,
  );
  expect(overdue).toHaveLength(1);

  await page.context().clearCookies();
  await login(page.request, users.member1.email);
  const mine = await expectOk(await page.request.get("/api/notifications"));
  const assigned = mine.notifications.filter(
    (item: { type: string; taskId: string }) => item.type === "ASSIGNMENT" && item.taskId === task.id,
  );
  expect(assigned.length).toBeGreaterThan(0);
  const ownerOverdue = mine.notifications.filter(
    (item: { type: string; taskId: string }) => item.type === "OVERDUE" && item.taskId === task.id,
  );
  expect(ownerOverdue).toHaveLength(1);
});

test("accounts are invite-only and due dates stay on the calendar date", async ({ browser }) => {
  const admin = await browser.newContext();
  await login(admin.request, users.admin.email);
  const invite = await expectOk(
    await admin.request.post("/api/invites", {
      data: { email: `new.${Date.now()}@daydream.test`, name: "Siti Aminah", role: "TEAM_MEMBER" },
    }),
  );
  const token = new URL(invite.inviteUrl).pathname.split("/").pop();
  const guest = await browser.newContext();
  const accepted = await guest.request.post("/api/invites/accept", {
    data: { token, password },
  });
  expect(accepted.ok()).toBeTruthy();
  const me = await expectOk(await guest.request.get("/api/auth/me"));
  expect(me.user.name).toBe("Siti Aminah");
  const again = await guest.request.post("/api/invites/accept", { data: { token, password: "another-password" } });
  expect(again.status()).toBe(400);

  const open = await browser.newContext();
  const rejected = await open.request.post("/api/projects", {
    data: { name: "Nope", projectManagerId: "x", type: "OTHER" },
  });
  expect(rejected.status()).toBe(401);

  await login(admin.request, users.pm1.email);
  const owner = await userId(admin.request, users.member1.email);
  const project = await createProject(admin.request, `Date ${Date.now()}`, [users.member1.email]);
  const due = addDays(klToday(), 12);
  const task = await createTask(admin.request, project.id, owner, { dueDate: due, title: "Date check" });
  const loaded = await expectOk(await admin.request.get(`/api/tasks/${task.id}`));
  expect(loaded.dueDate).toBe(due);

  await admin.close();
  await guest.close();
  await open.close();
});

test("renovation and event activation projects save and show their labels", async ({ page }) => {
  await login(page.request, users.pm1.email);
  const me = await expectOk(await page.request.get("/api/auth/me"));
  const cases = [
    ["RENOVATION", "Renovation"],
    ["EVENT_ACTIVATION", "Event / activation"],
  ] as const;
  for (const [type, label] of cases) {
    const created = await expectOk(
      await page.request.post("/api/projects", {
        data: {
          name: `${type} ${Date.now()}`,
          projectManagerId: me.user.id,
          type,
        },
      }),
    );
    const project = await expectOk(await page.request.get(`/api/projects/${created.id}`));
    expect(project.type).toBe(type);
    await page.goto(`/projects/${created.id}`);
    await expect(page.getByText(`${label} · Active`)).toBeVisible();
  }
});

test("search stays inside the projects a person can see", async ({ browser }) => {
  const pm = await browser.newContext();
  const other = await browser.newContext();
  await login(pm.request, users.pm1.email);
  await login(other.request, users.pm2.email);
  const marker = `Findable${Date.now()}`;
  const project = await createProject(pm.request, `${marker} showroom`, [users.member1.email]);
  const owner = await userId(pm.request, users.member1.email);
  await createTask(pm.request, project.id, owner, { title: `${marker} task` });
  await expectOk(
    await pm.request.post(`/api/projects/${project.id}/files`, {
      multipart: {
        category: "DRAWINGS_ARTWORK",
        title: `${marker} drawing`,
        file: { name: `${marker}.pdf`, mimeType: "application/pdf", buffer: pdf },
      },
    }),
  );
  const visible = await expectOk(await pm.request.get(`/api/search?q=${marker}`));
  expect(visible.projects.length).toBeGreaterThan(0);
  expect(visible.tasks.length).toBeGreaterThan(0);
  expect(visible.files.length).toBeGreaterThan(0);
  const hidden = await expectOk(await other.request.get(`/api/search?q=${marker}`));
  expect(hidden.projects).toEqual([]);
  expect(hidden.tasks).toEqual([]);
  expect(hidden.files).toEqual([]);
  await pm.close();
  await other.close();
});
