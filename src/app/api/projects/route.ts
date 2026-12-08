import { requireUser } from "@/lib/auth";
import { handle, queryFrom, readJson } from "@/lib/http";
import { createProject, listProjects } from "@/lib/services/projects";
import { createProjectSchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const state = queryFrom(req.url).state;
    return { projects: await listProjects(user, state) };
  });
}

export async function POST(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const input = createProjectSchema.parse(await readJson(req));
    return createProject(user, input);
  });
}
