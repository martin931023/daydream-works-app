import { defineConfig, devices } from "@playwright/test";
import path from "path";

const root = process.cwd();
const port = 3456;
const database = path.join(root, "prisma", "test.db");
const storage = path.join(root, "storage-test");

export const testEnv = {
  DATABASE_URL: `file:${database}`,
  STORAGE_DIR: storage,
  APP_URL: `http://127.0.0.1:${port}`,
  STORAGE_DRIVER: "local",
};

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: testEnv.APP_URL,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `rm -rf storage-test && rm -f prisma/test.db prisma/test.db-journal prisma/test.db-wal prisma/test.db-shm && node scripts/prisma.mjs push && npx tsx tests/seed-users.ts && npx tsx prisma/seed-clock-demo.ts && npx tsx prisma/seed-claims.ts && npx next dev --port ${port}`,
    url: `${testEnv.APP_URL}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { ...process.env, ...testEnv },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
