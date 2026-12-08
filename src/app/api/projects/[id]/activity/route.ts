import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { recentActivity } from "@/lib/services/projects";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return { activity: await recentActivity(user, id) };
  });
}
