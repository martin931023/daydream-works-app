import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { addMilestone } from "@/lib/services/projects";
import { milestoneSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = milestoneSchema.parse(await readJson(req));
    return addMilestone(user, id, input);
  });
}
