import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth";
import { nextProjectColour, colourHex, projectInitials, isProjectColour } from "../colour";
import { klToday } from "../dates";
import { isRole as isRoleValue } from "../labels";
import {
  assertNotArchived,
  canManageProject,
  canViewProject,
  isAdmin,
  projectAccessWhere,
  requireManageProject,
  requireProject,
} from "../permissions";
import { getFileStore } from "../files/store";
import { recordActivity } from "./activity";

function isUniqueCode(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    String(error.meta?.target ?? "").toLowerCase().includes("code")
  );
}

async function assertManagerUser(userId: string) {
  const person = await prisma.user.findUnique({ where: { id: userId } });
  if (!person || !person.active || !isRoleValue(person.role)) {
    throw new AppError(400, "Choose a project manager.");
  }
  if (person.role !== "ADMIN" && person.role !== "PROJECT_MANAGER") {
    throw new AppError(400, "The project manager must be a project manager or a director.");
  }
  return person;
}

export async function createProject(
  user: SessionUser,
  input: {
    name: string;
    projectManagerId: string;
    code?: string;
    clientName?: string;
    siteAddress?: string;
    type?: string;
    brief?: string;
    targetCompletionDate?: string;
    teamMemberIds?: string[];
    colour?: string;
    siteLatitude?: number | null;
    siteLongitude?: number | null;
    siteRadiusM?: number;
  },
) {
  if (user.role === "TEAM_MEMBER") {
    throw new AppError(403, "Only a project manager or a director can create a project.");
  }
  if (user.role === "PROJECT_MANAGER" && input.projectManagerId !== user.id) {
    throw new AppError(403, "You can only create projects you will manage.");
  }
  const manager = await assertManagerUser(input.projectManagerId);
  const memberIds = [...new Set(input.teamMemberIds ?? [])].filter((id) => id !== manager.id);
  if (memberIds.length) {
    const found = await prisma.user.findMany({
      where: { id: { in: memberIds }, active: true },
      select: { id: true },
    });
    if (found.length !== memberIds.length) {
      throw new AppError(400, "One of the people you chose could not be added.");
    }
  }
  try {
    const existing = await prisma.project.count();
    const project = await prisma.project.create({
      data: {
        name: input.name,
        code: input.code ?? null,
        clientName: input.clientName ?? null,
        siteAddress: input.siteAddress ?? null,
        type: input.type ?? "RETAIL_INTERIOR",
        brief: input.brief ?? null,
        targetCompletionDate: input.targetCompletionDate ?? null,
        colour: input.colour && isProjectColour(input.colour) ? input.colour : nextProjectColour(existing),
        demo: input.name.startsWith("[Demo]") || (input.code ?? "").startsWith("DEMO-"),
        siteLatitude: input.siteLatitude ?? null,
        siteLongitude: input.siteLongitude ?? null,
        siteRadiusM: input.siteRadiusM ?? 300,
        projectManagerId: manager.id,
        members: memberIds.length ? { create: memberIds.map((userId) => ({ userId })) } : undefined,
      },
    });
    await recordActivity(prisma, {
      projectId: project.id,
      actorId: user.id,
      summary: `${user.name} opened “${project.name}”, managed by ${manager.name}.`,
    });
    return { id: project.id };
  } catch (error) {
    if (isUniqueCode(error)) throw new AppError(409, "That project code is already used.");
    throw error;
  }
}

export async function updateProject(
  user: SessionUser,
  projectId: string,
  input: {
    name?: string;
    projectManagerId?: string;
    code?: string | null;
    clientName?: string | null;
    siteAddress?: string | null;
    type?: string;
    brief?: string | null;
    targetCompletionDate?: string | null;
    state?: string;
    colour?: string;
    siteLatitude?: number | null;
    siteLongitude?: number | null;
    siteRadiusM?: number;
  },
) {
  const project = await requireManageProject(user, projectId);
  if (input.projectManagerId && input.projectManagerId !== project.projectManagerId) {
    if (!isAdmin(user)) {
      throw new AppError(403, "Only a director can change the project manager.");
    }
    await assertManagerUser(input.projectManagerId);
  }
  if (project.state === "ARCHIVED" && input.state !== "ACTIVE" && input.state !== "ON_HOLD" && input.state !== "COMPLETED") {
    throw new AppError(400, "This project is archived. Restore it before editing.");
  }
  try {
    const updated = await prisma.project.update({
      where: { id: projectId },
      data: {
        name: input.name,
        projectManagerId: input.projectManagerId,
        code: input.code,
        clientName: input.clientName,
        siteAddress: input.siteAddress,
        type: input.type,
        brief: input.brief,
        targetCompletionDate: input.targetCompletionDate,
        state: input.state,
        colour: input.colour,
        siteLatitude: input.siteLatitude,
        siteLongitude: input.siteLongitude,
        siteRadiusM: input.siteRadiusM,
      },
    });
    return { id: updated.id };
  } catch (error) {
    if (isUniqueCode(error)) throw new AppError(409, "That project code is already used.");
    throw error;
  }
}

export async function listProjects(user: SessionUser, state?: string) {
  const today = klToday();
  const stateWhere =
    !state || state === "ACTIVE" ? { state: "ACTIVE" } : state === "ALL" ? {} : { state };
  const projects = await prisma.project.findMany({
    where: { AND: [projectAccessWhere(user), stateWhere] },
    include: {
      projectManager: { select: { id: true, name: true } },
      milestones: { orderBy: { date: "asc" } },
      tasks: { select: { status: true, dueDate: true } },
    },
    orderBy: { name: "asc" },
  });
  return projects.map((project) => ({
    id: project.id,
    name: project.name,
    code: project.code,
    type: project.type,
    state: project.state,
    clientName: project.clientName,
    projectManager: project.projectManager,
    overdueCount: project.tasks.filter((task) => task.status !== "DONE" && task.dueDate < today).length,
    taskCount: project.tasks.length,
    doneCount: project.tasks.filter((task) => task.status === "DONE").length,
    nextMilestone: project.milestones.find((milestone) => milestone.date >= today) ?? null,
    canManage: canManageProject(user, project),
    colour: project.colour,
    colourHex: colourHex(project.colour),
    initials: projectInitials(project.name),
    coverKey: project.coverKey,
    siteAddress: project.siteAddress,
  }));
}

export async function getProject(user: SessionUser, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      projectManager: { select: { id: true, name: true, email: true, role: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true, role: true } } },
        orderBy: { user: { name: "asc" } },
      },
      milestones: { orderBy: { date: "asc" } },
      tasks: { select: { status: true, dueDate: true, ownerId: true } },
    },
  });
  if (!project || !canViewProject(user, project)) {
    throw new AppError(404, "That project was not found.");
  }
  const today = klToday();
  return {
    id: project.id,
    name: project.name,
    code: project.code,
    clientName: project.clientName,
    siteAddress: project.siteAddress,
    type: project.type,
    brief: project.brief,
    targetCompletionDate: project.targetCompletionDate,
    state: project.state,
    colour: project.colour,
    colourHex: colourHex(project.colour),
    initials: projectInitials(project.name),
    coverKey: project.coverKey,
    siteLatitude: project.siteLatitude,
    siteLongitude: project.siteLongitude,
    siteRadiusM: project.siteRadiusM,
    projectManager: project.projectManager,
    members: project.members.map((member) => member.user),
    milestones: project.milestones,
    overdueCount: project.tasks.filter((task) => task.status !== "DONE" && task.dueDate < today).length,
    nextMilestone: project.milestones.find((milestone) => milestone.date >= today) ?? null,
    canManage: canManageProject(user, project) && project.state !== "ARCHIVED",
    demo: project.demo || project.code?.startsWith("DEMO-") || project.name.startsWith("[Demo]"),
  };
}

export async function setProjectCover(
  user: SessionUser,
  projectId: string,
  file: { data: Buffer; filename: string; mimeType: string },
) {
  await requireManageProject(user, projectId);
  if (!file.mimeType.startsWith("image/")) throw new AppError(400, "The cover needs to be an image.");
  const saved = await getFileStore().save(file.data);
  await prisma.project.update({ where: { id: projectId }, data: { coverKey: saved.key } });
  return { ok: true };
}

export async function readProjectCover(user: SessionUser, projectId: string) {
  const project = await requireProject(user, projectId);
  if (!project.coverKey) throw new AppError(404, "This project has no cover.");
  return getFileStore().read(project.coverKey);
}

export async function addMember(user: SessionUser, projectId: string, userId: string) {
  const project = await requireManageProject(user, projectId);
  assertNotArchived(project);
  if (userId === project.projectManagerId) {
    return { ok: true };
  }
  const person = await prisma.user.findUnique({ where: { id: userId } });
  if (!person || !person.active) throw new AppError(400, "Choose a person to add.");
  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId, userId } },
    update: {},
    create: { projectId, userId },
  });
  await recordActivity(prisma, {
    projectId,
    actorId: user.id,
    summary: `${user.name} added ${person.name} to the project team.`,
  });
  return { ok: true };
}

export async function removeMember(user: SessionUser, projectId: string, userId: string) {
  const project = await requireManageProject(user, projectId);
  assertNotArchived(project);
  if (userId === project.projectManagerId) {
    throw new AppError(400, "The project manager stays on the project. Assign a new manager first.");
  }
  const openTasks = await prisma.task.count({
    where: { projectId, ownerId: userId, status: { not: "DONE" } },
  });
  if (openTasks > 0) {
    throw new AppError(400, "Reassign their open tasks before removing them.");
  }
  await prisma.projectMember.deleteMany({ where: { projectId, userId } });
  return { ok: true };
}

export async function addMilestone(
  user: SessionUser,
  projectId: string,
  input: { title: string; date: string },
) {
  const project = await requireManageProject(user, projectId);
  assertNotArchived(project);
  const milestone = await prisma.milestone.create({
    data: { projectId, title: input.title, date: input.date },
  });
  await recordActivity(prisma, {
    projectId,
    actorId: user.id,
    summary: `${user.name} added the milestone “${input.title}”.`,
  });
  return milestone;
}

async function requireMilestone(user: SessionUser, id: string, manage: boolean) {
  const milestone = await prisma.milestone.findUnique({
    where: { id },
    include: { project: { include: { members: { select: { userId: true } } } } },
  });
  if (!milestone || !canViewProject(user, milestone.project)) {
    throw new AppError(404, "That milestone was not found.");
  }
  if (manage) {
    if (!canManageProject(user, milestone.project)) {
      throw new AppError(403, "Only the project manager or a director can change this.");
    }
    assertNotArchived(milestone.project);
  }
  return milestone;
}

export async function updateMilestone(
  user: SessionUser,
  id: string,
  input: { title: string; date: string },
) {
  await requireMilestone(user, id, true);
  return prisma.milestone.update({ where: { id }, data: { title: input.title, date: input.date } });
}

export async function deleteMilestone(user: SessionUser, id: string) {
  await requireMilestone(user, id, true);
  await prisma.milestone.delete({ where: { id } });
  return { ok: true };
}

export async function recentActivity(user: SessionUser, projectId: string) {
  await requireProject(user, projectId);
  const items = await prisma.activity.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    take: 12,
    include: { actor: { select: { name: true } } },
  });
  return items.map((item) => ({
    id: item.id,
    summary: item.summary,
    actorName: item.actor.name,
    taskId: item.taskId,
    createdAt: item.createdAt.toISOString(),
  }));
}
