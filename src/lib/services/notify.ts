import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import type { SessionUser } from "../auth";
import { formatDisplayDate, klToday } from "../dates";
import { projectAccessWhere } from "../permissions";
import type { Db } from "./activity";

export async function notify(
  db: Db,
  input: {
    userId: string;
    type: string;
    title: string;
    body: string;
    taskId?: string | null;
    projectId?: string | null;
    dedupeKey: string;
  },
) {
  if (!input.userId) return;
  const existing = await db.notification.findUnique({ where: { dedupeKey: input.dedupeKey } });
  if (existing) return;
  try {
    await db.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        taskId: input.taskId ?? null,
        projectId: input.projectId ?? null,
        dedupeKey: input.dedupeKey,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return;
    throw error;
  }
}

/** One overdue notice per task, due date, and recipient. Safe to call on every request. */
export async function ensureOverdueNotifications(user: SessionUser) {
  const today = klToday();
  const tasks = await prisma.task.findMany({
    where: {
      status: { not: "DONE" },
      dueDate: { lt: today },
      project: projectAccessWhere(user),
    },
    select: {
      id: true,
      title: true,
      dueDate: true,
      ownerId: true,
      projectId: true,
      project: { select: { projectManagerId: true } },
    },
  });

  const rows = [];
  for (const task of tasks) {
    const recipients = new Set([task.ownerId, task.project.projectManagerId]);
    for (const userId of recipients) {
      rows.push({
        userId,
        type: "OVERDUE",
        title: "Task overdue",
        body: `${task.title} was due ${formatDisplayDate(task.dueDate)} and is still open.`,
        taskId: task.id,
        projectId: task.projectId,
        dedupeKey: `overdue:${task.id}:${task.dueDate}:${userId}`,
      });
    }
  }
  let created = 0;
  for (const row of rows) {
    const before = await prisma.notification.findUnique({ where: { dedupeKey: row.dedupeKey } });
    if (before) continue;
    try {
      await prisma.notification.create({ data: row });
      created += 1;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
      throw error;
    }
  }
  return { created };
}

export async function listNotifications(user: SessionUser) {
  const items = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return items.map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    taskId: item.taskId,
    projectId: item.projectId,
    read: Boolean(item.readAt),
    createdAt: item.createdAt.toISOString(),
  }));
}

export async function unreadCount(userId: string) {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

export async function markNotificationRead(user: SessionUser, id: string) {
  const item = await prisma.notification.findFirst({ where: { id, userId: user.id } });
  if (!item) return { ok: true };
  if (!item.readAt) {
    await prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
  }
  return { ok: true, taskId: item.taskId, projectId: item.projectId };
}

export async function markAllNotificationsRead(user: SessionUser) {
  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  return { ok: true };
}
