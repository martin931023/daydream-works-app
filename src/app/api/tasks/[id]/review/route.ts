import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { reviewTask } from "@/lib/services/tasks";
import { reviewSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = reviewSchema.parse(await readJson(req));
    return reviewTask(user, id, input);
  });
}
