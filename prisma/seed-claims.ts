import "./load-env";
import { prisma } from "../src/lib/db";
import { addDays, klToday } from "../src/lib/dates";

export const REAL_PROJECT_CODES: { code: string; name: string }[] = [
  { code: "26-CC-001", name: "The Kickoff Zone" },
  { code: "26-CC-002", name: "Coca-Cola Pavilion KL" },
  { code: "26-CC-003", name: "Coca-Cola Setapak" },
  { code: "26-CC-004", name: "Coca-Cola Pavilion Mytown" },
  { code: "26-CC-005", name: "Coca-Cola Pavilion BJ" },
  { code: "26-CC-006", name: "Coca-Cola Ampang Point" },
  { code: "26-CC-007", name: "Coca-Cola Sunway Square" },
  { code: "26-CC-008", name: "Coca-Cola Starhill & Teddytales" },
  { code: "26-JL-001", name: "The Jalil" },
  { code: "26-HK-001", name: "Hello Kitty Penang" },
  { code: "26-F2F-001", name: "F2F Setapak" },
  { code: "26-CB-001", name: "Care Bears VM" },
  { code: "26-AV-001", name: "Aveta" },
  { code: "26-LP-001", name: "Lagenda Puchong" },
  { code: "26-NC-001", name: "Nici Starhill" },
  { code: "26-GH-001", name: "Gamers Hideout Sunway Square" },
  { code: "26-GH-002", name: "Gamers Hideout Melaka" },
  { code: "26-GH-003", name: "Gamers Hideout Ampang Point" },
  { code: "26-GH-004", name: "Gamers Hideout Icity" },
  { code: "26-CB-002", name: "Care Bears Toppen" },
  { code: "26-MPL-001", name: "My Pizzalab Setia Alam" },
  { code: "26-CB-003", name: "Care Bears purchasing" },
  { code: "26-NC-002", name: "Nici purchasing" },
  { code: "26-TT-001", name: "Teddytales purchasing" },
  { code: "26-TG-001", name: "Tiny Gifts One Utama" },
];

const DEMO_AMOUNTS = [1000, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000, 12000, 15000, 20000];
const DEMO_CATEGORIES = ["TRANSPORT", "PARKING_TOLL", "MATERIALS", "MEALS", "ACCOMMODATION", "OTHER"] as const;

export async function ensureClaims(db: typeof prisma = prisma) {
  await db.$queryRawUnsafe("PRAGMA busy_timeout = 5000;").catch(() => undefined);
  const director = await db.user.findFirst({ where: { role: "ADMIN", active: true }, orderBy: { createdAt: "asc" } });
  let addedCodes = 0;
  if (director) {
    for (const item of REAL_PROJECT_CODES) {
      const existing = await db.project.findUnique({ where: { code: item.code } });
      if (existing) continue;
      const count = await db.project.count();
      const colours = ["terra", "apricot", "sand", "peach", "blush", "clay"];
      await db.project.create({
        data: {
          name: item.name,
          code: item.code,
          type: "OTHER",
          codeActive: true,
          demo: false,
          colour: colours[count % colours.length],
          projectManagerId: director.id,
        },
      });
      addedCodes += 1;
    }
  }
  const withoutCode = await db.project.findMany({ where: { code: null } });
  for (const project of withoutCode) {
    if (project.name.trim().toLowerCase() !== "residential") continue;
    const taken = await db.project.findUnique({ where: { code: "DEMO-RESI" } });
    if (taken && taken.id !== project.id) continue;
    await db.project.update({
      where: { id: project.id },
      data: { code: "DEMO-RESI", demo: true },
    });
  }
  await db.project.updateMany({
    where: {
      demo: false,
      OR: [{ name: { startsWith: "[Demo]" } }, { code: { startsWith: "DEMO-" } }],
    },
    data: { demo: true },
  });

  const demoProjects = await db.project.findMany({
    where: { OR: [{ demo: true }, { name: { startsWith: "[Demo]" } }, { code: { startsWith: "DEMO-" } }] },
    orderBy: { code: "asc" },
  });
  const demoIds = new Set(demoProjects.map((project) => project.id));
  const people = await db.user.findMany({
    where: { email: { in: ["hafiz.site@daydream.demo", "aina.designer@daydream.demo", "lina.pm@daydream.demo"] } },
  });
  let addedClaims = 0;
  if (demoProjects.length && people.length) {
    for (let index = 0; index < 12; index += 1) {
      const marker = `[Demo claim] ${String(index + 1).padStart(2, "0")}`;
      const existing = await db.claim.findFirst({ where: { description: marker } });
      if (existing) continue;
      const project = demoProjects[index % demoProjects.length];
      if (!demoIds.has(project.id)) continue;
      const person = people[index % people.length];
      const status = index < 4 ? "SUBMITTED" : index < 8 ? "APPROVED" : index < 10 ? "REJECTED" : "PAID";
      const claim = await db.claim.create({
        data: {
          projectId: project.id,
          userId: person.id,
          spentOn: addDays(klToday(), -index),
          category: DEMO_CATEGORIES[index % DEMO_CATEGORIES.length],
          amountCents: DEMO_AMOUNTS[index],
          description: marker,
          status,
          rejectReason: status === "REJECTED" ? "[Demo] Example rejection." : null,
        },
      });
      await db.claimEvent.create({
        data: { claimId: claim.id, actorId: person.id, action: "SUBMITTED", note: marker },
      });
      if (status === "APPROVED" || status === "PAID") {
        const approver = director ?? person;
        await db.claimEvent.create({
          data: { claimId: claim.id, actorId: approver.id, action: "APPROVED", note: "[Demo] Example approval." },
        });
      }
      if (status === "REJECTED" && director) {
        await db.claimEvent.create({
          data: { claimId: claim.id, actorId: director.id, action: "REJECTED", note: "[Demo] Example rejection." },
        });
      }
      if (status === "PAID" && director) {
        await db.claimEvent.create({
          data: { claimId: claim.id, actorId: director.id, action: "PAID", note: "[Demo] Example payment." },
        });
      }
      addedClaims += 1;
    }
  }
  return { addedCodes, addedClaims };
}

const ranDirectly = process.argv[1]?.includes("seed-claims");
if (ranDirectly) {
  ensureClaims()
    .then((result) => {
      console.log(`Claims top-up added ${result.addedCodes} codes and ${result.addedClaims} demo claims.`);
      return prisma.$disconnect();
    })
    .catch(async (error) => {
      console.error(error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
