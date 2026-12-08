import { prisma } from "../db";
import { AppError } from "../errors";
import {
  appUrl,
  createSession,
  hashPassword,
  hashToken,
  newToken,
  verifyPassword,
  type SessionUser,
} from "../auth";
import { isAdmin, isManagerRole } from "../permissions";
import { isRole, type Role } from "../labels";

const INVITE_DAYS = 14;

export async function listDirectory(user: SessionUser) {
  if (!isManagerRole(user)) {
    throw new AppError(403, "Only project managers and directors can view the staff list.");
  }
  const users = await prisma.user.findMany({
    where: { active: true },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { name: "asc" },
  });
  return users.filter((person): person is typeof person & { role: Role } => isRole(person.role));
}

export async function updateProfile(
  user: SessionUser,
  input: { name?: string; currentPassword?: string; newPassword?: string },
) {
  const data: { name?: string; passwordHash?: string } = {};
  if (input.name) data.name = input.name.trim();
  if (input.newPassword) {
    const row = await prisma.user.findUnique({ where: { id: user.id } });
    if (!row) throw new AppError(401, "Please sign in.");
    const matches = await verifyPassword(input.currentPassword || "", row.passwordHash);
    if (!matches) throw new AppError(400, "Current password is incorrect.");
    data.passwordHash = await hashPassword(input.newPassword);
  }
  const updated = await prisma.user.update({ where: { id: user.id }, data });
  return { id: updated.id, name: updated.name, email: updated.email, role: updated.role };
}

export async function createInvite(user: SessionUser, input: { email: string; name: string; role: Role }) {
  if (!isAdmin(user)) {
    throw new AppError(403, "Only a director can invite people.");
  }
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new AppError(400, "Someone already uses this email.");
  const token = newToken();
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
  await prisma.invite.create({
    data: {
      tokenHash: hashToken(token),
      email: input.email,
      name: input.name,
      role: input.role,
      expiresAt,
      createdById: user.id,
    },
  });
  return {
    inviteUrl: `${appUrl()}/invite/${token}`,
    expiresAt: expiresAt.toISOString(),
    email: input.email,
    name: input.name,
    role: input.role,
  };
}

async function findOpenInvite(token: string) {
  const invite = await prisma.invite.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!invite || invite.acceptedAt || invite.expiresAt.getTime() < Date.now()) {
    throw new AppError(400, "This invite link is no longer valid.");
  }
  if (!isRole(invite.role)) throw new AppError(400, "This invite link is no longer valid.");
  return invite;
}

export async function previewInvite(token: string) {
  const invite = await findOpenInvite(token);
  return { name: invite.name, email: invite.email, role: invite.role as Role };
}

export async function acceptInvite(token: string, password: string) {
  const invite = await findOpenInvite(token);
  const existing = await prisma.user.findUnique({ where: { email: invite.email } });
  if (existing) {
    throw new AppError(400, "An account with this email already exists. Ask a director for help.");
  }
  const passwordHash = await hashPassword(password);
  const created = await prisma.$transaction(async (tx) => {
    const person = await tx.user.create({
      data: {
        email: invite.email,
        name: invite.name,
        role: invite.role,
        passwordHash,
      },
    });
    await tx.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
    return person;
  });
  const session = await createSession(created.id);
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: { id: created.id, email: created.email, name: created.name, role: created.role },
  };
}
