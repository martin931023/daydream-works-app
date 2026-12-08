import { prisma } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth";
import { FILE_CATEGORY_LABEL, REVISION_STATE_LABEL, type FileCategory } from "../labels";
import {
  assertNotArchived,
  canManageProject,
  canViewProject,
  requireProject,
} from "../permissions";
import { getFileStore } from "../files/store";
import { isPreviewable } from "../files/validate";
import { recordActivity } from "./activity";

export type UploadedFile = {
  data: Buffer;
  filename: string;
  mimeType: string;
  sizeBytes: number;
};

function sizeLabel(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function titleFromFilename(filename: string) {
  const dot = filename.lastIndexOf(".");
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  return base.trim() || filename;
}

function mapRevision(revision: {
  id: string;
  revisionNumber: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  note: string | null;
  state: string;
  uploadedAt: Date;
  approvedAt: Date | null;
  uploadedBy: { name: string };
  approvedBy: { name: string } | null;
}) {
  const state = revision.state as keyof typeof REVISION_STATE_LABEL;
  return {
    id: revision.id,
    revisionNumber: revision.revisionNumber,
    originalName: revision.originalName,
    mimeType: revision.mimeType,
    sizeBytes: revision.sizeBytes,
    sizeLabel: sizeLabel(revision.sizeBytes),
    note: revision.note,
    state: revision.state,
    stateLabel: REVISION_STATE_LABEL[state] ?? revision.state,
    preview: isPreviewable(revision.mimeType),
    uploadedBy: revision.uploadedBy.name,
    uploadedAt: revision.uploadedAt.toISOString(),
    approvedBy: revision.approvedBy?.name ?? null,
    approvedAt: revision.approvedAt?.toISOString() ?? null,
  };
}

const revisionInclude = {
  uploadedBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
} as const;

export async function listFiles(user: SessionUser, projectId: string) {
  await requireProject(user, projectId);
  const documents = await prisma.document.findMany({
    where: { projectId },
    orderBy: [{ category: "asc" }, { title: "asc" }],
    include: {
      revisions: { orderBy: { revisionNumber: "desc" }, include: revisionInclude },
    },
  });
  return documents.map((document) => {
    const revisions = document.revisions.map(mapRevision);
    return {
      id: document.id,
      title: document.title,
      category: document.category,
      categoryLabel: FILE_CATEGORY_LABEL[document.category as FileCategory] ?? document.category,
      taskId: document.taskId,
      currentProduction: revisions.find((revision) => revision.state === "APPROVED") ?? null,
      revisions,
    };
  });
}

export async function createDocument(
  user: SessionUser,
  projectId: string,
  input: {
    file: UploadedFile;
    category: string;
    title?: string | null;
    note?: string | null;
    taskId?: string | null;
    quiet?: boolean;
  },
) {
  const project = await requireProject(user, projectId);
  assertNotArchived(project);
  if (input.taskId) {
    const task = await prisma.task.findFirst({ where: { id: input.taskId, projectId } });
    if (!task) throw new AppError(400, "That task is not on this project.");
  }
  const title = input.title?.trim() || titleFromFilename(input.file.filename);
  const note = input.note?.trim() || null;
  if (note && note.length > 2000) throw new AppError(400, "That note is too long.");
  const stored = await getFileStore().save(input.file.data);
  const created = await prisma.$transaction(async (tx) => {
    const document = await tx.document.create({
      data: {
        projectId,
        taskId: input.taskId || null,
        category: input.category,
        title,
        createdById: user.id,
      },
    });
    const revision = await tx.fileRevision.create({
      data: {
        documentId: document.id,
        revisionNumber: 1,
        originalName: input.file.filename,
        storageKey: stored.key,
        mimeType: input.file.mimeType,
        sizeBytes: input.file.sizeBytes,
        note,
        state: "WORKING",
        uploadedById: user.id,
      },
      include: revisionInclude,
    });
    if (!input.quiet) {
      await recordActivity(tx, {
        projectId,
        actorId: user.id,
        taskId: input.taskId || null,
        summary: `${user.name} uploaded “${title}”.`,
      });
    }
    return { document, revision };
  });
  return {
    documentId: created.document.id,
    revision: mapRevision(created.revision),
  };
}

export async function addRevision(
  user: SessionUser,
  documentId: string,
  input: { file: UploadedFile; note?: string | null },
) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: { project: { include: { members: { select: { userId: true } } } } },
  });
  if (!document || !canViewProject(user, document.project)) {
    throw new AppError(404, "That file was not found.");
  }
  assertNotArchived(document.project);
  const note = input.note?.trim() || null;
  if (note && note.length > 2000) throw new AppError(400, "That note is too long.");
  const stored = await getFileStore().save(input.file.data);
  const revision = await prisma.$transaction(async (tx) => {
    const agg = await tx.fileRevision.aggregate({
      where: { documentId },
      _max: { revisionNumber: true },
    });
    const revisionNumber = (agg._max.revisionNumber ?? 0) + 1;
    const created = await tx.fileRevision.create({
      data: {
        documentId,
        revisionNumber,
        originalName: input.file.filename,
        storageKey: stored.key,
        mimeType: input.file.mimeType,
        sizeBytes: input.file.sizeBytes,
        note,
        state: "WORKING",
        uploadedById: user.id,
      },
      include: revisionInclude,
    });
    await recordActivity(tx, {
      projectId: document.projectId,
      actorId: user.id,
      taskId: document.taskId,
      summary: `${user.name} uploaded Rev ${revisionNumber} of “${document.title}”. The current production release is unchanged.`,
    });
    return created;
  });
  return mapRevision(revision);
}

export async function approveRevision(user: SessionUser, revisionId: string) {
  const revision = await prisma.fileRevision.findUnique({
    where: { id: revisionId },
    include: {
      document: {
        include: { project: { include: { members: { select: { userId: true } } } } },
      },
    },
  });
  if (!revision || !canViewProject(user, revision.document.project)) {
    throw new AppError(404, "That file was not found.");
  }
  if (!canManageProject(user, revision.document.project)) {
    throw new AppError(403, "Only the project manager or a director can approve a file for production.");
  }
  assertNotArchived(revision.document.project);
  if (revision.state === "APPROVED") {
    throw new AppError(400, "This revision is already approved for production.");
  }
  if (revision.state !== "WORKING") {
    throw new AppError(400, "Only a working file can be approved for production.");
  }
  await prisma.$transaction(async (tx) => {
    const previous = await tx.fileRevision.findMany({
      where: { documentId: revision.documentId, state: "APPROVED" },
    });
    if (previous.length) {
      await tx.fileRevision.updateMany({
        where: { documentId: revision.documentId, state: "APPROVED" },
        data: { state: "SUPERSEDED" },
      });
    }
    await tx.fileRevision.update({
      where: { id: revision.id },
      data: { state: "APPROVED", approvedById: user.id, approvedAt: new Date() },
    });
    const summary = previous.length
      ? `${user.name} approved Rev ${revision.revisionNumber} of “${revision.document.title}” for production. The earlier release is now superseded.`
      : `${user.name} approved Rev ${revision.revisionNumber} of “${revision.document.title}” for production.`;
    await recordActivity(tx, {
      projectId: revision.document.projectId,
      actorId: user.id,
      taskId: revision.document.taskId,
      summary,
    });
  });
  return { ok: true };
}

export async function readRevision(user: SessionUser, revisionId: string) {
  const revision = await prisma.fileRevision.findUnique({
    where: { id: revisionId },
    include: {
      document: {
        include: { project: { include: { members: { select: { userId: true } } } } },
      },
    },
  });
  if (!revision || !canViewProject(user, revision.document.project)) {
    throw new AppError(404, "That file was not found.");
  }
  const data = await getFileStore().read(revision.storageKey);
  return {
    data,
    mimeType: revision.mimeType,
    filename: revision.originalName,
    inline: isPreviewable(revision.mimeType),
  };
}
