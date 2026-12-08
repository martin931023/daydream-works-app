import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { approveRevision } from "@/lib/services/files";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return approveRevision(user, id);
  });
}
