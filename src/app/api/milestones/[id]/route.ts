import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { deleteMilestone, updateMilestone } from "@/lib/services/projects";
import { milestoneSchema } from "@/lib/validators";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = milestoneSchema.parse(await readJson(req));
    return updateMilestone(user, id, input);
  });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return deleteMilestone(user, id);
  });
}
