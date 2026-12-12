import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth";
import { formatDisplayDate, isOverdue, klToday } from "../dates";
import { isPreviewable } from "../files/validate";
import { TASK_STATUS_LABEL, type TaskStatus } from "../labels";
import {
  assertNotArchived,
  canManageProject,
  canViewProject,
  isAdmin,
  projectAccessWhere,
  requireManageProject,
} from "../permissions";
import { recordActivity } from "./activity";
import { createDocument, type UploadedFile } from "./files";
import { notify } from "./notify";

type TaskQuery = {
  projectId?: string;
  ownerId?: string;
  status?: TaskStatus;
  overdue?: "1" | "0";
  blocked?: "1" | "0";
  q?: string;
  mine?: "1";
};

const personSelect = { select: { id: true, name: true } } as const;

async function requireTask(user: SessionUser, taskId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: { include: { members: { select: { userId: true } } } },
      owner: personSelect,
      reviewer: personSelect,
    },
  });
  if (!task || !canViewProject(user, task.project)) {
    throw new AppError(404, "That task was not found.");
  }
  return task;
}

function assertOwner(user: SessionUser, task: { ownerId: string }) {
  if (user.id !== task.ownerId) {
    throw new AppError(403, "Only the owner can update this task.");
  }
}

async function assertCanOwn(project: { id: string; projectManagerId: string }, ownerId: string) {
  if (ownerId === project.projectManagerId) return;
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: project.id, userId: ownerId } },
  });
  if (!member) {
    throw new AppError(400, "The owner must be the project manager or someone on the project team.");
  }
  const person = await prisma.user.findUnique({ where: { id: ownerId } });
  if (!person?.active) throw new AppError(400, "Choose an active person.");
}

async function resolveReviewer(
  project: { projectManagerId: string; id: string },
  reviewRequired: boolean,
  reviewerId?: string | null,
) {
  if (!reviewRequired) return null;
  const chosen = reviewerId || project.projectManagerId;
  await assertCanOwn(project, chosen);
  return chosen;
}

async function closeOpenBlockers(
  tx: Prisma.TransactionClient,
  taskId: string,
  userId: string,
  note: string,
) {
  const open = await tx.blocker.count({ where: { taskId, resolvedAt: null } });
  if (!open) return;
  await tx.blocker.updateMany({
    where: { taskId, resolvedAt: null },
    data: { resolvedAt: new Date(), resolvedById: userId, resolutionNote: note },
  });
  await tx.taskEvent.create({
    data: {
      taskId,
      actorId: userId,
      kind: "BLOCKER_RESOLVED",
      note,
    },
  });
}

function taskWhere(user: SessionUser, query: TaskQuery, today: string): Prisma.TaskWhereInput {
  const where: Prisma.TaskWhereInput = { project: projectAccessWhere(user) };
  if (query.projectId) where.projectId = query.projectId;
  if (query.mine === "1") where.ownerId = user.id;
  else if (query.ownerId) where.ownerId = query.ownerId;
  if (query.blocked === "1") where.blocked = true;
  if (query.blocked === "0") where.blocked = false;
  if (query.q) where.title = { contains: query.q };
  if (query.status) where.status = query.status;
  if (query.overdue === "1") {
    where.dueDate = { lt: today };
    if (query.status === "DONE") where.id = "__none__";
    else if (!query.status) where.status = { not: "DONE" };
  }
  if (query.overdue === "0") {
    const current = where.AND;
    const extra = { OR: [{ status: "DONE" }, { dueDate: { gte: today } }] };
    where.AND = [...(Array.isArray(current) ? current : current ? [current] : []), extra];
  }
  return where;
}

const listInclude = {
  project: { select: { id: true, name: true, colour: true, code: true } },
  owner: personSelect,
  events: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    include: { actor: { select: { name: true } } },
  },
};

function mapListTask(
  task: {
    id: string;
    title: string;
    dueDate: string;
    status: string;
    blocked: boolean;
    priority: string;
    reviewRequired: boolean;
    project: { id: string; name: string; colour: string; code: string | null };
    owner: { id: string; name: string };
    events: { note: string | null; createdAt: Date; actor: { name: string } }[];
  },
  today: string,
) {
  const latest = task.events[0];
  return {
    id: task.id,
    title: task.title,
    dueDate: task.dueDate,
    status: task.status,
    blocked: task.blocked,
    priority: task.priority,
    reviewRequired: task.reviewRequired,
    overdue: isOverdue(task.dueDate, task.status, today),
    project: task.project,
    owner: task.owner,
    latestUpdate: latest
      ? { note: latest.note, actorName: latest.actor.name, createdAt: latest.createdAt.toISOString() }
      : null,
  };
}

export async function listTasks(user: SessionUser, query: TaskQuery) {
  const today = klToday();
  if (query.projectId) {
    const project = await prisma.project.findUnique({
      where: { id: query.projectId },
      include: { members: { select: { userId: true } } },
    });
    if (!project || !canViewProject(user, project)) {
      throw new AppError(404, "That project was not found.");
    }
  }
  const tasks = await prisma.task.findMany({
    where: taskWhere(user, query, today),
    include: listInclude,
    orderBy: [{ dueDate: "asc" }, { title: "asc" }],
  });
  const unfinished = tasks.filter((task) => task.status !== "DONE");
  const done = tasks.filter((task) => task.status === "DONE");
  return {
    today,
    tasks: [...unfinished, ...done].map((task) => mapListTask(task, today)),
  };
}

export async function getMyWork(user: SessionUser, query: Omit<TaskQuery, "mine" | "ownerId">) {
  const result = await listTasks(user, { ...query, mine: "1", status: query.status });
  const open = result.tasks.filter((task) => (query.status ? true : task.status !== "DONE"));
  return {
    today: result.today,
    overdue: open.filter((task) => task.dueDate < result.today && task.status !== "DONE"),
    dueToday: open.filter((task) => task.dueDate === result.today && task.status !== "DONE"),
    upcoming: open.filter((task) => task.dueDate > result.today && task.status !== "DONE"),
    done: result.tasks.filter((task) => task.status === "DONE"),
  };
}

export async function createTask(
  user: SessionUser,
  input: {
    projectId: string;
    title: string;
    ownerId: string;
    dueDate: string;
    description?: string;
    checklist?: string[];
    priority?: string;
    reviewRequired?: boolean;
    reviewerId?: string;
  },
) {
  const project = await requireManageProject(user, input.projectId);
  assertNotArchived(project);
  await assertCanOwn(project, input.ownerId);
  const reviewRequired = Boolean(input.reviewRequired);
  const reviewerId = await resolveReviewer(project, reviewRequired, input.reviewerId);
  const owner = await prisma.user.findUnique({ where: { id: input.ownerId } });
  if (!owner?.active) throw new AppError(400, "Choose an active person.");

  const task = await prisma.$transaction(async (tx) => {
    const created = await tx.task.create({
      data: {
        projectId: project.id,
        title: input.title,
        description: input.description ?? null,
        ownerId: owner.id,
        dueDate: input.dueDate,
        priority: input.priority ?? "NORMAL",
        reviewRequired,
        reviewerId,
        createdById: user.id,
        checklist: input.checklist?.length
          ? {
              create: input.checklist
                .map((label) => label.trim())
                .filter(Boolean)
                .map((label, index) => ({ label, sortOrder: index })),
            }
          : undefined,
      },
    });
    const event = await tx.taskEvent.create({
      data: {
        taskId: created.id,
        actorId: user.id,
        kind: "CREATED",
        assigneeToId: owner.id,
        dueTo: input.dueDate,
        note: `Assigned to ${owner.name}, due ${formatDisplayDate(input.dueDate)}.`,
      },
    });
    await recordActivity(tx, {
      projectId: project.id,
      actorId: user.id,
      taskId: created.id,
      summary: `${user.name} assigned “${created.title}” to ${owner.name}, due ${formatDisplayDate(input.dueDate)}.`,
    });
    if (owner.id !== user.id) {
      await notify(tx, {
        userId: owner.id,
        type: "ASSIGNMENT",
        title: "New task assigned",
        body: `${created.title} is yours. Due ${formatDisplayDate(input.dueDate)}.`,
        taskId: created.id,
        projectId: project.id,
        dedupeKey: `assignment:${event.id}`,
      });
    }
    return created;
  });
  return { id: task.id };
}

export async function updateTask(
  user: SessionUser,
  taskId: string,
  input: {
    title?: string;
    description?: string;
    ownerId?: string;
    dueDate?: string;
    priority?: string;
    reviewRequired?: boolean;
    reviewerId?: string | null;
    newChecklistItem?: string;
  },
) {
  const task = await requireTask(user, taskId);
  if (!canManageProject(user, task.project)) {
    throw new AppError(403, "Only the project manager or a director can change this.");
  }
  assertNotArchived(task.project);
  if (input.ownerId) await assertCanOwn(task.project, input.ownerId);
  const reviewRequired = input.reviewRequired ?? task.reviewRequired;
  let reviewerId = task.reviewerId;
  if (input.reviewRequired !== undefined || input.reviewerId !== undefined) {
    reviewerId = await resolveReviewer(
      task.project,
      reviewRequired,
      input.reviewerId === undefined ? task.reviewerId : input.reviewerId,
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.task.update({
      where: { id: task.id },
      data: {
        title: input.title,
        description: input.description === undefined ? undefined : input.description,
        ownerId: input.ownerId,
        dueDate: input.dueDate,
        priority: input.priority,
        reviewRequired,
        reviewerId,
      },
    });
    if (input.newChecklistItem) {
      const count = await tx.checklistItem.count({ where: { taskId: task.id } });
      await tx.checklistItem.create({
        data: { taskId: task.id, label: input.newChecklistItem.trim(), sortOrder: count },
      });
    }
    if (input.ownerId && input.ownerId !== task.ownerId) {
      const nextOwner = await tx.user.findUnique({ where: { id: input.ownerId } });
      const event = await tx.taskEvent.create({
        data: {
          taskId: task.id,
          actorId: user.id,
          kind: "ASSIGNMENT",
          assigneeFromId: task.ownerId,
          assigneeToId: input.ownerId,
          note: `Owner changed from ${task.owner.name} to ${nextOwner?.name ?? "someone else"}.`,
        },
      });
      await recordActivity(tx, {
        projectId: task.projectId,
        actorId: user.id,
        taskId: task.id,
        summary: `${user.name} assigned “${input.title ?? task.title}” to ${nextOwner?.name ?? "someone else"}.`,
      });
      if (input.ownerId !== user.id) {
        await notify(tx, {
          userId: input.ownerId,
          type: "ASSIGNMENT",
          title: "New task assigned",
          body: `${input.title ?? task.title} is yours. Due ${formatDisplayDate(input.dueDate ?? task.dueDate)}.`,
          taskId: task.id,
          projectId: task.projectId,
          dedupeKey: `assignment:${event.id}`,
        });
      }
    }
    if (input.dueDate && input.dueDate !== task.dueDate) {
      await tx.taskEvent.create({
        data: {
          taskId: task.id,
          actorId: user.id,
          kind: "DEADLINE",
          dueFrom: task.dueDate,
          dueTo: input.dueDate,
          note: `Due date changed from ${formatDisplayDate(task.dueDate)} to ${formatDisplayDate(input.dueDate)}.`,
        },
      });
      await recordActivity(tx, {
        projectId: task.projectId,
        actorId: user.id,
        taskId: task.id,
        summary: `${user.name} moved the due date for “${input.title ?? task.title}” to ${formatDisplayDate(input.dueDate)}.`,
      });
    }
  });
  return { id: task.id };
}

export async function getTask(user: SessionUser, taskId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: {
        include: {
          members: { include: { user: personSelect } },
          projectManager: personSelect,
        },
      },
      owner: personSelect,
      reviewer: personSelect,
      checklist: { orderBy: { sortOrder: "asc" } },
      blockers: {
        orderBy: { createdAt: "desc" },
        include: {
          raisedBy: { select: { name: true } },
          resolvedBy: { select: { name: true } },
        },
      },
      documents: {
        include: {
          revisions: {
            orderBy: { revisionNumber: "desc" },
            include: { uploadedBy: { select: { name: true } } },
          },
        },
      },
      events: {
        orderBy: { createdAt: "desc" },
        include: {
          actor: personSelect,
          fileRevision: true,
        },
      },
    },
  });
  if (!task || !canViewProject(user, task.project)) {
    throw new AppError(404, "That task was not found.");
  }
  const people = [
    task.project.projectManager,
    ...task.project.members.map((member) => member.user),
  ].filter((person, index, all) => all.findIndex((item) => item.id === person.id) === index);
  const openBlocker = task.blockers.find((blocker) => !blocker.resolvedAt) ?? null;
  const canManage = canManageProject(user, task.project) && task.project.state !== "ARCHIVED";
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    dueDate: task.dueDate,
    status: task.status,
    blocked: task.blocked,
    priority: task.priority,
    reviewRequired: task.reviewRequired,
    overdue: isOverdue(task.dueDate, task.status),
    project: {
      id: task.project.id,
      name: task.project.name,
      state: task.project.state,
      projectManagerId: task.project.projectManagerId,
    },
    owner: task.owner,
    reviewer: task.reviewer,
    people,
    checklist: task.checklist,
    openBlocker: openBlocker
      ? {
          id: openBlocker.id,
          reason: openBlocker.reason,
          helpFrom: openBlocker.helpFrom,
          raisedBy: openBlocker.raisedBy.name,
          createdAt: openBlocker.createdAt.toISOString(),
        }
      : null,
    blockers: task.blockers.map((blocker) => ({
      id: blocker.id,
      reason: blocker.reason,
      helpFrom: blocker.helpFrom,
      raisedBy: blocker.raisedBy.name,
      resolved: Boolean(blocker.resolvedAt),
      resolvedBy: blocker.resolvedBy?.name ?? null,
      resolutionNote: blocker.resolutionNote,
      createdAt: blocker.createdAt.toISOString(),
      resolvedAt: blocker.resolvedAt?.toISOString() ?? null,
    })),
    attachments: task.documents.flatMap((document) =>
      document.revisions.map((revision) => ({
        id: revision.id,
        documentTitle: document.title,
        originalName: revision.originalName,
        mimeType: revision.mimeType,
        preview: isPreviewable(revision.mimeType),
        note: revision.note,
        uploadedBy: revision.uploadedBy.name,
        uploadedAt: revision.uploadedAt.toISOString(),
      })),
    ),
    history: task.events.map((event) => ({
      id: event.id,
      kind: event.kind,
      note: event.note,
      actorName: event.actor.name,
      createdAt: event.createdAt.toISOString(),
      file: event.fileRevision
        ? {
            id: event.fileRevision.id,
            originalName: event.fileRevision.originalName,
            mimeType: event.fileRevision.mimeType,
            preview: isPreviewable(event.fileRevision.mimeType),
          }
        : null,
    })),
    permissions: {
      canUpdate: task.ownerId === user.id && task.status !== "DONE" && task.project.state !== "ARCHIVED",
      canManage,
      canReview:
        task.status === "NEEDS_REVIEW" &&
        task.project.state !== "ARCHIVED" &&
        (isAdmin(user) || task.project.projectManagerId === user.id || task.reviewerId === user.id),
      canResolve:
        task.project.state !== "ARCHIVED" &&
        (task.ownerId === user.id || canManageProject(user, task.project)),
    },
  };
}

export async function startTask(user: SessionUser, taskId: string) {
  const task = await requireTask(user, taskId);
  assertOwner(user, task);
  assertNotArchived(task.project);
  if (task.status !== "TODO") throw new AppError(400, "This task has already been started.");
  await prisma.$transaction(async (tx) => {
    await tx.task.update({ where: { id: task.id }, data: { status: "DOING" } });
    await tx.taskEvent.create({
      data: { taskId: task.id, actorId: user.id, kind: "STARTED", statusFrom: "TODO", statusTo: "DOING", note: "Started work." },
    });
    await recordActivity(tx, {
      projectId: task.projectId,
      actorId: user.id,
      taskId: task.id,
      summary: `${user.name} started “${task.title}”.`,
    });
  });
  return { id: task.id, status: "DOING" };
}

export async function postProgress(
  user: SessionUser,
  taskId: string,
  input: { note?: string | null; status?: string | null; file?: UploadedFile | null },
) {
  const task = await requireTask(user, taskId);
  assertOwner(user, task);
  assertNotArchived(task.project);
  if (task.status === "DONE") throw new AppError(400, "This task is already done.");
  if (task.status === "NEEDS_REVIEW") {
    throw new AppError(400, "This task is waiting for review.");
  }
  const note = input.note?.trim() ?? "";
  if (!note && !input.file) {
    throw new AppError(400, "Add a note or a file so the team knows what changed.");
  }
  if (note.length > 2000) throw new AppError(400, "That note is too long.");
  let nextStatus: TaskStatus | null = null;
  if (input.status && input.status !== task.status) {
    if (input.status === "NEEDS_REVIEW") {
      throw new AppError(400, "Use Submit for review to send this task.");
    }
    if (input.status === "DONE" && task.reviewRequired) {
      throw new AppError(400, "This task needs a review. Use Submit for review.");
    }
    if (input.status !== "TODO" && input.status !== "DOING" && input.status !== "DONE") {
      throw new AppError(400, "Choose a valid status.");
    }
    nextStatus = input.status;
  }

  let fileRevisionId: string | null = null;
  if (input.file) {
    const uploaded = await createDocument(user, task.projectId, {
      file: input.file,
      category: input.file.mimeType.startsWith("image/") ? "SITE_PHOTOS" : "REFERENCES",
      title: input.file.filename,
      note: note || null,
      taskId: task.id,
      quiet: true,
    });
    fileRevisionId = uploaded.revision.id;
  }

  await prisma.$transaction(async (tx) => {
    if (nextStatus === "DONE") {
      await closeOpenBlockers(tx, task.id, user.id, "Closed because the task was completed.");
    }
    await tx.task.update({
      where: { id: task.id },
      data: {
        status: nextStatus ?? undefined,
        blocked: nextStatus === "DONE" ? false : undefined,
      },
    });
    const statusBit =
      nextStatus && nextStatus !== task.status ? ` Status is now ${TASK_STATUS_LABEL[nextStatus]}.` : "";
    const text = note ? `${note}${statusBit}` : input.file ? `Added a file.${statusBit}` : `Posted an update.${statusBit}`;
    await tx.taskEvent.create({
      data: {
        taskId: task.id,
        actorId: user.id,
        kind: "PROGRESS",
        note: text.trim(),
        statusFrom: nextStatus ? task.status : null,
        statusTo: nextStatus,
        fileRevisionId,
      },
    });
    const summary = note
      ? `${user.name} updated “${task.title}”: ${note}`
      : `${user.name} added a file to “${task.title}”.`;
    await recordActivity(tx, {
      projectId: task.projectId,
      actorId: user.id,
      taskId: task.id,
      summary,
    });
  });
  return { id: task.id };
}

export async function submitTask(user: SessionUser, taskId: string, note?: string) {
  const task = await requireTask(user, taskId);
  assertOwner(user, task);
  assertNotArchived(task.project);
  if (task.status === "DONE") throw new AppError(400, "This task is already done.");
  if (task.status === "NEEDS_REVIEW") throw new AppError(400, "This is already with the reviewer.");
  const comment = note?.trim() || null;

  if (task.reviewRequired) {
    const reviewerId = task.reviewerId || task.project.projectManagerId;
    await prisma.$transaction(async (tx) => {
      await tx.task.update({ where: { id: task.id }, data: { status: "NEEDS_REVIEW", reviewerId } });
      const event = await tx.taskEvent.create({
        data: {
          taskId: task.id,
          actorId: user.id,
          kind: "SUBMITTED",
          statusFrom: task.status,
          statusTo: "NEEDS_REVIEW",
          note: comment ? `Submitted for review. ${comment}` : "Submitted for review.",
        },
      });
      await recordActivity(tx, {
        projectId: task.projectId,
        actorId: user.id,
        taskId: task.id,
        summary: `${user.name} submitted “${task.title}” for review.`,
      });
      if (reviewerId !== user.id) {
        await notify(tx, {
          userId: reviewerId,
          type: "SUBMITTED_FOR_REVIEW",
          title: "Ready for your review",
          body: `${user.name} submitted ${task.title}.`,
          taskId: task.id,
          projectId: task.projectId,
          dedupeKey: `submitted:${event.id}`,
        });
      }
    });
    return { id: task.id, status: "NEEDS_REVIEW" };
  }

  await prisma.$transaction(async (tx) => {
    await closeOpenBlockers(tx, task.id, user.id, "Closed because the task was completed.");
    await tx.task.update({ where: { id: task.id }, data: { status: "DONE", blocked: false } });
    await tx.taskEvent.create({
      data: {
        taskId: task.id,
        actorId: user.id,
        kind: "MARKED_DONE",
        statusFrom: task.status,
        statusTo: "DONE",
        note: comment ? `Marked done. ${comment}` : "Marked done.",
      },
    });
    await recordActivity(tx, {
      projectId: task.projectId,
      actorId: user.id,
      taskId: task.id,
      summary: `${user.name} marked “${task.title}” done.`,
    });
  });
  return { id: task.id, status: "DONE", previousStatus: task.status };
}

export async function undoDone(user: SessionUser, taskId: string) {
  const task = await requireTask(user, taskId);
  assertOwner(user, task);
  assertNotArchived(task.project);
  if (task.status !== "DONE") throw new AppError(400, "This task is not done.");
  const event = await prisma.taskEvent.findFirst({
    where: { taskId: task.id, statusTo: "DONE" },
    orderBy: { createdAt: "desc" },
  });
  const previous = event?.statusFrom && event.statusFrom !== "DONE" ? event.statusFrom : "DOING";
  await prisma.$transaction(async (tx) => {
    await tx.task.update({ where: { id: task.id }, data: { status: previous } });
    await tx.taskEvent.create({
      data: {
        taskId: task.id,
        actorId: user.id,
        kind: "STATUS",
        statusFrom: "DONE",
        statusTo: previous,
        note: "Undid marking the task done.",
      },
    });
  });
  return { id: task.id, status: previous };
}

export async function reviewTask(
  user: SessionUser,
  taskId: string,
  input: { decision: "approve" | "changes"; comment?: string },
) {
  const task = await requireTask(user, taskId);
  assertNotArchived(task.project);
  const allowed =
    isAdmin(user) || task.project.projectManagerId === user.id || task.reviewerId === user.id;
  if (!allowed) throw new AppError(403, "Only the reviewer can decide this.");
  if (task.status !== "NEEDS_REVIEW") throw new AppError(400, "This task is not waiting for review.");

  if (input.decision === "changes") {
    const comment = input.comment?.trim() ?? "";
    if (!comment) throw new AppError(400, "Add a comment so they know what to change.");
    await prisma.$transaction(async (tx) => {
      await tx.task.update({ where: { id: task.id }, data: { status: "DOING" } });
      const event = await tx.taskEvent.create({
        data: {
          taskId: task.id,
          actorId: user.id,
          kind: "CHANGES_REQUESTED",
          statusFrom: "NEEDS_REVIEW",
          statusTo: "DOING",
          note: `Changes requested. ${comment}`,
        },
      });
      await recordActivity(tx, {
        projectId: task.projectId,
        actorId: user.id,
        taskId: task.id,
        summary: `${user.name} requested changes on “${task.title}”: ${comment}`,
      });
      if (task.ownerId !== user.id) {
        await notify(tx, {
          userId: task.ownerId,
          type: "CHANGES_REQUESTED",
          title: "Changes requested",
          body: `${user.name} sent ${task.title} back: ${comment}`,
          taskId: task.id,
          projectId: task.projectId,
          dedupeKey: `changes:${event.id}`,
        });
      }
    });
    return { id: task.id, status: "DOING" };
  }

  await prisma.$transaction(async (tx) => {
    await closeOpenBlockers(tx, task.id, user.id, "Closed because the task was completed.");
    await tx.task.update({ where: { id: task.id }, data: { status: "DONE", blocked: false } });
    const event = await tx.taskEvent.create({
      data: {
        taskId: task.id,
        actorId: user.id,
        kind: "APPROVED",
        statusFrom: "NEEDS_REVIEW",
        statusTo: "DONE",
        note: input.comment?.trim() ? `Approved the work. ${input.comment.trim()}` : "Approved the work.",
      },
    });
    await recordActivity(tx, {
      projectId: task.projectId,
      actorId: user.id,
      taskId: task.id,
      summary: `${user.name} approved “${task.title}”.`,
    });
    if (task.ownerId !== user.id) {
      await notify(tx, {
        userId: task.ownerId,
        type: "WORK_APPROVED",
        title: "Work approved",
        body: `${user.name} approved ${task.title}.`,
        taskId: task.id,
        projectId: task.projectId,
        dedupeKey: `approved:${event.id}`,
      });
    }
  });
  return { id: task.id, status: "DONE" };
}

export async function blockTask(
  user: SessionUser,
  taskId: string,
  input: { reason: string; helpFrom?: string },
) {
  const task = await requireTask(user, taskId);
  assertOwner(user, task);
  assertNotArchived(task.project);
  if (task.status === "DONE") throw new AppError(400, "This task is already done.");
  const open = await prisma.blocker.findFirst({ where: { taskId: task.id, resolvedAt: null } });
  if (open) throw new AppError(400, "This task is already blocked. Resolve it before raising another.");
  const pmId = task.project.projectManagerId;
  await prisma.$transaction(async (tx) => {
    const blocker = await tx.blocker.create({
      data: {
        taskId: task.id,
        raisedById: user.id,
        reason: input.reason,
        helpFrom: input.helpFrom ?? null,
      },
    });
    await tx.task.update({ where: { id: task.id }, data: { blocked: true } });
    const help = input.helpFrom ? ` Who can help: ${input.helpFrom}.` : "";
    await tx.taskEvent.create({
      data: {
        taskId: task.id,
        actorId: user.id,
        kind: "BLOCKER_RAISED",
        note: `Blocked. ${input.reason}${help}`,
      },
    });
    await recordActivity(tx, {
      projectId: task.projectId,
      actorId: user.id,
      taskId: task.id,
      summary: `${user.name} is blocked on “${task.title}”: ${input.reason}`,
    });
    if (pmId !== user.id) {
      await notify(tx, {
        userId: pmId,
        type: "BLOCKER",
        title: "Someone is blocked",
        body: `${user.name} is blocked on ${task.title}: ${input.reason}`,
        taskId: task.id,
        projectId: task.projectId,
        dedupeKey: `blocker:${blocker.id}`,
      });
    }
  });
  return { id: task.id, blocked: true };
}

export async function resolveBlocker(
  user: SessionUser,
  taskId: string,
  blockerId: string,
  note?: string,
) {
  const task = await requireTask(user, taskId);
  assertNotArchived(task.project);
  const allowed = task.ownerId === user.id || canManageProject(user, task.project);
  if (!allowed) throw new AppError(403, "Only the owner or the project manager can resolve this.");
  const blocker = await prisma.blocker.findFirst({ where: { id: blockerId, taskId: task.id } });
  if (!blocker) throw new AppError(404, "That blocker was not found.");
  if (blocker.resolvedAt) throw new AppError(400, "This blocker is already resolved.");
  const resolution = note?.trim() || "Resolved.";
  await prisma.$transaction(async (tx) => {
    await tx.blocker.update({
      where: { id: blocker.id },
      data: { resolvedAt: new Date(), resolvedById: user.id, resolutionNote: resolution },
    });
    const stillOpen = await tx.blocker.count({ where: { taskId: task.id, resolvedAt: null } });
    await tx.task.update({ where: { id: task.id }, data: { blocked: stillOpen > 0 } });
    await tx.taskEvent.create({
      data: {
        taskId: task.id,
        actorId: user.id,
        kind: "BLOCKER_RESOLVED",
        note: `Blocker resolved. ${resolution}`,
      },
    });
    await recordActivity(tx, {
      projectId: task.projectId,
      actorId: user.id,
      taskId: task.id,
      summary: `${user.name} resolved the blocker on “${task.title}”.`,
    });
  });
  return { id: task.id, blocked: false };
}

export async function toggleChecklist(user: SessionUser, taskId: string, itemId: string, done: boolean) {
  const task = await requireTask(user, taskId);
  assertNotArchived(task.project);
  const allowed = task.ownerId === user.id || canManageProject(user, task.project);
  if (!allowed) throw new AppError(403, "Only the owner can update this checklist.");
  const item = await prisma.checklistItem.findFirst({ where: { id: itemId, taskId: task.id } });
  if (!item) throw new AppError(404, "That checklist item was not found.");
  await prisma.checklistItem.update({ where: { id: item.id }, data: { done } });
  return { id: item.id, done };
}
