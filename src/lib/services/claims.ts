import { prisma } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth";
import { CLAIM_CATEGORY_LABEL, CLAIM_STATUS_LABEL, type ClaimCategory, type ClaimStatus } from "../labels";
import { formatRM } from "../money";
import { getFileStore } from "../files/store";
import { canManageProject, isAdmin } from "../permissions";
import { formatDateTimeKL } from "../dates";

const RECEIPT_FREE = new Set(["PARKING_TOLL"]);

type ClaimRow = NonNullable<Awaited<ReturnType<typeof loadClaim>>>;

async function loadClaim(id: string) {
  return prisma.claim.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true } },
      project: {
        select: {
          id: true,
          name: true,
          code: true,
          projectManagerId: true,
          members: { select: { userId: true } },
        },
      },
      events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { id: true, name: true } } } },
    },
  });
}

function canSee(user: SessionUser, claim: { userId: string; project: { projectManagerId: string } }) {
  if (isAdmin(user)) return true;
  if (claim.userId === user.id) return true;
  return user.role === "PROJECT_MANAGER" && claim.project.projectManagerId === user.id;
}

function scope(user: SessionUser) {
  if (isAdmin(user)) return {};
  if (user.role === "PROJECT_MANAGER") return { project: { projectManagerId: user.id } };
  return { userId: user.id };
}

async function requireClaim(user: SessionUser, id: string) {
  const claim = await loadClaim(id);
  if (!claim || !canSee(user, claim)) throw new AppError(404, "That claim was not found.");
  return claim;
}

function present(claim: ClaimRow) {
  const approved = claim.events.find((event) => event.action === "APPROVED");
  const paid = claim.events.find((event) => event.action === "PAID");
  return {
    id: claim.id,
    projectId: claim.projectId,
    projectName: claim.project.name,
    projectCode: claim.project.code,
    userId: claim.userId,
    personName: claim.user.name,
    spentOn: claim.spentOn,
    category: claim.category,
    categoryLabel: CLAIM_CATEGORY_LABEL[claim.category as ClaimCategory] ?? claim.category,
    amountCents: claim.amountCents,
    amountLabel: formatRM(claim.amountCents),
    description: claim.description,
    status: claim.status,
    statusLabel: CLAIM_STATUS_LABEL[claim.status as ClaimStatus] ?? claim.status,
    rejectReason: claim.rejectReason,
    hasReceipt: Boolean(claim.receiptKey),
    receiptName: claim.receiptName,
    approverName: approved?.actor.name ?? null,
    paidAt: paid?.createdAt.toISOString() ?? null,
    createdAt: claim.createdAt.toISOString(),
    events: claim.events.map((event) => ({
      id: event.id,
      action: event.action,
      actorName: event.actor.name,
      note: event.note,
      at: formatDateTimeKL(event.createdAt),
    })),
  };
}

export async function createClaim(
  user: SessionUser,
  input: {
    projectId: string;
    spentOn: string;
    category: string;
    amountCents: number;
    description?: string;
    receipt?: { data: Buffer; filename: string; mimeType: string } | null;
  },
) {
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { id: true, code: true, codeActive: true, name: true },
  });
  if (!project || !project.code || !project.codeActive) {
    throw new AppError(404, "That project code was not found.");
  }
  if (!RECEIPT_FREE.has(input.category) && !input.receipt) {
    throw new AppError(400, "Add a receipt photo or PDF.");
  }
  if (input.receipt && !input.receipt.mimeType.startsWith("image/") && input.receipt.mimeType !== "application/pdf") {
    throw new AppError(400, "The receipt needs to be a photo or a PDF.");
  }
  let receiptKey: string | null = null;
  if (input.receipt) {
    receiptKey = (await getFileStore().save(input.receipt.data)).key;
  }
  const claim = await prisma.claim.create({
    data: {
      projectId: project.id,
      userId: user.id,
      spentOn: input.spentOn,
      category: input.category,
      amountCents: input.amountCents,
      description: input.description?.trim() || null,
      receiptKey,
      receiptName: input.receipt?.filename ?? null,
      receiptMime: input.receipt?.mimeType ?? null,
      status: "SUBMITTED",
      events: { create: { actorId: user.id, action: "SUBMITTED", note: "Submitted." } },
    },
  });
  return present((await loadClaim(claim.id))!);
}

export async function updateClaim(
  user: SessionUser,
  id: string,
  input: {
    projectId?: string;
    spentOn?: string;
    category?: string;
    amountCents?: number;
    description?: string | null;
    receipt?: { data: Buffer; filename: string; mimeType: string } | null;
  },
) {
  const claim = await requireClaim(user, id);
  if (claim.userId !== user.id) throw new AppError(403, "You can only edit your own claim.");
  if (claim.status !== "SUBMITTED") throw new AppError(400, "You can only edit a claim while it is submitted.");
  const category = input.category ?? claim.category;
  const nextReceipt = input.receipt;
  if (!RECEIPT_FREE.has(category) && !claim.receiptKey && !nextReceipt) {
    throw new AppError(400, "Add a receipt photo or PDF.");
  }
  let receipt: { receiptKey: string; receiptName: string; receiptMime: string } | undefined;
  if (nextReceipt) {
    if (!nextReceipt.mimeType.startsWith("image/") && nextReceipt.mimeType !== "application/pdf") {
      throw new AppError(400, "The receipt needs to be a photo or a PDF.");
    }
    const saved = await getFileStore().save(nextReceipt.data);
    receipt = { receiptKey: saved.key, receiptName: nextReceipt.filename, receiptMime: nextReceipt.mimeType };
  }
  if (input.projectId && input.projectId !== claim.projectId) {
    const project = await prisma.project.findUnique({ where: { id: input.projectId } });
    if (!project || !project.code || !project.codeActive) throw new AppError(404, "That project code was not found.");
  }
  await prisma.$transaction(async (tx) => {
    await tx.claim.update({
      where: { id: claim.id },
      data: {
        projectId: input.projectId,
        spentOn: input.spentOn,
        category: input.category,
        amountCents: input.amountCents,
        description: input.description === undefined ? undefined : input.description,
        ...receipt,
      },
    });
    await tx.claimEvent.create({
      data: { claimId: claim.id, actorId: user.id, action: "EDITED", note: "Edited while submitted." },
    });
  });
  return present((await loadClaim(claim.id))!);
}

export async function withdrawClaim(user: SessionUser, id: string) {
  const claim = await requireClaim(user, id);
  if (claim.userId !== user.id) throw new AppError(403, "You can only withdraw your own claim.");
  if (claim.status !== "SUBMITTED") throw new AppError(400, "You can only withdraw a claim while it is submitted.");
  await prisma.$transaction(async (tx) => {
    await tx.claim.update({ where: { id }, data: { status: "WITHDRAWN" } });
    await tx.claimEvent.create({
      data: { claimId: id, actorId: user.id, action: "WITHDRAWN", note: "Withdrawn." },
    });
  });
  return present((await loadClaim(id))!);
}

export async function decideClaim(user: SessionUser, id: string, input: { decision: "approve" | "reject"; reason?: string }) {
  const claim = await requireClaim(user, id);
  if (!canManageProject(user, claim.project)) {
    throw new AppError(404, "That claim was not found.");
  }
  if (claim.status !== "SUBMITTED") throw new AppError(400, "Only a submitted claim can be approved or rejected.");
  if (input.decision === "reject") {
    const reason = input.reason?.trim() ?? "";
    if (!reason) throw new AppError(400, "A reason is required to reject a claim.");
    await prisma.$transaction(async (tx) => {
      await tx.claim.update({ where: { id }, data: { status: "REJECTED", rejectReason: reason } });
      await tx.claimEvent.create({
        data: { claimId: id, actorId: user.id, action: "REJECTED", note: reason },
      });
    });
  } else {
    await prisma.$transaction(async (tx) => {
      await tx.claim.update({ where: { id }, data: { status: "APPROVED", rejectReason: null } });
      await tx.claimEvent.create({
        data: { claimId: id, actorId: user.id, action: "APPROVED", note: "Approved." },
      });
    });
  }
  return present((await loadClaim(id))!);
}

export async function payClaim(user: SessionUser, id: string) {
  if (!isAdmin(user)) throw new AppError(403, "Only a director can mark a claim paid.");
  const claim = await requireClaim(user, id);
  if (claim.status !== "APPROVED") throw new AppError(400, "Approve the claim before marking it paid.");
  await prisma.$transaction(async (tx) => {
    await tx.claim.update({ where: { id }, data: { status: "PAID" } });
    await tx.claimEvent.create({
      data: { claimId: id, actorId: user.id, action: "PAID", note: "Marked paid." },
    });
  });
  return present((await loadClaim(id))!);
}

export async function myClaims(user: SessionUser) {
  const rows = await prisma.claim.findMany({
    where: { userId: user.id },
    include: {
      user: { select: { id: true, name: true } },
      project: { select: { id: true, name: true, code: true, projectManagerId: true, members: { select: { userId: true } } } },
      events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { id: true, name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => present(row));
}

export async function reviewClaims(
  user: SessionUser,
  query: { projectId?: string; status?: string; personId?: string; month?: string },
) {
  if (user.role === "TEAM_MEMBER") throw new AppError(403, "Claims review is for project managers and the director.");
  if (query.projectId) {
    const project = await prisma.project.findUnique({ where: { id: query.projectId } });
    if (!project) throw new AppError(404, "That project code was not found.");
    if (user.role === "PROJECT_MANAGER" && project.projectManagerId !== user.id) {
      throw new AppError(404, "That project code was not found.");
    }
  }
  if (query.personId && user.role === "PROJECT_MANAGER") {
    const linked = await prisma.project.findFirst({
      where: {
        projectManagerId: user.id,
        ...(query.projectId ? { id: query.projectId } : {}),
        OR: [{ projectManagerId: query.personId }, { members: { some: { userId: query.personId } } }, { claims: { some: { userId: query.personId } } }],
      },
      select: { id: true },
    });
    if (!linked && query.personId !== user.id) throw new AppError(404, "That person was not found.");
  }
  const month = query.month && /^\d{4}-\d{2}$/.test(query.month) ? query.month : undefined;
  const rows = await prisma.claim.findMany({
    where: {
      AND: [
        scope(user),
        query.projectId ? { projectId: query.projectId } : {},
        query.status ? { status: query.status } : {},
        query.personId ? { userId: query.personId } : {},
        month ? { spentOn: { startsWith: month } } : {},
      ],
    },
    include: {
      user: { select: { id: true, name: true } },
      project: { select: { id: true, name: true, code: true, projectManagerId: true, members: { select: { userId: true } } } },
      events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { id: true, name: true } } } },
    },
    orderBy: [{ project: { code: "asc" } }, { spentOn: "desc" }],
  });
  const presented = rows.map((row) => present(row));
  const byCode = new Map<string, { code: string; name: string; cents: number }>();
  for (const row of presented) {
    if (row.status === "WITHDRAWN" || row.status === "REJECTED") continue;
    const key = row.projectCode ?? row.projectId;
    const current = byCode.get(key) ?? { code: row.projectCode ?? "", name: row.projectName, cents: 0 };
    current.cents += row.amountCents;
    byCode.set(key, current);
  }
  const totals = [...byCode.values()].map((item) => ({ ...item, amountLabel: formatRM(item.cents) }));
  const overall = presented
    .filter((row) => row.status !== "WITHDRAWN" && row.status !== "REJECTED")
    .reduce((sum, row) => sum + row.amountCents, 0);
  return { claims: presented, totals, overallCents: overall, overallLabel: formatRM(overall) };
}

export async function exportClaimsCsv(user: SessionUser, query: { projectId?: string; status?: string; personId?: string; month?: string }) {
  const review = await reviewClaims(user, query);
  const header = ["Code", "Project", "Person", "Date", "Category", "Amount", "Status", "Approver", "Paid date"];
  const lines = [header.join(",")];
  for (const claim of review.claims) {
    const paid = claim.paidAt ? claim.paidAt.slice(0, 10) : "";
    lines.push(
      [claim.projectCode ?? "", claim.projectName, claim.personName, claim.spentOn, claim.categoryLabel, (claim.amountCents / 100).toFixed(2), claim.statusLabel, claim.approverName ?? "", paid]
        .map(csv)
        .join(","),
    );
  }
  return lines.join("\n") + "\n";
}

function csv(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export async function readReceipt(user: SessionUser, id: string) {
  const claim = await requireClaim(user, id);
  if (!claim.receiptKey) throw new AppError(404, "This claim has no receipt.");
  const data = await getFileStore().read(claim.receiptKey);
  return { data, mimeType: claim.receiptMime || "application/octet-stream", filename: claim.receiptName || "receipt" };
}

export async function claimsTotalForProject(user: SessionUser, projectId: string) {
  const where = isAdmin(user) || (await manages(user, projectId))
    ? { projectId, status: { notIn: ["WITHDRAWN", "REJECTED"] } }
    : { projectId, userId: user.id, status: { notIn: ["WITHDRAWN", "REJECTED"] } };
  const rows = await prisma.claim.aggregate({ where, _sum: { amountCents: true } });
  return rows._sum.amountCents ?? 0;
}

async function manages(user: SessionUser, projectId: string) {
  if (user.role !== "PROJECT_MANAGER") return false;
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { projectManagerId: true } });
  return project?.projectManagerId === user.id;
}

export async function getClaim(user: SessionUser, id: string) {
  return present(await requireClaim(user, id));
}
