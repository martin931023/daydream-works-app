import { prisma } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth";
import {
  addDays,
  addMonths,
  eachDay,
  endOfMonth,
  formatDisplayDate,
  isOverdue,
  isValidDateOnly,
  klToday,
  startOfMonth,
  startOfWeekMonday,
  weekdayShort,
} from "../dates";
import { LEAVE_TYPE_LABEL, ROLE_LABEL, type LeaveType, type Role } from "../labels";
import { canViewProject, isAdmin } from "../permissions";

type LeaveInput = {
  startDate: string;
  endDate: string;
  type: LeaveType;
  halfDay?: boolean;
  note?: string;
  userId?: string;
};

function canEditLeave(actor: SessionUser, subjectId: string) {
  return isAdmin(actor) || actor.id === subjectId;
}

async function requireLeave(actor: SessionUser, id: string) {
  const leave = await prisma.leave.findUnique({ where: { id } });
  if (!leave) throw new AppError(404, "That leave was not found.");
  if (!canEditLeave(actor, leave.userId)) {
    throw new AppError(403, "You can only change your own leave.");
  }
  return leave;
}

export async function createLeave(actor: SessionUser, input: LeaveInput) {
  const userId = input.userId || actor.id;
  if (!canEditLeave(actor, userId)) {
    throw new AppError(403, "You can only add your own leave.");
  }
  const person = await prisma.user.findUnique({ where: { id: userId } });
  if (!person?.active) throw new AppError(400, "Choose a person.");
  const leave = await prisma.leave.create({
    data: {
      userId,
      startDate: input.startDate,
      endDate: input.endDate,
      type: input.type,
      halfDay: Boolean(input.halfDay),
      note: input.note ?? null,
      createdById: actor.id,
    },
  });
  return { id: leave.id };
}

export async function updateLeave(
  actor: SessionUser,
  id: string,
  input: Omit<LeaveInput, "userId">,
) {
  await requireLeave(actor, id);
  await prisma.leave.update({
    where: { id },
    data: {
      startDate: input.startDate,
      endDate: input.endDate,
      type: input.type,
      halfDay: Boolean(input.halfDay),
      note: input.note ?? null,
    },
  });
  return { id };
}

export async function deleteLeave(actor: SessionUser, id: string) {
  await requireLeave(actor, id);
  await prisma.leave.delete({ where: { id } });
  return { ok: true };
}

function viewRange(view: "week" | "fortnight" | "month", anchor: string) {
  if (view === "month") return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
  const from = startOfWeekMonday(anchor);
  return { from, to: addDays(from, view === "fortnight" ? 13 : 6) };
}

function shiftAnchor(view: "week" | "fortnight" | "month", anchor: string, direction: -1 | 1) {
  if (view === "month") return addMonths(startOfMonth(anchor), direction);
  return addDays(anchor, direction * (view === "fortnight" ? 14 : 7));
}

export async function getSchedule(
  user: SessionUser,
  query: {
    view?: "week" | "fortnight" | "month";
    anchor?: string;
    day?: string;
    projectId?: string;
    role?: Role;
    mine?: "1";
  },
) {
  const today = klToday();
  const view = query.view ?? "week";
  const anchor = query.anchor && isValidDateOnly(query.anchor) ? query.anchor : today;
  const { from, to } = viewRange(view, anchor);
  const days = eachDay(from, to);
  const selectedDay = query.day && days.includes(query.day) ? query.day : days.includes(today) ? today : from;

  if (query.projectId) {
    const project = await prisma.project.findUnique({
      where: { id: query.projectId },
      include: { members: { select: { userId: true } } },
    });
    if (!project || !canViewProject(user, project)) {
      throw new AppError(404, "That project was not found.");
    }
  }

  const people = await prisma.user.findMany({
    where: {
      active: true,
      ...(query.mine === "1" ? { id: user.id } : {}),
      ...(query.role ? { role: query.role } : {}),
    },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });
  const peopleIds = people.map((person) => person.id);

  const [tasks, leaves] = await Promise.all([
    prisma.task.findMany({
      where: {
        status: { not: "DONE" },
        ownerId: { in: peopleIds },
        ...(query.projectId ? { projectId: query.projectId } : {}),
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            code: true,
            colour: true,
            projectManagerId: true,
            members: { select: { userId: true } },
          },
        },
        events: {
          where: { statusTo: "DOING" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true },
        },
      },
    }),
    prisma.leave.findMany({
      where: {
        userId: { in: peopleIds },
        startDate: { lte: to },
        endDate: { gte: from },
      },
      orderBy: { startDate: "asc" },
    }),
  ]);

  const byPerson = new Map(
    people.map((person) => [
      person.id,
      {
        id: person.id,
        name: person.name,
        role: person.role,
        roleLabel: ROLE_LABEL[person.role as Role] ?? person.role,
        days: Object.fromEntries(days.map((date) => [date, { leaves: [] as LeaveCell[], tasks: [] as TaskCell[] }])),
      },
    ]),
  );

  for (const task of tasks) {
    const row = byPerson.get(task.ownerId);
    if (!row) continue;
    const doingStart =
      task.status === "DOING" && task.events[0] ? klToday(task.events[0].createdAt) : null;
    const occupied = new Set<string>();
    if (task.dueDate >= from && task.dueDate <= to) occupied.add(task.dueDate);
    if (doingStart && doingStart <= task.dueDate) {
      let cursor = doingStart < from ? from : doingStart;
      const end = task.dueDate > to ? to : task.dueDate;
      while (cursor <= end) {
        occupied.add(cursor);
        cursor = addDays(cursor, 1);
      }
    }
    const allowed = canViewProject(user, task.project);
    const overdue = isOverdue(task.dueDate, task.status, today);
    for (const date of occupied) {
      const cell = row.days[date];
      if (!cell) continue;
      if (allowed) {
        cell.tasks.push({
          visible: true,
          id: task.id,
          title: task.title,
          projectId: task.project.id,
          projectName: task.project.name,
          projectCode: task.project.code,
          projectColour: task.project.colour,
          status: task.status,
          blocked: task.blocked,
          overdue,
        });
      } else {
        cell.tasks.push({
          visible: false,
          status: task.status,
          blocked: task.blocked,
          overdue,
        });
      }
    }
  }

  const editableLeaves = [];
  for (const leave of leaves) {
    const row = byPerson.get(leave.userId);
    if (!row) continue;
    const detailed = canEditLeave(user, leave.userId);
    const cellLeave: LeaveCell = {
      halfDay: leave.halfDay,
      label: "On leave",
      ...(detailed
        ? {
            id: leave.id,
            type: leave.type,
            typeLabel: LEAVE_TYPE_LABEL[leave.type as LeaveType] ?? leave.type,
            note: leave.note,
          }
        : {}),
    };
    for (const date of days) {
      if (date >= leave.startDate && date <= leave.endDate) {
        row.days[date]?.leaves.push(cellLeave);
      }
    }
    if (detailed) {
      editableLeaves.push({
        id: leave.id,
        userId: leave.userId,
        userName: row.name,
        startDate: leave.startDate,
        endDate: leave.endDate,
        type: leave.type,
        typeLabel: LEAVE_TYPE_LABEL[leave.type as LeaveType] ?? leave.type,
        halfDay: leave.halfDay,
        note: leave.note,
      });
    }
  }

  return {
    view,
    anchor,
    today,
    from,
    to,
    selectedDay,
    prevAnchor: shiftAnchor(view, anchor, -1),
    nextAnchor: shiftAnchor(view, anchor, 1),
    days: days.map((date) => ({
      date,
      label: `${weekdayShort(date)} ${formatDisplayDate(date)}`,
      shortLabel: `${weekdayShort(date)} ${date.slice(8)}`,
      isToday: date === today,
    })),
    people: [...byPerson.values()],
    editableLeaves,
  };
}

type LeaveCell = {
  halfDay: boolean;
  label: "On leave";
  id?: string;
  type?: string;
  typeLabel?: string;
  note?: string | null;
};

type TaskCell =
  | {
      visible: true;
      id: string;
      title: string;
      projectId: string;
      projectName: string;
      projectCode: string | null;
      projectColour: string;
      status: string;
      blocked: boolean;
      overdue: boolean;
    }
  | {
      visible: false;
      status: string;
      blocked: boolean;
      overdue: boolean;
    };
