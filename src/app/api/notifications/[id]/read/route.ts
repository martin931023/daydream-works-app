import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { markNotificationRead } from "@/lib/services/notify";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return markNotificationRead(user, id);
  });
}
