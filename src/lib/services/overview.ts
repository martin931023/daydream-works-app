import { prisma } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth";
import { addDays, klToday } from "../dates";
import { isManagerRole, overviewProjectWhere } from "../permissions";

export async function getOverview(user: SessionUser) {
  if (!isManagerRole(user)) {
    throw new AppError(403, "Overview is for project managers and directors.");
  }
  const today = klToday();
  const horizon = addDays(today, 60);
  const scope = overviewProjectWhere(user);
  const [overdue, blockers, awaitingReview, milestones, updates] = await Promise.all([
    prisma.task.findMany({
      where: { project: scope, status: { not: "DONE" }, dueDate: { lt: today } },
      include: {
        owner: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
      },
      orderBy: [{ dueDate: "asc" }, { title: "asc" }],
      take: 40,
    }),
    prisma.blocker.findMany({
      where: { resolvedAt: null, task: { project: scope, blocked: true, status: { not: "DONE" } } },
      include: {
        raisedBy: { select: { name: true } },
        task: {
          include: {
            owner: { select: { name: true } },
            project: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.task.findMany({
      where: { project: scope, status: "NEEDS_REVIEW" },
      include: {
        owner: { select: { name: true } },
        reviewer: { select: { name: true } },
        project: { select: { id: true, name: true, projectManagerId: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 40,
    }),
    prisma.milestone.findMany({
      where: {
        date: { gte: today, lte: horizon },
        project: { AND: [scope, { state: { in: ["ACTIVE", "ON_HOLD"] } }] },
      },
      include: { project: { select: { id: true, name: true } } },
      orderBy: { date: "asc" },
      take: 12,
    }),
    prisma.activity.findMany({
      where: { project: scope },
      include: {
        actor: { select: { name: true } },
        project: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
  ]);

  return {
    today,
    overdue: overdue.map((task) => ({
      id: task.id,
      title: task.title,
      dueDate: task.dueDate,
      status: task.status,
      blocked: task.blocked,
      ownerName: task.owner.name,
      project: task.project,
    })),
    blocked: blockers.map((blocker) => ({
      id: blocker.id,
      reason: blocker.reason,
      helpFrom: blocker.helpFrom,
      raisedBy: blocker.raisedBy.name,
      task: {
        id: blocker.task.id,
        title: blocker.task.title,
        ownerName: blocker.task.owner.name,
        project: blocker.task.project,
      },
    })),
    awaitingReview: awaitingReview.map((task) => ({
      id: task.id,
      title: task.title,
      dueDate: task.dueDate,
      ownerName: task.owner.name,
      reviewerName: task.reviewer?.name ?? null,
      project: { id: task.project.id, name: task.project.name },
    })),
    milestones: milestones.map((milestone) => ({
      id: milestone.id,
      title: milestone.title,
      date: milestone.date,
      project: milestone.project,
    })),
    updates: updates.map((item) => ({
      id: item.id,
      summary: item.summary,
      actorName: item.actor.name,
      taskId: item.taskId,
      project: item.project,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}
