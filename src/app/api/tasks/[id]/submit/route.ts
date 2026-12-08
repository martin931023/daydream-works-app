import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { submitTask } from "@/lib/services/tasks";
import { submitSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = submitSchema.parse(await readJson(req));
    return submitTask(user, id, input.note);
  });
}
