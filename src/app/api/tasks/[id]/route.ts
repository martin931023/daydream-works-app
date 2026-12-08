import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getTask, updateTask } from "@/lib/services/tasks";
import { updateTaskSchema } from "@/lib/validators";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return getTask(user, id);
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = updateTaskSchema.parse(await readJson(req));
    return updateTask(user, id, input);
  });
}
