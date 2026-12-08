import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { blockTask } from "@/lib/services/tasks";
import { blockSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = blockSchema.parse(await readJson(req));
    return blockTask(user, id, input);
  });
}
