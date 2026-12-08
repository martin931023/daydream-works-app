import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getProject, updateProject } from "@/lib/services/projects";
import { updateProjectSchema } from "@/lib/validators";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return getProject(user, id);
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = updateProjectSchema.parse(await readJson(req));
    return updateProject(user, id, input);
  });
}
