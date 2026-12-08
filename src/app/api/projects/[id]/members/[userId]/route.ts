import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { removeMember } from "@/lib/services/projects";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string; userId: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id, userId } = await ctx.params;
    return removeMember(user, id, userId);
  });
}
