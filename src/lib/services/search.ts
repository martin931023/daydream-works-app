import { prisma } from "../db";
import type { SessionUser } from "../auth";
import { projectAccessWhere } from "../permissions";

export async function searchAll(user: SessionUser, q: string) {
  const access = projectAccessWhere(user);
  const contains = { contains: q };
  const [projects, tasks, revisions] = await Promise.all([
    prisma.project.findMany({
      where: {
        AND: [
          access,
          {
            OR: [{ name: contains }, { code: contains }, { clientName: contains }],
          },
        ],
      },
      select: { id: true, name: true, code: true, clientName: true, state: true },
      orderBy: { name: "asc" },
      take: 20,
    }),
    prisma.task.findMany({
      where: { project: access, title: contains },
      select: {
        id: true,
        title: true,
        status: true,
        dueDate: true,
        project: { select: { id: true, name: true } },
      },
      orderBy: { dueDate: "asc" },
      take: 20,
    }),
    prisma.fileRevision.findMany({
      where: {
        document: { project: access },
        OR: [{ originalName: contains }, { document: { title: contains } }],
      },
      select: {
        id: true,
        originalName: true,
        revisionNumber: true,
        state: true,
        document: {
          select: {
            id: true,
            title: true,
            projectId: true,
            project: { select: { name: true } },
          },
        },
      },
      orderBy: { uploadedAt: "desc" },
      take: 20,
    }),
  ]);
  return { projects, tasks, files: revisions };
}
