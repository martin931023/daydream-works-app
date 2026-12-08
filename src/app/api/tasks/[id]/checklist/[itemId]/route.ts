import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { toggleChecklist } from "@/lib/services/tasks";
import { checklistSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string; itemId: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id, itemId } = await ctx.params;
    const input = checklistSchema.parse(await readJson(req));
    return toggleChecklist(user, id, itemId, input.done);
  });
}
