import { prisma } from "./db";
import { AppError } from "./errors";
import type { SessionUser } from "./auth";
import type { Prisma } from "@prisma/client";

export function isAdmin(user: SessionUser) {
  return user.role === "ADMIN";
}

export function isManagerRole(user: SessionUser) {
  return user.role === "ADMIN" || user.role === "PROJECT_MANAGER";
}

export function projectAccessWhere(user: SessionUser): Prisma.ProjectWhereInput {
  if (isAdmin(user)) return {};
  return {
    OR: [{ projectManagerId: user.id }, { members: { some: { userId: user.id } } }],
  };
}

/** Projects a manager's Overview is allowed to summarise. */
export function overviewProjectWhere(user: SessionUser): Prisma.ProjectWhereInput {
  if (isAdmin(user)) return {};
  if (user.role === "PROJECT_MANAGER") return { projectManagerId: user.id };
  return { id: "__none__" };
}

export async function loadProjectAccess(projectId: string) {
  return prisma.project.findUnique({
    where: { id: projectId },
    include: {
      members: { select: { userId: true } },
      projectManager: { select: { id: true, name: true, role: true } },
    },
  });
}

export function canViewProject(
  user: SessionUser,
  project: { projectManagerId: string; members: { userId: string }[] },
) {
  if (isAdmin(user)) return true;
  if (project.projectManagerId === user.id) return true;
  return project.members.some((member) => member.userId === user.id);
}

export function canManageProject(user: SessionUser, project: { projectManagerId: string }) {
  return isAdmin(user) || project.projectManagerId === user.id;
}

export async function requireProject(user: SessionUser, projectId: string) {
  const project = await loadProjectAccess(projectId);
  if (!project || !canViewProject(user, project)) {
    throw new AppError(404, "That project was not found.");
  }
  return project;
}

export async function requireManageProject(user: SessionUser, projectId: string) {
  const project = await requireProject(user, projectId);
  if (!canManageProject(user, project)) {
    throw new AppError(403, "Only the project manager or a director can change this.");
  }
  return project;
}

export function assertNotArchived(project: { state: string }) {
  if (project.state === "ARCHIVED") {
    throw new AppError(400, "This project is archived. Its records stay available to view.");
  }
}
