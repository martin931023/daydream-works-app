import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { AppError } from "./errors";
import { isRole, type Role } from "./labels";

export const SESSION_COOKIE = "dw_session";
const SESSION_DAYS = 30;
const BCRYPT_COST = 12;

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
};

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function newToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return bcrypt.compare(password, passwordHash);
}

function assertLoginAllowed(email: string) {
  const now = Date.now();
  const entry = loginAttempts.get(email);
  if (entry && entry.resetAt > now && entry.count >= 10) {
    throw new AppError(429, "Too many sign-in attempts. Wait a few minutes and try again.");
  }
}

function recordLoginFailure(email: string) {
  const now = Date.now();
  const entry = loginAttempts.get(email);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(email, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return;
  }
  entry.count += 1;
}

function clearLoginFailures(email: string) {
  loginAttempts.delete(email);
}

export async function createSession(userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });
  return { token, expiresAt };
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: (process.env.APP_URL || "").startsWith("https://"),
    path: "/",
    expires: expiresAt,
  };
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt.getTime() < Date.now() || !session.user.active) {
    return null;
  }
  if (!isRole(session.user.role)) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError(401, "Please sign in.");
  return user;
}

export async function loginWithPassword(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  assertLoginAllowed(normalized);
  const user = await prisma.user.findUnique({ where: { email: normalized } });
  const valid = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !user.active || !valid || !isRole(user.role)) {
    recordLoginFailure(normalized);
    throw new AppError(401, "Email or password is incorrect.");
  }
  clearLoginFailures(normalized);
  const session = await createSession(user.id);
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}

export async function logoutCurrent() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
}

export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
