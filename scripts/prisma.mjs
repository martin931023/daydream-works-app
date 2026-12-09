import fs from "fs";
import { execSync } from "child_process";

loadEnv(".env");

const command = process.argv[2];
if (command !== "generate" && command !== "push") {
  console.error("Usage: node scripts/prisma.mjs <generate|push>");
  process.exit(1);
}

const url = process.env.DATABASE_URL || "file:./demo.db";
const provider = /^postgres(ql)?:/i.test(url) ? "postgresql" : "sqlite";
const source = fs.readFileSync("prisma/schema.prisma", "utf8");
if (!/provider\s*=\s*"(sqlite|postgresql)"/.test(source)) {
  console.error("Could not find the datasource provider line in prisma/schema.prisma");
  process.exit(1);
}

const runtime = source.replace(
  /provider\s*=\s*"(sqlite|postgresql)"/,
  `provider = "${provider}"`,
);
fs.writeFileSync("prisma/schema.runtime.prisma", runtime);

const schemaArg = "--schema=prisma/schema.runtime.prisma";
if (command === "generate") {
  execSync(`npx prisma generate ${schemaArg}`, { stdio: "inherit" });
} else {
  execSync(`npx prisma db push ${schemaArg} --skip-generate`, { stdio: "inherit" });
  execSync(`npx prisma generate ${schemaArg}`, { stdio: "inherit" });
}

console.log(`Prisma ${command} using ${provider}.`);

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
