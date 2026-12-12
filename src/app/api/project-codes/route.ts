import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { isManagerRole } from "@/lib/permissions";
import { createProjectCode, listProjectCodes } from "@/lib/services/codes";
import { projectCodeBody } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    return { codes: await listProjectCodes(user, isManagerRole(user) ? "manage" : "read") };
  });
}

export async function POST(req: Request) {
  return handle(req, async () => createProjectCode(await requireUser(), projectCodeBody.parse(await readJson(req))));
}
