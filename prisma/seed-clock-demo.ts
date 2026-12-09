import { prisma } from "../src/lib/db";
import { addDays, klToday } from "../src/lib/dates";

const MARK = "[Demo clock]";

const SITES = {
  "DEMO-RETAIL": {
    colour: "terra",
    siteAddress: "[Demo] Mid Valley Megamall, Kuala Lumpur",
    siteLatitude: 3.1178,
    siteLongitude: 101.6774,
  },
  "DEMO-POPUP": {
    colour: "apricot",
    siteAddress: "[Demo] KLCC, Kuala Lumpur",
    siteLatitude: 3.1579,
    siteLongitude: 101.7116,
  },
  "DEMO-WINDOW": {
    colour: "sand",
    siteAddress: "[Demo] Bangsar South, Kuala Lumpur",
    siteLatitude: 3.1105,
    siteLongitude: 101.666,
  },
} as const;

function atKL(iso: string, hour: number, minute: number) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - 8, minute));
}

/** Adds missing [Demo] clock history and fills blank site pins. Never deletes or overwrites. */
export async function ensureDemoClock(db: typeof prisma = prisma) {
  await db.$queryRawUnsafe("PRAGMA busy_timeout = 5000;").catch(() => undefined);
  for (const [code, site] of Object.entries(SITES)) {
    const project = await db.project.findUnique({ where: { code } });
    if (!project) continue;
    const data: {
      colour?: string;
      siteAddress?: string;
      siteLatitude?: number;
      siteLongitude?: number;
      siteRadiusM?: number;
    } = {};
    if (!project.colour) data.colour = site.colour;
    if (!project.siteAddress) data.siteAddress = site.siteAddress;
    if (project.siteLatitude == null) data.siteLatitude = site.siteLatitude;
    if (project.siteLongitude == null) data.siteLongitude = site.siteLongitude;
    if (project.siteRadiusM == null) data.siteRadiusM = 300;
    if (Object.keys(data).length) {
      await db.project.update({ where: { id: project.id }, data });
    }
  }

  const emails = [
    "hafiz.site@daydream.demo",
    "aina.designer@daydream.demo",
    "marcus.designer@daydream.demo",
    "daniel.pm@daydream.demo",
    "lina.pm@daydream.demo",
  ];
  const users = await db.user.findMany({ where: { email: { in: emails } } });
  const byEmail = new Map(users.map((user) => [user.email, user]));
  const projects = await db.project.findMany({ where: { code: { in: Object.keys(SITES) } } });
  const byCode = new Map(projects.map((project) => [project.code ?? "", project]));
  const retail = byCode.get("DEMO-RETAIL");
  const popup = byCode.get("DEMO-POPUP");
  const windowProject = byCode.get("DEMO-WINDOW");
  const hafiz = byEmail.get("hafiz.site@daydream.demo");
  const aina = byEmail.get("aina.designer@daydream.demo");
  const marcus = byEmail.get("marcus.designer@daydream.demo");
  const daniel = byEmail.get("daniel.pm@daydream.demo");
  const lina = byEmail.get("lina.pm@daydream.demo");
  if (!retail || !popup || !windowProject || !hafiz || !aina || !marcus || !daniel || !lina) {
    return { added: 0 };
  }

  const rows = [
    { user: hafiz, project: retail, start: 8, end: 17, key: "hafiz-retail" },
    { user: aina, project: windowProject, start: 9, end: 17, key: "aina-window" },
    { user: marcus, project: popup, start: 10, end: 16, key: "marcus-popup" },
    { user: daniel, project: popup, start: 9, end: 15, key: "daniel-popup" },
    { user: lina, project: retail, start: 9, end: 13, key: "lina-retail" },
  ];
  let added = 0;
  for (const offset of [-12, -10, -8, -5, -3, -1]) {
    const date = addDays(klToday(), offset);
    for (const row of rows) {
      const note = `${MARK} ${row.key} ${offset}`;
      const existing = await db.clockEntry.findFirst({ where: { note } });
      if (existing) continue;
      const entry = await db.clockEntry.create({
        data: {
          userId: row.user.id,
          projectId: row.project.id,
          workDate: date,
          clockInAt: atKL(date, row.start, 0),
          clockOutAt: atKL(date, row.end, 0),
          inLat: row.project.siteLatitude ?? 3.1178,
          inLng: row.project.siteLongitude ?? 101.6774,
          distanceM: 25,
          note,
        },
      });
      added += 1;
      if (offset === -3 && row.user.id === hafiz.id) {
        await db.clockBreak.create({
          data: { entryId: entry.id, startAt: atKL(date, 12, 0), endAt: atKL(date, 12, 30) },
        });
      }
    }
  }

  const farNote = `${MARK} far aina-popup`;
  if (!(await db.clockEntry.findFirst({ where: { note: farNote } }))) {
    const farDate = addDays(klToday(), -2);
    await db.clockEntry.create({
      data: {
        userId: aina.id,
        projectId: popup.id,
        workDate: farDate,
        clockInAt: atKL(farDate, 9, 10),
        clockOutAt: atKL(farDate, 12, 0),
        inLat: 3.08,
        inLng: 101.68,
        distanceM: 8600,
        farFromSite: true,
        farReason: "[Demo] Dropped off graphics at the printer in Bangsar.",
        note: farNote,
      },
    });
    added += 1;
  }

  const forgotNote = `${MARK} forgot hafiz-retail`;
  if (!(await db.clockEntry.findFirst({ where: { note: forgotNote } }))) {
    const forgotDate = addDays(klToday(), -4);
    const forgot = await db.clockEntry.create({
      data: {
        userId: hafiz.id,
        projectId: retail.id,
        workDate: forgotDate,
        clockInAt: atKL(forgotDate, 9, 5),
        clockOutAt: atKL(forgotDate, 18, 0),
        forgotClockOut: true,
        inLat: retail.siteLatitude ?? 3.1178,
        inLng: retail.siteLongitude ?? 101.6774,
        distanceM: 40,
        note: forgotNote,
      },
    });
    await db.clockCorrection.create({
      data: {
        entryId: forgot.id,
        editorId: lina.id,
        reason: "[Demo] Forgot to clock out.",
        summary: "clock-out missing → 18:00",
      },
    });
    added += 1;
  }
  return { added };
}

const ranDirectly = process.argv[1]?.includes("seed-clock-demo");
if (ranDirectly) {
  ensureDemoClock()
    .then((result) => {
      console.log(`Demo clock top-up added ${result.added} entries.`);
      return prisma.$disconnect();
    })
    .catch(async (error) => {
      console.error(error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
