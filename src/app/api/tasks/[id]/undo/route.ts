import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { undoDone } from "@/lib/services/tasks";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return undoDone(user, id);
  });
}
