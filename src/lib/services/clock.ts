import { prisma } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth";
import { colourHex, projectInitials } from "../colour";
import { addDays, formatDateTimeKL, klToday, startOfMonth, startOfWeekMonday, endOfMonth } from "../dates";
import { distanceMetres } from "../geo";
import { formatDecimalHours, formatDuration, formatHmm, paidMilliseconds } from "../hours";
import { notify } from "./notify";
import { getFileStore } from "../files/store";
import {
  canManageProject,
  canViewProject,
  isAdmin,
  requireProject,
} from "../permissions";

const FORGOT_MS = 14 * 60 * 60 * 1000;

type EntryRow = Awaited<ReturnType<typeof loadEntry>>;

function klClock(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("hour")}:${get("minute")}`;
}

function forgotOpen(entry: { clockOutAt: Date | null; clockInAt: Date; workDate: string; forgotClockOut: boolean }, now: Date) {
  if (entry.forgotClockOut) return true;
  if (entry.clockOutAt) return false;
  if (entry.workDate < klToday(now)) return true;
  return now.getTime() - entry.clockInAt.getTime() > FORGOT_MS;
}

async function loadEntry(id: string) {
  return prisma.clockEntry.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, role: true } },
      project: {
        select: {
          id: true,
          name: true,
          code: true,
          colour: true,
          siteAddress: true,
          siteLatitude: true,
          siteLongitude: true,
          siteRadiusM: true,
          projectManagerId: true,
          members: { select: { userId: true } },
          projectManager: { select: { id: true, name: true } },
        },
      },
      breaks: { orderBy: { startAt: "asc" } },
      corrections: { orderBy: { createdAt: "asc" }, include: { editor: { select: { id: true, name: true } } } },
    },
  });
}

function canSeeEntry(user: SessionUser, entry: { userId: string; project: { projectManagerId: string } }) {
  if (isAdmin(user)) return true;
  if (entry.userId === user.id) return true;
  return user.role === "PROJECT_MANAGER" && entry.project.projectManagerId === user.id;
}

function scopeWhere(user: SessionUser) {
  if (isAdmin(user)) return {};
  if (user.role === "PROJECT_MANAGER") return { project: { projectManagerId: user.id } };
  return { userId: user.id };
}

async function requireEntry(user: SessionUser, id: string) {
  const entry = await loadEntry(id);
  if (!entry || !canSeeEntry(user, entry)) throw new AppError(404, "That clock entry was not found.");
  return entry;
}

function present(user: SessionUser, entry: NonNullable<EntryRow>, now = new Date()) {
  const math = paidMilliseconds(entry.clockInAt, entry.clockOutAt, entry.breaks, now);
  const openBreak = entry.breaks.find((item) => !item.endAt) ?? null;
  const forgot = forgotOpen(entry, now);
  const flags: string[] = [];
  if (entry.farFromSite) flags.push("Far from site");
  if (entry.inNoLocation || entry.outNoLocation) flags.push("No location");
  if (forgot && !entry.clockOutAt) flags.push("Forgot to clock out");
  else if (entry.forgotClockOut) flags.push("Forgot to clock out");
  return {
    id: entry.id,
    userId: entry.userId,
    personName: entry.user.name,
    role: entry.user.role,
    projectId: entry.projectId,
    projectName: entry.project.name,
    projectCode: entry.project.code,
    projectColour: colourHex(entry.project.colour),
    projectInitials: projectInitials(entry.project.name),
    siteAddress: entry.project.siteAddress,
    workDate: entry.workDate,
    clockInAt: entry.clockInAt.toISOString(),
    clockOutAt: entry.clockOutAt?.toISOString() ?? null,
    clockInLabel: klClock(entry.clockInAt),
    clockOutLabel: entry.clockOutAt ? klClock(entry.clockOutAt) : null,
    inNoLocation: entry.inNoLocation,
    outNoLocation: entry.outNoLocation,
    farFromSite: entry.farFromSite,
    farReason: entry.farReason,
    forgotClockOut: forgot || entry.forgotClockOut,
    note: entry.note,
    hasPhoto: Boolean(entry.photoKey),
    onBreak: Boolean(openBreak),
    breakMinutes: Math.round(math.breakMs / 60000),
    paidMs: math.paidMs,
    breakMs: math.breakMs,
    paidLabel: formatDuration(math.paidMs),
    flags,
    corrections: entry.corrections.map((item) => ({
      id: item.id,
      editorName: item.editor.name,
      reason: item.reason,
      summary: item.summary,
      createdAt: item.createdAt.toISOString(),
    })),
    ...(canSeeEntry(user, entry)
      ? {
          inLat: entry.inLat,
          inLng: entry.inLng,
          outLat: entry.outLat,
          outLng: entry.outLng,
          distanceM: entry.distanceM,
        }
      : {}),
  };
}

function readPoint(input: { latitude?: number | null; longitude?: number | null; locationUnavailable?: boolean }) {
  const lat = input.latitude;
  const lng = input.longitude;
  const has = typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng);
  if (!has || input.locationUnavailable) {
    return { lat: null as number | null, lng: null as number | null, missing: true };
  }
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new AppError(400, "That location is not valid.");
  return { lat, lng, missing: false };
}

function siteCheck(
  project: { siteLatitude: number | null; siteLongitude: number | null; siteRadiusM: number },
  lat: number | null,
  lng: number | null,
) {
  if (lat === null || lng === null || project.siteLatitude === null || project.siteLongitude === null) {
    return { far: false, distanceM: null as number | null };
  }
  const distanceM = distanceMetres(lat, lng, project.siteLatitude, project.siteLongitude);
  return { far: distanceM > project.siteRadiusM, distanceM };
}

export async function previewClock(
  user: SessionUser,
  input: { projectId: string; latitude?: number | null; longitude?: number | null; locationUnavailable?: boolean },
) {
  const project = await requireProject(user, input.projectId);
  const point = readPoint(input);
  const check = siteCheck(project, point.lat, point.lng);
  return {
    far: check.far,
    distanceM: check.distanceM,
    radiusM: project.siteRadiusM,
    hasSitePin: project.siteLatitude !== null && project.siteLongitude !== null,
    noLocation: point.missing,
    managerName: project.projectManager.name,
    siteAddress: project.siteAddress,
  };
}

export async function clockIn(
  user: SessionUser,
  input: {
    projectId: string;
    latitude?: number | null;
    longitude?: number | null;
    locationUnavailable?: boolean;
    farReason?: string;
    note?: string;
    photo?: { data: Buffer; filename: string; mimeType: string } | null;
  },
) {
  const project = await requireProject(user, input.projectId);
  const open = await prisma.clockEntry.findFirst({
    where: { userId: user.id, clockOutAt: null },
  });
  if (open) throw new AppError(400, "Clock out of your current site before clocking in again.");
  const point = readPoint(input);
  const check = siteCheck(project, point.lat, point.lng);
  const reason = input.farReason?.trim() ?? "";
  if (check.far && !reason) {
    throw new AppError(400, "You are outside the site. Add a reason to clock in.");
  }
  let photoKey: string | null = null;
  if (input.photo) {
    if (!input.photo.mimeType.startsWith("image/")) {
      throw new AppError(400, "The site photo needs to be an image.");
    }
    photoKey = (await getFileStore().save(input.photo.data)).key;
  }
  const now = new Date();
  const entry = await prisma.clockEntry.create({
    data: {
      userId: user.id,
      projectId: project.id,
      workDate: klToday(now),
      clockInAt: now,
      inLat: point.lat,
      inLng: point.lng,
      inNoLocation: point.missing,
      farFromSite: check.far,
      farReason: check.far ? reason : null,
      distanceM: check.distanceM,
      note: input.note?.trim() || null,
      photoKey,
    },
  });
  if (check.far && project.projectManagerId !== user.id) {
    await notify(prisma, {
      userId: project.projectManagerId,
      type: "CLOCK_FAR",
      title: "Clock-in away from site",
      body: `${user.name} clocked in ${check.distanceM ? `${Math.round(check.distanceM)} m` : ""} from ${project.name}. ${reason}`.trim(),
      projectId: project.id,
      dedupeKey: `clock-far:${entry.id}`,
    });
  }
  return present(user, (await loadEntry(entry.id))!);
}

export async function clockOut(
  user: SessionUser,
  entryId: string,
  input: { latitude?: number | null; longitude?: number | null; locationUnavailable?: boolean },
) {
  const entry = await requireEntry(user, entryId);
  if (entry.userId !== user.id) throw new AppError(403, "You can only clock out of your own entry.");
  if (entry.clockOutAt) throw new AppError(400, "This entry is already clocked out.");
  const openBreak = entry.breaks.find((item) => !item.endAt);
  if (openBreak) throw new AppError(400, "End the break before clocking out.");
  const point = readPoint(input);
  const now = new Date();
  const forgot = forgotOpen({ ...entry, clockOutAt: null }, now);
  await prisma.clockEntry.update({
    where: { id: entry.id },
    data: {
      clockOutAt: now,
      outLat: point.lat,
      outLng: point.lng,
      outNoLocation: point.missing,
      forgotClockOut: forgot || entry.forgotClockOut,
    },
  });
  return present(user, (await loadEntry(entry.id))!);
}

export async function startBreak(
  user: SessionUser,
  entryId: string,
  input: { latitude?: number | null; longitude?: number | null; locationUnavailable?: boolean },
) {
  const entry = await requireEntry(user, entryId);
  if (entry.userId !== user.id) throw new AppError(403, "You can only change your own break.");
  if (entry.clockOutAt) throw new AppError(400, "This entry is already clocked out.");
  if (entry.breaks.some((item) => !item.endAt)) throw new AppError(400, "A break is already running.");
  const point = readPoint(input);
  await prisma.clockBreak.create({
    data: {
      entryId: entry.id,
      startAt: new Date(),
      startLat: point.lat,
      startLng: point.lng,
      startNoLocation: point.missing,
    },
  });
  return present(user, (await loadEntry(entry.id))!);
}

export async function endBreak(
  user: SessionUser,
  entryId: string,
  input: { latitude?: number | null; longitude?: number | null; locationUnavailable?: boolean },
) {
  const entry = await requireEntry(user, entryId);
  if (entry.userId !== user.id) throw new AppError(403, "You can only change your own break.");
  const open = entry.breaks.find((item) => !item.endAt);
  if (!open) throw new AppError(400, "There is no break to end.");
  const point = readPoint(input);
  await prisma.clockBreak.update({
    where: { id: open.id },
    data: {
      endAt: new Date(),
      endLat: point.lat,
      endLng: point.lng,
      endNoLocation: point.missing,
    },
  });
  return present(user, (await loadEntry(entry.id))!);
}

export async function correctEntry(
  user: SessionUser,
  entryId: string,
  input: { clockInAt?: string; clockOutAt?: string | null; reason: string },
) {
  const entry = await requireEntry(user, entryId);
  if (!canManageProject(user, entry.project)) {
    throw new AppError(403, "Only the project manager or a director can correct times.");
  }
  const reason = input.reason.trim();
  if (!reason) throw new AppError(400, "A reason is required.");
  const nextIn = input.clockInAt ? new Date(input.clockInAt) : entry.clockInAt;
  const nextOut =
    input.clockOutAt === undefined ? entry.clockOutAt : input.clockOutAt === null ? null : new Date(input.clockOutAt);
  if (Number.isNaN(nextIn.getTime()) || (nextOut && Number.isNaN(nextOut.getTime()))) {
    throw new AppError(400, "Enter a real time.");
  }
  if (nextOut && nextOut.getTime() < nextIn.getTime()) {
    throw new AppError(400, "Clock-out has to be after clock-in.");
  }
  const bits: string[] = [];
  if (nextIn.getTime() !== entry.clockInAt.getTime()) {
    bits.push(`clock-in ${klClock(entry.clockInAt)} → ${klClock(nextIn)}`);
  }
  const oldOut = entry.clockOutAt ? klClock(entry.clockOutAt) : "missing";
  const newOut = nextOut ? klClock(nextOut) : "missing";
  if (oldOut !== newOut) bits.push(`clock-out ${oldOut} → ${newOut}`);
  if (!bits.length) throw new AppError(400, "Nothing to change.");
  await prisma.$transaction(async (tx) => {
    await tx.clockEntry.update({
      where: { id: entry.id },
      data: {
        clockInAt: nextIn,
        clockOutAt: nextOut,
        workDate: klToday(nextIn),
      },
    });
    await tx.clockCorrection.create({
      data: {
        entryId: entry.id,
        editorId: user.id,
        reason,
        summary: bits.join("; "),
      },
    });
  });
  return present(user, (await loadEntry(entry.id))!);
}

export async function myOpenClock(user: SessionUser) {
  const entry = await prisma.clockEntry.findFirst({
    where: { userId: user.id, clockOutAt: null },
    orderBy: { clockInAt: "desc" },
  });
  if (!entry) return null;
  const full = await loadEntry(entry.id);
  return full ? present(user, full) : null;
}

export async function suggestProject(user: SessionUser) {
  const today = klToday();
  const task = await prisma.task.findFirst({
    where: {
      ownerId: user.id,
      status: { not: "DONE" },
      dueDate: today,
      project: isAdmin(user) ? {} : { OR: [{ projectManagerId: user.id }, { members: { some: { userId: user.id } } }] },
    },
    include: { project: { select: { id: true, name: true, colour: true, siteAddress: true } } },
    orderBy: { title: "asc" },
  });
  if (!task) return null;
  return {
    id: task.project.id,
    name: task.project.name,
    colour: colourHex(task.project.colour),
    initials: projectInitials(task.project.name),
    siteAddress: task.project.siteAddress,
    taskTitle: task.title,
  };
}

export async function memberProjects(user: SessionUser) {
  const projects = await prisma.project.findMany({
    where: isAdmin(user)
      ? { state: { not: "ARCHIVED" } }
      : {
          state: { not: "ARCHIVED" },
          OR: [{ projectManagerId: user.id }, { members: { some: { userId: user.id } } }],
        },
    select: { id: true, name: true, colour: true, siteAddress: true, projectManager: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  return projects.map((project) => ({
    id: project.id,
    name: project.name,
    colour: colourHex(project.colour),
    initials: projectInitials(project.name),
    siteAddress: project.siteAddress,
    managerName: project.projectManager.name,
  }));
}

export async function readPhoto(user: SessionUser, entryId: string) {
  const entry = await requireEntry(user, entryId);
  if (!entry.photoKey) throw new AppError(404, "This entry has no photo.");
  const data = await getFileStore().read(entry.photoKey);
  return data;
}

export async function whosOnSite(user: SessionUser) {
  if (user.role === "TEAM_MEMBER") throw new AppError(403, "Site hours for the team are for project managers and the director.");
  const today = klToday();
  const now = new Date();
  const projects = await prisma.project.findMany({
    where: isAdmin(user) ? { state: "ACTIVE" } : { state: "ACTIVE", projectManagerId: user.id },
    include: {
      projectManager: { select: { name: true } },
      tasks: {
        where: { dueDate: today, status: { not: "DONE" } },
        include: { owner: { select: { id: true, name: true, role: true } } },
      },
    },
    orderBy: { name: "asc" },
  });
  const ids = projects.map((project) => project.id);
  const entries = await prisma.clockEntry.findMany({
    where: { projectId: { in: ids }, workDate: today },
    include: {
      user: { select: { id: true, name: true, role: true } },
      project: {
        select: {
          id: true,
          name: true,
          code: true,
          colour: true,
          siteAddress: true,
          siteLatitude: true,
          siteLongitude: true,
          siteRadiusM: true,
          projectManagerId: true,
          members: { select: { userId: true } },
          projectManager: { select: { id: true, name: true } },
        },
      },
      breaks: true,
      corrections: { include: { editor: { select: { id: true, name: true } } } },
    },
  });
  let onSite = 0;
  let expected = 0;
  let flags = 0;
  const cards = projects.map((project) => {
    const mine = entries.filter((entry) => entry.projectId === project.id);
    const open = mine.filter((entry) => !entry.clockOutAt);
    const clockedIds = new Set(mine.map((entry) => entry.userId));
    const missingOwners = new Map<string, { id: string; name: string; role: string }>();
    for (const task of project.tasks) {
      if (!clockedIds.has(task.ownerId)) missingOwners.set(task.ownerId, task.owner);
    }
    onSite += open.length;
    expected += missingOwners.size;
    const presented = mine.map((entry) => present(user, entry as NonNullable<EntryRow>, now));
    flags += presented.filter((entry) => entry.flags.length > 0).length;
    return {
      id: project.id,
      name: project.name,
      code: project.code,
      colour: colourHex(project.colour),
      initials: projectInitials(project.name),
      siteAddress: project.siteAddress,
      managerName: project.projectManager.name,
      onSite: open.map((entry) => present(user, entry as NonNullable<EntryRow>, now)),
      expected: [...missingOwners.values()],
      flagged: presented.filter((entry) => entry.clockOutAt && entry.flags.length),
    };
  });
  return { today, onSite, expected, flags, projects: cards };
}

function eachDate(from: string, to: string) {
  const dates: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

export async function hourFilterPeople(user: SessionUser) {
  if (user.role === "TEAM_MEMBER") return [];
  const people = await prisma.user.findMany({
    where:
      user.role === "ADMIN"
        ? { active: true }
        : {
            OR: [
              { id: user.id },
              { memberships: { some: { project: { projectManagerId: user.id } } } },
              { managedProjects: { some: { projectManagerId: user.id } } },
            ],
          },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return people;
}

export async function hoursSheet(
  user: SessionUser,
  query: { view?: string; anchor?: string; personId?: string; projectId?: string },
) {
  const view = query.view === "month" ? "month" : "week";
  const anchor = query.anchor && /^\d{4}-\d{2}-\d{2}$/.test(query.anchor) ? query.anchor : klToday();
  const from = view === "month" ? startOfMonth(anchor) : startOfWeekMonday(anchor);
  const to = view === "month" ? endOfMonth(anchor) : addDays(from, 6);
  if (query.projectId) {
    const project = await prisma.project.findUnique({
      where: { id: query.projectId },
      include: { members: { select: { userId: true } } },
    });
    if (!project || !canViewProject(user, project)) throw new AppError(404, "That project was not found.");
    if (user.role === "PROJECT_MANAGER" && project.projectManagerId !== user.id) {
      throw new AppError(404, "That project was not found.");
    }
    if (user.role === "TEAM_MEMBER") {
      const member = project.projectManagerId === user.id || project.members.some((item) => item.userId === user.id);
      if (!member) throw new AppError(404, "That project was not found.");
    }
  }
  if (query.personId && query.personId !== user.id) {
    if (user.role === "TEAM_MEMBER") throw new AppError(404, "That person was not found.");
    if (user.role === "PROJECT_MANAGER") {
      const onTheirProject = await prisma.project.findFirst({
        where: {
          projectManagerId: user.id,
          ...(query.projectId ? { id: query.projectId } : {}),
          OR: [
            { projectManagerId: query.personId },
            { members: { some: { userId: query.personId } } },
          ],
        },
        select: { id: true },
      });
      if (!onTheirProject) throw new AppError(404, "That person was not found.");
    }
  }
  const where = {
    AND: [
      scopeWhere(user),
      { workDate: { gte: from, lte: to } },
      query.projectId ? { projectId: query.projectId } : {},
      query.personId ? { userId: query.personId } : {},
      user.role === "TEAM_MEMBER" ? { userId: user.id } : {},
    ],
  };
  const rows = await prisma.clockEntry.findMany({
    where,
    include: {
      user: { select: { id: true, name: true, role: true } },
      project: {
        select: {
          id: true,
          name: true,
          code: true,
          colour: true,
          siteAddress: true,
          siteLatitude: true,
          siteLongitude: true,
          siteRadiusM: true,
          projectManagerId: true,
          members: { select: { userId: true } },
          projectManager: { select: { id: true, name: true } },
        },
      },
      breaks: true,
      corrections: { include: { editor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
    },
    orderBy: [{ user: { name: "asc" } }, { clockInAt: "asc" }],
  });
  const presented = rows.map((row) => present(user, row as NonNullable<EntryRow>));
  const people = new Map<string, { id: string; name: string; role: string }>();
  for (const row of presented) {
    people.set(row.userId, { id: row.userId, name: row.personName, role: row.role });
  }
  const dates = eachDate(from, to);
  const byPerson = [...people.values()].map((person) => {
    const mine = presented.filter((row) => row.userId === person.id);
    const days = dates.map((date) => {
      const cell = mine.filter((row) => row.workDate === date);
      const paidMs = cell.reduce((sum, row) => sum + row.paidMs, 0);
      return { date, entries: cell, paidMs, paidLabel: cell.length ? formatDuration(paidMs) : "—" };
    });
    const totalMs = mine.reduce((sum, row) => sum + row.paidMs, 0);
    return { ...person, days, totalMs, totalLabel: formatDuration(totalMs) };
  });
  const projectTotals = new Map<string, { id: string; name: string; code: string | null; colour: string; initials: string; paidMs: number; people: Set<string> }>();
  for (const row of presented) {
    const current = projectTotals.get(row.projectId) ?? {
      id: row.projectId,
      name: row.projectName,
      code: row.projectCode,
      colour: row.projectColour,
      initials: row.projectInitials,
      paidMs: 0,
      people: new Set<string>(),
    };
    current.paidMs += row.paidMs;
    current.people.add(row.personName);
    projectTotals.set(row.projectId, current);
  }
  return {
    view,
    from,
    to,
    today: klToday(),
    dates,
    people: byPerson,
    projects: [...projectTotals.values()].map((item) => ({
      ...item,
      people: [...item.people],
      paidLabel: formatDuration(item.paidMs),
    })),
    corrections: presented.flatMap((row) =>
      row.corrections.map((item) => ({
        ...item,
        personName: row.personName,
        projectName: row.projectName,
        workDate: row.workDate,
      })),
    ),
  };
}

export async function exportCsv(
  user: SessionUser,
  query: { view?: string; anchor?: string; personId?: string; projectId?: string },
) {
  const sheet = await hoursSheet(user, query);
  const header = [
    "Person",
    "Project",
    "Date",
    "Clock in",
    "Clock out",
    "Break minutes",
    "Paid hours",
    "Paid hours decimal",
    "Flags",
    "Correction reason",
  ];
  const lines = [header.join(",")];
  for (const person of sheet.people) {
    for (const day of person.days) {
      for (const entry of day.entries) {
        const reason = entry.corrections.map((item) => item.reason).join(" | ");
        const cells = [
          person.name,
          entry.projectName,
          entry.workDate,
          entry.clockInLabel,
          entry.clockOutLabel ?? "",
          String(entry.breakMinutes),
          formatHmm(entry.paidMs),
          formatDecimalHours(entry.paidMs),
          entry.flags.join("; "),
          reason,
        ];
        lines.push(cells.map(csvCell).join(","));
      }
    }
  }
  return lines.join("\n") + "\n";
}

function csvCell(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export async function entryDetail(user: SessionUser, id: string) {
  return present(user, await requireEntry(user, id));
}

export function correctionLine(editorName: string, summary: string, when: string) {
  return `Edited by ${editorName}: ${summary} (${formatDateTimeKL(new Date(when))})`;
}
