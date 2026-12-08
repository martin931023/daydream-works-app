import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

const databaseUrl = process.env.DATABASE_URL ?? "";
if (databaseUrl.startsWith("file:")) {
  void prisma.$queryRawUnsafe("PRAGMA journal_mode=WAL;").catch(() => undefined);
  void prisma.$queryRawUnsafe("PRAGMA foreign_keys=ON;").catch(() => undefined);
}
