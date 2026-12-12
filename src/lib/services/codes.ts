import { prisma } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth";
import { normaliseProjectCode, PROJECT_CODE_PATTERN } from "../labels";
import { nextProjectColour } from "../colour";
import { isManagerRole } from "../permissions";

function assertManager(user: SessionUser) {
  if (!isManagerRole(user)) {
    throw new AppError(403, "Only a project manager or a director can change project codes.");
  }
}

function checkedCode(value: string) {
  const code = normaliseProjectCode(value);
  if (!PROJECT_CODE_PATTERN.test(code)) {
    throw new AppError(400, "Use a code like 26-CC-001.");
  }
  return code;
}

export async function listProjectCodes(user: SessionUser, access: "manage" | "read" = "manage") {
  if (access === "manage") assertManager(user);
  const where = access === "read" || user.role === "ADMIN" ? {} : { projectManagerId: user.id };
  const projects = await prisma.project.findMany({
    where,
    select: { id: true, code: true, name: true, codeActive: true, demo: true },
    orderBy: [{ demo: "asc" }, { code: "asc" }],
  });
  return projects.map((project) => ({
    id: project.id,
    code: project.code,
    name: project.name,
    active: project.codeActive,
    demo: project.demo || project.name.startsWith("[Demo]") || (project.code ?? "").startsWith("DEMO-"),
  }));
}

export async function createProjectCode(user: SessionUser, input: { code: string; name: string }) {
  assertManager(user);
  const code = checkedCode(input.code);
  const name = input.name.trim();
  if (!name) throw new AppError(400, "Enter a project name.");
  const existing = await prisma.project.findUnique({ where: { code } });
  if (existing) throw new AppError(409, "That project code is already used.");
  const count = await prisma.project.count();
  const project = await prisma.project.create({
    data: {
      name,
      code,
      type: "OTHER",
      codeActive: true,
      demo: false,
      colour: nextProjectColour(count),
      projectManagerId: user.id,
    },
  });
  return { id: project.id, code: project.code, name: project.name, active: true };
}

export async function updateProjectCode(
  user: SessionUser,
  projectId: string,
  input: { code?: string; name?: string; active?: boolean },
) {
  assertManager(user);
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new AppError(404, "That project code was not found.");
  if (user.role !== "ADMIN" && project.projectManagerId !== user.id) {
    throw new AppError(404, "That project code was not found.");
  }
  const data: { code?: string; name?: string; codeActive?: boolean } = {};
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) throw new AppError(400, "Enter a project name.");
    data.name = name;
  }
  if (input.code !== undefined) {
    const code = normaliseProjectCode(input.code);
    if (code !== (project.code ?? "")) {
      if (!PROJECT_CODE_PATTERN.test(code)) throw new AppError(400, "Use a code like 26-CC-001.");
      const taken = await prisma.project.findUnique({ where: { code } });
      if (taken && taken.id !== project.id) throw new AppError(409, "That project code is already used.");
      data.code = code;
    }
  }
  if (input.active !== undefined) data.codeActive = input.active;
  const updated = await prisma.project.update({ where: { id: projectId }, data });
  return { id: updated.id, code: updated.code, name: updated.name, active: updated.codeActive };
}

export async function activeCodesForClaims() {
  const projects = await prisma.project.findMany({
    where: { codeActive: true, code: { not: null } },
    select: { id: true, code: true, name: true, demo: true },
    orderBy: [{ demo: "asc" }, { code: "asc" }],
  });
  return projects
    .filter((project) => project.code)
    .map((project) => ({
      id: project.id,
      code: project.code as string,
      name: project.name,
      demo: project.demo || project.name.startsWith("[Demo]"),
    }));
}
