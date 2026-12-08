import { prisma } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";

const password = "Test-password-1";

const people = [
  ["admin@daydream.test", "Amelia Tan", "ADMIN"],
  ["pm1@daydream.test", "Lina Rahman", "PROJECT_MANAGER"],
  ["pm2@daydream.test", "Daniel Ong", "PROJECT_MANAGER"],
  ["member1@daydream.test", "Aina Yusuf", "TEAM_MEMBER"],
  ["member2@daydream.test", "Hafiz Karim", "TEAM_MEMBER"],
] as const;

async function main() {
  const passwordHash = await hashPassword(password);
  for (const [email, name, role] of people) {
    await prisma.user.upsert({
      where: { email },
      update: { name, role, passwordHash, active: true },
      create: { email, name, role, passwordHash },
    });
  }
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@daydream.test" } });
  if (admin.passwordHash === password || !admin.passwordHash.startsWith("$2")) {
    throw new Error("Test password was not hashed");
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
