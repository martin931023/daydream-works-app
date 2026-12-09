import "./load-env";
import fs from "fs/promises";
import path from "path";
import { prisma } from "../src/lib/db";
import { hashPassword, type SessionUser } from "../src/lib/auth";
import { addDays, klToday } from "../src/lib/dates";
import { isRole, type Role } from "../src/lib/labels";
import { createProject, addMilestone } from "../src/lib/services/projects";
import { blockTask, createTask, postProgress, startTask, submitTask } from "../src/lib/services/tasks";
import { addRevision, approveRevision, createDocument } from "../src/lib/services/files";
import { ensureOverdueNotifications } from "../src/lib/services/notify";
import { placeholderPdf, placeholderPng } from "./media";

const PASSWORD = "DaydreamDemo!1";
const CODES = ["DEMO-RETAIL", "DEMO-POPUP", "DEMO-WINDOW"];

async function main() {
  if (process.env.SEED_DEMO !== "1") {
    console.error("Refusing to seed. Run npm run db:seed so SEED_DEMO=1 is set. This script writes fictional [Demo] records only.");
    process.exit(1);
  }
  const passwordHash = await hashPassword(PASSWORD);
  const specs = [
    ["amelia.admin@daydream.demo", "Amelia Tan", "ADMIN"],
    ["lina.pm@daydream.demo", "Lina Rahman", "PROJECT_MANAGER"],
    ["daniel.pm@daydream.demo", "Daniel Ong", "PROJECT_MANAGER"],
    ["aina.designer@daydream.demo", "Aina Yusuf", "TEAM_MEMBER"],
    ["marcus.designer@daydream.demo", "Marcus Lee", "TEAM_MEMBER"],
    ["hafiz.site@daydream.demo", "Hafiz Karim", "TEAM_MEMBER"],
  ] as const;
  const users: Record<string, SessionUser> = {};
  for (const [email, name, role] of specs) {
    const row = await prisma.user.upsert({
      where: { email },
      update: { name, role, passwordHash, active: true },
      create: { email, name, role, passwordHash },
    });
    if (!isRole(row.role)) throw new Error("Bad role");
    users[email] = { id: row.id, email: row.email, name: row.name, role: row.role as Role };
  }
  const amelia = users["amelia.admin@daydream.demo"];
  const lina = users["lina.pm@daydream.demo"];
  const daniel = users["daniel.pm@daydream.demo"];
  const aina = users["aina.designer@daydream.demo"];
  const marcus = users["marcus.designer@daydream.demo"];
  const hafiz = users["hafiz.site@daydream.demo"];

  await removeDemos();
  const today = klToday();

  const retail = await createProject(lina, {
    name: "[Demo] Pavilion Boutique Fit-out",
    projectManagerId: lina.id,
    code: "DEMO-RETAIL",
    clientName: "[Demo] Northshore Retail",
    siteAddress: "Level 2, Pavilion KL, Bukit Bintang (fictional)",
    type: "RETAIL_INTERIOR",
    brief: "Fictional boutique fit-out for studio training. There is no real client approval and no financial information.",
    targetCompletionDate: addDays(today, 45),
    teamMemberIds: [aina.id, marcus.id, hafiz.id],
  });
  for (const milestone of [
    ["Design submission", -10],
    ["Production release", 3],
    ["Delivery", 20],
    ["Installation", 30],
  ] as const) {
    await addMilestone(lina, retail.id, { title: milestone[0], date: addDays(today, milestone[1]) });
  }

  await createTask(lina, {
    projectId: retail.id,
    title: "Sign-off sample board",
    ownerId: aina.id,
    dueDate: addDays(today, -3),
    priority: "HIGH",
    description: "Fictional finish board. Nothing here has been sent to a real client.",
  });

  const floor = await createTask(lina, {
    projectId: retail.id,
    title: "Floor finish schedule",
    ownerId: aina.id,
    dueDate: today,
    reviewRequired: true,
    description: "Porcelain tile field with a timber border.",
  });
  await startTask(aina, floor.id);
  await postProgress(aina, floor.id, {
    note: "Set the porcelain tile and the timber border. Waiting on the metal edge sample.",
  });

  const joineryTask = await createTask(lina, {
    projectId: retail.id,
    title: "Cashier joinery package",
    ownerId: aina.id,
    dueDate: addDays(today, 2),
    reviewRequired: true,
    checklist: ["Plans", "Sections", "Hardware list"],
  });
  await startTask(aina, joineryTask.id);
  await postProgress(aina, joineryTask.id, { note: "Issued the cashier counter sections for review." });
  await submitTask(aina, joineryTask.id, "Please check the stone thickness.");

  await createTask(lina, {
    projectId: retail.id,
    title: "Issue shop drawings for the counter",
    ownerId: marcus.id,
    dueDate: addDays(today, -2),
  });

  const hoist = await createTask(lina, {
    projectId: retail.id,
    title: "Confirm mall hoist booking",
    ownerId: hafiz.id,
    dueDate: addDays(today, 4),
  });
  await startTask(hafiz, hoist.id);
  await blockTask(hafiz, hoist.id, {
    reason: "Mall operations have not confirmed a hoist slot.",
    helpFrom: "Lina Rahman",
  });

  const before = placeholderPng("BEFORE", [176, 122, 98]);
  const after = placeholderPng("AFTER", [126, 154, 132]);
  const plinth = await createTask(lina, {
    projectId: retail.id,
    title: "Rectify scuffed entrance plinth",
    ownerId: hafiz.id,
    dueDate: addDays(today, 1),
    description: "Site rectification uses the same task list. The photos are fictional placeholders.",
  });
  await startTask(hafiz, plinth.id);
  await postProgress(hafiz, plinth.id, {
    note: "Before: the plinth is scuffed along the entrance edge.",
    file: fileOf("plinth-before.png", "image/png", before),
  });
  await postProgress(hafiz, plinth.id, {
    note: "After: plinth repainted. Colour matches the approved sample.",
    file: fileOf("plinth-after.png", "image/png", after),
  });

  const palette = placeholderPng("PALETTE", [196, 168, 122]);
  await createDocument(aina, retail.id, {
    category: "REFERENCES",
    title: "Finish palette",
    note: "Fictional reference swatches.",
    file: fileOf("finish-palette.png", "image/png", palette),
  });

  const pack = await createDocument(lina, retail.id, {
    category: "PRODUCTION_FILES",
    title: "Counter production pack",
    note: "First issue.",
    file: fileOf("counter-pack-r1.pdf", "application/pdf", placeholderPdf("Demo counter pack revision 1. Fictional.")),
  });
  await approveRevision(lina, pack.revision.id);
  const second = await addRevision(lina, pack.documentId, {
    note: "Updated the kick height.",
    file: fileOf("counter-pack-r2.pdf", "application/pdf", placeholderPdf("Demo counter pack revision 2. Fictional.")),
  });
  await approveRevision(lina, second.id);
  await addRevision(aina, pack.documentId, {
    note: "Draft only. Does not replace the approved release.",
    file: fileOf("counter-pack-r3-draft.pdf", "application/pdf", placeholderPdf("Demo counter pack revision 3 draft. Not for production.")),
  });

  const popup = await createProject(daniel, {
    name: "[Demo] Mid Valley Pop-up Kiosk",
    projectManagerId: daniel.id,
    code: "DEMO-POPUP",
    clientName: "[Demo] Harbour Snacks",
    siteAddress: "Ground floor concourse, Mid Valley (fictional)",
    type: "POPUP_KIOSK",
    brief: "Fictional mall kiosk. No supplier orders and no costs.",
    targetCompletionDate: addDays(today, 28),
    teamMemberIds: [marcus.id],
  });
  await addMilestone(daniel, popup.id, { title: "Design freeze", date: addDays(today, 7) });
  await addMilestone(daniel, popup.id, { title: "Production", date: addDays(today, 14) });
  await addMilestone(daniel, popup.id, { title: "Install", date: addDays(today, 21) });
  await createTask(daniel, {
    projectId: popup.id,
    title: "Kiosk elevation",
    ownerId: marcus.id,
    dueDate: addDays(today, 5),
  });
  const shelf = await createTask(daniel, {
    projectId: popup.id,
    title: "Internal shelf layout",
    ownerId: marcus.id,
    dueDate: addDays(today, 1),
  });
  await startTask(marcus, shelf.id);
  await postProgress(marcus, shelf.id, { note: "Shelf spacing set at 320mm. Checking the till position." });
  const graphic = await createTask(daniel, {
    projectId: popup.id,
    title: "Counter graphic",
    ownerId: marcus.id,
    dueDate: addDays(today, -4),
  });
  await startTask(marcus, graphic.id);
  await postProgress(marcus, graphic.id, { note: "Graphic sized to the counter front." });
  await submitTask(marcus, graphic.id);

  const windowProject = await createProject(lina, {
    name: "[Demo] Gardens Seasonal Window",
    projectManagerId: lina.id,
    code: "DEMO-WINDOW",
    clientName: "[Demo] House of Linen",
    siteAddress: "Window A, The Gardens (fictional)",
    type: "VISUAL_MERCHANDISING",
    brief: "Fictional seasonal window. No real client approval.",
    targetCompletionDate: addDays(today, 40),
    teamMemberIds: [aina.id],
  });
  await addMilestone(lina, windowProject.id, { title: "Artwork", date: addDays(today, 4) });
  await addMilestone(lina, windowProject.id, { title: "Install", date: addDays(today, 12) });
  await addMilestone(lina, windowProject.id, { title: "De-install", date: addDays(today, 40) });
  const concept = await createTask(lina, {
    projectId: windowProject.id,
    title: "Window concept",
    ownerId: aina.id,
    dueDate: addDays(today, 3),
    reviewRequired: true,
  });
  await startTask(aina, concept.id);
  await blockTask(aina, concept.id, {
    reason: "Brand artwork has not arrived.",
    helpFrom: "Lina Rahman",
  });
  await createTask(lina, {
    projectId: windowProject.id,
    title: "Prop list",
    ownerId: aina.id,
    dueDate: addDays(today, 8),
  });

  await prisma.leave.deleteMany({
    where: { userId: { in: [amelia.id, lina.id, daniel.id, aina.id, marcus.id, hafiz.id] } },
  });
  await prisma.leave.createMany({
    data: [
      {
        userId: aina.id,
        startDate: today,
        endDate: addDays(today, 1),
        type: "ANNUAL",
        halfDay: false,
        note: "[Demo] Annual leave for the sample schedule.",
        createdById: aina.id,
      },
      {
        userId: hafiz.id,
        startDate: addDays(today, 2),
        endDate: addDays(today, 2),
        type: "MEDICAL",
        halfDay: false,
        note: "[Demo] Medical appointment. Fictional.",
        createdById: hafiz.id,
      },
      {
        userId: marcus.id,
        startDate: addDays(today, 3),
        endDate: addDays(today, 3),
        type: "OTHER",
        halfDay: true,
        note: "[Demo] Half day away from the studio.",
        createdById: marcus.id,
      },
    ],
  });

  await ensureOverdueNotifications(amelia);
  await ensureOverdueNotifications(lina);
  await ensureOverdueNotifications(aina);
  await seedClock({ retail, popup, windowProject, hafiz, aina, marcus, daniel, lina });
  console.log("Fictional [Demo] data is ready.");
  console.log(`Password for every demo account: ${PASSWORD}`);
}

function atKL(iso: string, hour: number, minute: number) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - 8, minute));
}

async function seedClock(input: {
  retail: { id: string };
  popup: { id: string };
  windowProject: { id: string };
  hafiz: { id: string };
  aina: { id: string };
  marcus: { id: string };
  daniel: { id: string };
  lina: { id: string };
}) {
  await prisma.project.update({
    where: { id: input.retail.id },
    data: { colour: "terra", siteAddress: "[Demo] Mid Valley Megamall, Kuala Lumpur", siteLatitude: 3.1178, siteLongitude: 101.6774, siteRadiusM: 300 },
  });
  await prisma.project.update({
    where: { id: input.popup.id },
    data: { colour: "apricot", siteAddress: "[Demo] KLCC, Kuala Lumpur", siteLatitude: 3.1579, siteLongitude: 101.7116, siteRadiusM: 300 },
  });
  await prisma.project.update({
    where: { id: input.windowProject.id },
    data: { colour: "sand", siteAddress: "[Demo] Bangsar South, Kuala Lumpur", siteLatitude: 3.1105, siteLongitude: 101.666, siteRadiusM: 300 },
  });
  const rows = [
    { userId: input.hafiz.id, projectId: input.retail.id, start: 8, end: 17 },
    { userId: input.aina.id, projectId: input.windowProject.id, start: 9, end: 17 },
    { userId: input.marcus.id, projectId: input.popup.id, start: 10, end: 16 },
    { userId: input.daniel.id, projectId: input.popup.id, start: 9, end: 15 },
    { userId: input.lina.id, projectId: input.retail.id, start: 9, end: 13 },
  ];
  for (const offset of [-12, -10, -8, -5, -3, -1]) {
    const date = addDays(klToday(), offset);
    for (const row of rows) {
      const entry = await prisma.clockEntry.create({
        data: {
          userId: row.userId,
          projectId: row.projectId,
          workDate: date,
          clockInAt: atKL(date, row.start, 0),
          clockOutAt: atKL(date, row.end, 0),
          inLat: 3.1178,
          inLng: 101.6774,
          distanceM: 25,
        },
      });
      if (offset === -3 && row.userId === input.hafiz.id) {
        await prisma.clockBreak.create({
          data: { entryId: entry.id, startAt: atKL(date, 12, 0), endAt: atKL(date, 12, 30) },
        });
      }
    }
  }
  const farDate = addDays(klToday(), -2);
  await prisma.clockEntry.create({
    data: {
      userId: input.aina.id,
      projectId: input.popup.id,
      workDate: farDate,
      clockInAt: atKL(farDate, 9, 10),
      clockOutAt: atKL(farDate, 12, 0),
      inLat: 3.08,
      inLng: 101.68,
      distanceM: 8600,
      farFromSite: true,
      farReason: "[Demo] Dropped off graphics at the printer in Bangsar.",
    },
  });
  const forgotDate = addDays(klToday(), -4);
  const forgot = await prisma.clockEntry.create({
    data: {
      userId: input.hafiz.id,
      projectId: input.retail.id,
      workDate: forgotDate,
      clockInAt: atKL(forgotDate, 9, 5),
      clockOutAt: atKL(forgotDate, 18, 0),
      forgotClockOut: true,
      inLat: 3.1178,
      inLng: 101.6774,
      distanceM: 40,
    },
  });
  await prisma.clockCorrection.create({
    data: {
      entryId: forgot.id,
      editorId: input.lina.id,
      reason: "[Demo] Forgot to clock out.",
      summary: "clock-out missing → 18:00",
    },
  });
  const started = new Date(Date.now() - 2 * 60 * 60 * 1000);
  await prisma.clockEntry.create({
    data: {
      userId: input.hafiz.id,
      projectId: input.retail.id,
      workDate: klToday(started),
      clockInAt: started,
      inLat: 3.1178,
      inLng: 101.6774,
      distanceM: 20,
    },
  });
}

function fileOf(filename: string, mimeType: string, data: Buffer) {
  return { data, filename, mimeType, sizeBytes: data.length };
}

async function removeDemos() {
  const demos = await prisma.project.findMany({
    where: { code: { in: CODES } },
    include: { documents: { include: { revisions: { select: { storageKey: true } } } } },
  });
  if (demos.length === 0) return;
  const root = path.resolve(process.env.STORAGE_DIR || "./storage");
  for (const project of demos) {
    for (const document of project.documents) {
      for (const revision of document.revisions) {
        const key = revision.storageKey;
        if (!/^[a-f0-9]{32}$/.test(key)) continue;
        await fs.unlink(path.join(root, key.slice(0, 2), key)).catch(() => undefined);
      }
    }
  }
  const ids = demos.map((project) => project.id);
  await prisma.notification.deleteMany({ where: { projectId: { in: ids } } });
  await prisma.project.deleteMany({ where: { id: { in: ids } } });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
