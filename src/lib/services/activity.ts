import type { Prisma, PrismaClient } from "@prisma/client";

export type Db = Prisma.TransactionClient | PrismaClient;

export async function recordActivity(
  db: Db,
  input: { projectId: string; actorId: string; taskId?: string | null; summary: string },
) {
  await db.activity.create({
    data: {
      projectId: input.projectId,
      actorId: input.actorId,
      taskId: input.taskId ?? null,
      summary: input.summary,
    },
  });
}
